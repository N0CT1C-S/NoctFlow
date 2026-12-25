use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};
use std::time::Duration;
use tokio::process::Command;
use tokio::time::timeout;

#[derive(Debug, Clone, Deserialize)]
pub struct NodeItem {
    pub id: String,
    #[serde(rename = "type")]
    pub node_type: String,
    #[serde(default)]
    pub data: Value,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EdgeItem {
    pub source: String,
    pub target: String,
    #[serde(default)]
    pub source_handle: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct NodeLog {
    pub node_id: String,
    pub node_type: String,
    pub status: String,
    pub output: String,
}

fn value_to_string(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn lookup_path<'a>(ctx: &'a Value, path: &str) -> Option<&'a Value> {
    let mut cur = ctx;
    for part in path.split('.') {
        if part.is_empty() {
            continue;
        }
        cur = match cur {
            Value::Object(map) => map.get(part)?,
            Value::Array(arr) => arr.get(part.parse::<usize>().ok()?)?,
            _ => return None,
        };
    }
    Some(cur)
}

fn render_template(tpl: &str, ctx: &Value) -> String {
    let parsed_buf;
    let effective = match ctx {
        Value::String(raw) => {
            if let Ok(v) = serde_json::from_str::<Value>(raw) {
                parsed_buf = v;
                &parsed_buf
            } else {
                ctx
            }
        }
        _ => ctx,
    };

    let mut out = tpl.replace("{{input}}", &value_to_string(ctx));
    let mut result = String::with_capacity(out.len());
    let mut rest = out.as_str();

    while let Some(start) = rest.find("{{") {
        result.push_str(&rest[..start]);
        let after_start = &rest[start + 2..];
        if let Some(end) = after_start.find("}}") {
            let expr = after_start[..end].trim();
            if let Some(path) = expr.strip_prefix("$json.") {
                if let Some(found) = lookup_path(effective, path.trim()) {
                    result.push_str(&value_to_string(found));
                }
            } else if expr == "$json" {
                result.push_str(&value_to_string(effective));
            } else {
                result.push_str("{{");
                result.push_str(&after_start[..end]);
                result.push_str("}}");
            }
            rest = &after_start[end + 2..];
        } else {
            result.push_str(&rest[start..]);
            rest = "";
            break;
        }
    }
    result.push_str(rest);
    out.clear();
    result
}

fn eval_condition(op: &str, expected: &str, ctx: &Value) -> bool {
    let actual = match ctx {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    match op {
        "equals" => actual.trim() == expected.trim(),
        "not_contains" => !actual.contains(expected),
        "not_empty" => !actual.trim().is_empty() && actual.trim() != "null",
        _ => actual.contains(expected),
    }
}

pub async fn run_workflow(nodes_json: &str, edges_json: &str, input: Value) -> (String, Vec<NodeLog>) {
    let nodes: Vec<NodeItem> = match serde_json::from_str(nodes_json) {
        Ok(v) => v,
        Err(e) => {
            return (
                "failed".to_string(),
                vec![NodeLog {
                    node_id: "engine".to_string(),
                    node_type: "engine".to_string(),
                    status: "error".to_string(),
                    output: format!("Format nodes_json tidak valid: {}", e),
                }],
            )
        }
    };

    let edges: Vec<EdgeItem> = serde_json::from_str(edges_json).unwrap_or_default();
    let node_map: HashMap<String, NodeItem> = nodes.iter().cloned().map(|n| (n.id.clone(), n)).collect();

    let mut queue: VecDeque<(String, Value)> = VecDeque::new();
    for n in &nodes {
        if n.node_type == "trigger" {
            queue.push_back((n.id.clone(), input.clone()));
        }
    }
    if queue.is_empty() {
        if let Some(first) = nodes.first() {
            queue.push_back((first.id.clone(), input.clone()));
        }
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .unwrap_or_default();

    let mut logs: Vec<NodeLog> = Vec::new();
    let mut steps = 0usize;

    while let Some((node_id, context)) = queue.pop_front() {
        steps += 1;
        if steps > 100 {
            logs.push(NodeLog {
                node_id,
                node_type: "engine".to_string(),
                status: "error".to_string(),
                output: "Batas maksimum 100 langkah terlampaui".to_string(),
            });
            return ("failed".to_string(), logs);
        }

        let Some(node) = node_map.get(&node_id) else {
            continue;
        };

        if node.node_type == "condition" {
            let op = node.data.get("operator").and_then(|v| v.as_str()).unwrap_or("contains");
            let val = node.data.get("value").and_then(|v| v.as_str()).unwrap_or("");
            let matched = eval_condition(op, val, &context);
            let branch = if matched { "true" } else { "false" };
            logs.push(NodeLog {
                node_id: node.id.clone(),
                node_type: node.node_type.clone(),
                status: branch.to_string(),
                output: context.to_string(),
            });
            for edge in edges.iter().filter(|e| e.source == node.id) {
                let h = edge.source_handle.as_deref().unwrap_or("true");
                if h == branch {
                    queue.push_back((edge.target.clone(), context.clone()));
                }
            }
            continue;
        }

        let max_retries = node.data.get("retries").and_then(|v| v.as_u64()).unwrap_or(0).min(5);
        let retry_delay_ms = node.data.get("retry_delay_ms").and_then(|v| v.as_u64()).unwrap_or(1000).min(10000);
        let continue_on_fail = node.data.get("continue_on_fail").and_then(|v| v.as_bool()).unwrap_or(false);

        let mut attempt = 0u64;
        let result: Result<Value, String> = loop {
            let step_res: Result<Value, String> = match node.node_type.as_str() {
            "wait" => {
                let secs = node.data.get("seconds").and_then(|v| v.as_u64()).unwrap_or(1).min(60);
                tokio::time::sleep(Duration::from_secs(secs)).await;
                Ok(context.clone())
            }
            "set" => {
                let raw_json = node.data.get("json").and_then(|v| v.as_str()).unwrap_or("{}");
                let rendered = render_template(raw_json, &context);
                match serde_json::from_str::<Value>(&rendered) {
                    Ok(Value::Object(patch)) => {
                        let mut base = match context.clone() {
                            Value::Object(m) => m,
                            _ => serde_json::Map::new(),
                        };
                        for (k, v) in patch {
                            base.insert(k, v);
                        }
                        Ok(Value::Object(base))
                    }
                    Ok(other) => Ok(other),
                    Err(e) => Err(format!("JSON Set tidak valid: {}", e)),
                }
            }
            "http_request" => {
                let raw_url = node.data.get("url").and_then(|v| v.as_str()).unwrap_or("");
                let url = render_template(raw_url, &context);
                if url.trim().is_empty() {
                    Err("URL tidak boleh kosong".to_string())
                } else {
                    let method = node
                        .data
                        .get("method")
                        .and_then(|v| v.as_str())
                        .unwrap_or("GET")
                        .to_uppercase();

                    let mut req = match method.as_str() {
                        "POST" => {
                            let body = node.data.get("body").and_then(|v| v.as_str()).unwrap_or("");
                            client.post(&url).body(render_template(body, &context))
                        }
                        "PUT" => {
                            let body = node.data.get("body").and_then(|v| v.as_str()).unwrap_or("");
                            client.put(&url).body(render_template(body, &context))
                        }
                        "DELETE" => client.delete(&url),
                        _ => client.get(&url),
                    };

                    if let Some(hdr_str) = node.data.get("headers").and_then(|v| v.as_str()) {
                        if let Ok(map) = serde_json::from_str::<HashMap<String, String>>(hdr_str) {
                            let mut hmap = HeaderMap::new();
                            for (k, v) in map {
                                if let (Ok(hn), Ok(hv)) = (
                                    HeaderName::from_bytes(k.as_bytes()),
                                    HeaderValue::from_str(&render_template(&v, &context)),
                                ) {
                                    hmap.insert(hn, hv);
                                }
                            }
                            req = req.headers(hmap);
                        }
                    }

                    match req.send().await {
                        Ok(resp) => {
                            let status = resp.status();
                            let text = resp.text().await.unwrap_or_default();
                            if status.is_success() {
                                let val = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!(text));
                                Ok(val)
                            } else {
                                Err(format!("HTTP {}: {}", status.as_u16(), text))
                            }
                        }
                        Err(e) => Err(e.to_string()),
                    }
                }
            }
            "shell" => {
                let raw_cmd = node.data.get("command").and_then(|v| v.as_str()).unwrap_or("");
                let cmd = render_template(raw_cmd, &context);
                let lower = cmd.to_lowercase();
                let blocked = [
                    "rm -rf /",
                    "rm -fr /",
                    "mkfs",
                    "shutdown",
                    "reboot",
                    "poweroff",
                    "halt",
                    ":(){",
                    "dd if=",
                ];
                if cmd.trim().is_empty() {
                    Err("Command tidak boleh kosong".to_string())
                } else if blocked.iter().any(|&b| lower.contains(b)) {
                    Err("Command diblokir demi keamanan".to_string())
                } else {
                    match timeout(
                        Duration::from_secs(30),
                        Command::new("sh").arg("-c").arg(&cmd).output(),
                    )
                    .await
                    {
                        Ok(Ok(out)) => {
                            let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
                            let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
                            if out.status.success() {
                                Ok(json!(stdout))
                            } else {
                                Err(format!("{} {}", stdout, stderr).trim().to_string())
                            }
                        }
                        Ok(Err(e)) => Err(e.to_string()),
                        Err(_) => Err("Command timeout (30 detik)".to_string()),
                    }
                }
            }
            _ => Ok(context.clone()),
        };
            if step_res.is_ok() || attempt >= max_retries {
                break step_res;
            }
            attempt += 1;
            tokio::time::sleep(Duration::from_millis(retry_delay_ms)).await;
        };

        match result {
            Ok(out) => {
                logs.push(NodeLog {
                    node_id: node.id.clone(),
                    node_type: node.node_type.clone(),
                    status: "ok".to_string(),
                    output: out.to_string(),
                });
                for edge in edges.iter().filter(|e| e.source == node.id) {
                    queue.push_back((edge.target.clone(), out.clone()));
                }
            }
            Err(err) => {
                logs.push(NodeLog {
                    node_id: node.id.clone(),
                    node_type: node.node_type.clone(),
                    status: "error".to_string(),
                    output: err.clone(),
                });
                if continue_on_fail {
                    let err_ctx = json!({ "error": err });
                    for edge in edges.iter().filter(|e| e.source == node.id) {
                        queue.push_back((edge.target.clone(), err_ctx.clone()));
                    }
                } else {
                    return ("failed".to_string(), logs);
                }
            }
        }
    }

    ("success".to_string(), logs)
}
