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

fn render_template(tpl: &str, ctx: &Value) -> String {
    let as_str = match ctx {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    tpl.replace("{{input}}", &as_str)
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

        let result: Result<Value, String> = match node.node_type.as_str() {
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
                                Ok(json!(text))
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
                    output: err,
                });
                return ("failed".to_string(), logs);
            }
        }
    }

    ("success".to_string(), logs)
}
