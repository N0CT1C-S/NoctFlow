use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet, VecDeque};
use std::process::Command;

#[derive(Debug, Deserialize)]
pub struct Node {
    pub id: String,
    #[serde(rename = "type")]
    pub node_type: String,
    pub data: Value,
}

#[derive(Debug, Deserialize)]
pub struct Edge {
    pub source: String,
    pub target: String,
    #[serde(default)]
    pub source_handle: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct NodeLog {
    pub node_id: String,
    pub node_type: String,
    pub status: String,
    pub output: String,
}

fn render_template(template: &str, context: &Value) -> String {
    let input_str = match context {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    template.replace("{{input}}", &input_str)
}

fn eval_condition(context: &Value, operator: &str, target: &str) -> bool {
    let text = match context {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    match operator {
        "equals" => text.trim() == target.trim(),
        "not_contains" => !text.to_lowercase().contains(&target.to_lowercase()),
        "not_empty" => !text.trim().is_empty() && text.trim() != "{}" && text.trim() != "null",
        _ => text.to_lowercase().contains(&target.to_lowercase()),
    }
}

pub async fn run_workflow(
    nodes_json: &str,
    edges_json: &str,
    initial_input: Value,
) -> (String, Vec<NodeLog>) {
    let nodes: Vec<Node> = match serde_json::from_str(nodes_json) {
        Ok(n) => n,
        Err(e) => {
            return (
                "failed".to_string(),
                vec![NodeLog {
                    node_id: "parser".to_string(),
                    node_type: "system".to_string(),
                    status: "error".to_string(),
                    output: e.to_string(),
                }],
            )
        }
    };

    let edges: Vec<Edge> = serde_json::from_str(edges_json).unwrap_or_default();
    let node_map: HashMap<String, &Node> = nodes.iter().map(|n| (n.id.clone(), n)).collect();
    let targets: HashSet<&str> = edges.iter().map(|e| e.target.as_str()).collect();

    let start_nodes: Vec<&Node> = nodes
        .iter()
        .filter(|n| n.node_type == "trigger" || !targets.contains(n.id.as_str()))
        .collect();

    let mut queue: VecDeque<(String, Value)> = VecDeque::new();
    let mut visited: HashSet<String> = HashSet::new();
    let mut logs: Vec<NodeLog> = Vec::new();
    let client = reqwest::Client::builder()
        .user_agent("NoctFlow/0.1")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    for s in start_nodes {
        queue.push_back((s.id.clone(), initial_input.clone()));
    }

    while let Some((node_id, context)) = queue.pop_front() {
        if !visited.insert(node_id.clone()) {
            continue;
        }
        let Some(node) = node_map.get(&node_id) else {
            continue;
        };

        if node.node_type == "condition" {
            let op = node.data.get("operator").and_then(|v| v.as_str()).unwrap_or("contains");
            let val = node.data.get("value").and_then(|v| v.as_str()).unwrap_or("");
            let matched = eval_condition(&context, op, val);
            let branch = if matched { "true" } else { "false" };

            logs.push(NodeLog {
                node_id: node.id.clone(),
                node_type: node.node_type.clone(),
                status: branch.to_string(),
                output: context.to_string(),
            });

            for edge in edges.iter().filter(|e| e.source == node.id) {
                let handle = edge.source_handle.as_deref().unwrap_or("true");
                if handle == branch {
                    queue.push_back((edge.target.clone(), context.clone()));
                }
            }
            continue;
        }

        let result: Result<Value, String> = match node.node_type.as_str() {
            "trigger" => Ok(context.clone()),
            "http_request" => {
                let raw_url = node.data.get("url").and_then(|v| v.as_str()).unwrap_or("");
                let url = render_template(raw_url, &context);
                let method = node
                    .data
                    .get("method")
                    .and_then(|v| v.as_str())
                    .unwrap_or("GET")
                    .to_uppercase();

                let req = match method.as_str() {
                    "POST" => {
                        let body = node.data.get("body").and_then(|v| v.as_str()).unwrap_or("");
                        client.post(&url).body(render_template(body, &context))
                    }
                    _ => client.get(&url),
                };

                match req.send().await {
                    Ok(resp) => match resp.text().await {
                        Ok(text) => Ok(json!(text)),
                        Err(e) => Err(e.to_string()),
                    },
                    Err(e) => Err(e.to_string()),
                }
            }
            "shell" => {
                let raw_cmd = node.data.get("command").and_then(|v| v.as_str()).unwrap_or("");
                let cmd = render_template(raw_cmd, &context);
                match Command::new("sh").arg("-c").arg(&cmd).output() {
                    Ok(out) => {
                        let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
                        if out.status.success() {
                            Ok(json!(stdout))
                        } else {
                            Err(format!("{} {}", stdout, stderr).trim().to_string())
                        }
                    }
                    Err(e) => Err(e.to_string()),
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
