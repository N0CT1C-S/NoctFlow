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

const MAX_OUTPUT_CHARS: usize = 4000;
const MAX_BODY_BYTES: usize = 1_048_576;

fn truncate_output(s: String) -> String {
    if s.chars().count() <= MAX_OUTPUT_CHARS {
        return s;
    }
    let truncated: String = s.chars().take(MAX_OUTPUT_CHARS).collect();
    format!("{}\n... [terpotong, >{} karakter]", truncated, MAX_OUTPUT_CHARS)
}

fn redact_pattern_prefix(input: &str, prefix: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(idx) = rest.find(prefix) {
        out.push_str(&rest[..idx]);
        out.push_str(prefix);
        let after = &rest[idx + prefix.len()..];
        let token_len = after
            .bytes()
            .take_while(|b| b.is_ascii_alphanumeric() || *b == b'_' || *b == b'-' || *b == b'.' || *b == b':')
            .count();
        if token_len >= 6 {
            out.push_str("[REDACTED]");
            rest = &after[token_len..];
        } else {
            rest = after;
        }
    }
    out.push_str(rest);
    out
}

pub fn redact_secrets(input: &str, env: &HashMap<String, String>) -> String {
    let mut out = input.to_string();
    for secret in env.values() {
        let trimmed = secret.trim();
        if trimmed.len() >= 4 {
            out = out.replace(trimmed, "[REDACTED]");
        }
    }
    out = redact_pattern_prefix(&out, "Bearer ");
    out = redact_pattern_prefix(&out, "sk-");
    out = redact_pattern_prefix(&out, "ghp_");
    out = redact_pattern_prefix(&out, "github_pat_");
    out = redact_pattern_prefix(&out, "bot");
    out
}

fn is_private_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.is_multicast()
                || v4.is_broadcast()
                || v4.octets() == [169, 254, 169, 254]
                || (v4.octets()[0] == 100 && (64..=127).contains(&v4.octets()[1]))
        }
        std::net::IpAddr::V6(v6) => {
            let segs = v6.segments();
            v6.is_loopback()
                || v6.is_unspecified()
                || (segs[0] & 0xfe00) == 0xfc00
                || (segs[0] & 0xffc0) == 0xfe80
        }
    }
}

fn allow_local_requests() -> bool {
    matches!(
        std::env::var("ALLOW_LOCAL_REQUESTS").as_deref(),
        Ok("true") | Ok("1") | Ok("TRUE")
    )
}

fn validate_safe_url(raw_url: &str) -> Result<reqwest::Url, String> {
    let parsed = reqwest::Url::parse(raw_url.trim())
        .map_err(|_| "URL tidak valid".to_string())?;
    match parsed.scheme() {
        "http" | "https" => {}
        _ => return Err("Hanya protokol http/https yang diizinkan".to_string()),
    }
    if allow_local_requests() {
        return Ok(parsed);
    }
    let Some(host) = parsed.host_str() else {
        return Err("Host URL tidak valid".to_string());
    };
    let lower = host.to_lowercase();
    if lower == "localhost"
        || lower.ends_with(".localhost")
        || lower == "0.0.0.0"
        || lower == "169.254.169.254"
        || lower == "metadata.google.internal"
    {
        return Err("Akses ke host lokal/metadata diblokir demi keamanan".to_string());
    }
    if let Ok(ip) = lower.trim_matches(['[', ']']).parse::<std::net::IpAddr>() {
        if is_private_ip(ip) {
            return Err("Akses ke IP privat/lokal diblokir demi keamanan".to_string());
        }
    }
    Ok(parsed)
}

async fn read_body_limited(mut resp: reqwest::Response) -> Result<String, String> {
    if let Some(len) = resp.content_length() {
        if len as usize > MAX_BODY_BYTES {
            return Err("Ukuran respons melebihi batas maksimum 1 MB".to_string());
        }
    }
    let mut buf = Vec::new();
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        if buf.len() + chunk.len() > MAX_BODY_BYTES {
            return Err("Ukuran respons melebihi batas maksimum 1 MB".to_string());
        }
        buf.extend_from_slice(&chunk);
    }
    Ok(String::from_utf8_lossy(&buf).to_string())
}

fn shell_node_enabled() -> bool {
    matches!(
        std::env::var("ENABLE_SHELL_NODE").as_deref(),
        Ok("true") | Ok("1") | Ok("TRUE")
    )
}

fn render_template(tpl: &str, ctx: &Value, env: &HashMap<String, String>) -> String {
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

    let out = tpl.replace("{{input}}", &value_to_string(ctx));
    let mut result = String::with_capacity(out.len());
    let mut rest = out.as_str();

    while let Some(start) = rest.find("{{") {
        result.push_str(&rest[..start]);
        let after_start = &rest[start + 2..];
        if let Some(end) = after_start.find("}}") {
            let expr = after_start[..end].trim();
            if let Some(env_key) = expr.strip_prefix("$env.") {
                let k = env_key.trim();
                if let Some(val) = env.get(k) {
                    result.push_str(val);
                }
            } else if let Some(path) = expr.strip_prefix("$json.") {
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

pub async fn call_chat_completions(
    client: &reqwest::Client,
    base_url: &str,
    model: &str,
    api_key: &str,
    system_prompt: &str,
    user_prompt: &str,
    timeout_secs: u64,
) -> Result<String, String> {
    let base = base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return Err("base_url tidak boleh kosong".to_string());
    }
    if model.trim().is_empty() {
        return Err("model tidak boleh kosong".to_string());
    }
    if user_prompt.trim().is_empty() {
        return Err("prompt tidak boleh kosong".to_string());
    }

    let endpoint = format!("{}/chat/completions", base);
    let safe_url = validate_safe_url(&endpoint)?;
    let mut messages = Vec::new();
    if !system_prompt.trim().is_empty() {
        messages.push(json!({ "role": "system", "content": system_prompt.trim() }));
    }
    messages.push(json!({ "role": "user", "content": user_prompt }));

    let mut req = client.post(safe_url).json(&json!({
        "model": model.trim(),
        "messages": messages
    }));
    if !api_key.trim().is_empty() {
        req = req.bearer_auth(api_key.trim());
    }

    let clamped = timeout_secs.clamp(1, 30);
    match timeout(Duration::from_secs(clamped), req.send()).await {
        Ok(Ok(resp)) => {
            let status = resp.status();
            let text = read_body_limited(resp).await?;
            if !status.is_success() {
                return Err(truncate_output(format!("AI HTTP {}: {}", status.as_u16(), text)));
            }
            let parsed: Value = serde_json::from_str(&text)
                .map_err(|e| format!("Respons AI bukan JSON valid: {}", e))?;
            let content = parsed
                .get("choices")
                .and_then(|c| c.as_array())
                .and_then(|arr| arr.first())
                .and_then(|first| first.get("message"))
                .and_then(|m| m.get("content"))
                .and_then(|v| v.as_str())
                .ok_or_else(|| "Respons AI tidak memiliki choices[0].message.content".to_string())?;
            Ok(truncate_output(content.to_string()))
        }
        Ok(Err(e)) => Err(e.to_string()),
        Err(_) => Err(format!("AI timeout ({} detik)", clamped)),
    }
}

async fn execute_node(
    node: &NodeItem,
    context: &Value,
    client: &reqwest::Client,
    env: &HashMap<String, String>,
) -> Result<Value, String> {
    let max_retries = node.data.get("retries").and_then(|v| v.as_u64()).unwrap_or(0).min(5);
    let retry_delay_ms = node.data.get("retry_delay_ms").and_then(|v| v.as_u64()).unwrap_or(1000).min(10000);

    let mut attempt = 0u64;
    loop {
        let step_res: Result<Value, String> = match node.node_type.as_str() {
            "webhook" | "trigger" => Ok(context.clone()),
            "ai_agent" => {
                let raw_base = node
                    .data
                    .get("base_url")
                    .and_then(|v| v.as_str())
                    .unwrap_or("https://api.openai.com/v1");
                let base_url = render_template(raw_base, context, env);
                let raw_model = node
                    .data
                    .get("model")
                    .and_then(|v| v.as_str())
                    .unwrap_or("gpt-4o-mini");
                let model = render_template(raw_model, context, env);
                let raw_key = node.data.get("api_key").and_then(|v| v.as_str()).unwrap_or("");
                let api_key = render_template(raw_key, context, env);
                let raw_sys = node.data.get("system_prompt").and_then(|v| v.as_str()).unwrap_or("");
                let system_prompt = render_template(raw_sys, context, env);
                let raw_prompt = node.data.get("prompt").and_then(|v| v.as_str()).unwrap_or("");
                let prompt = render_template(raw_prompt, context, env);
                let timeout_secs = node
                    .data
                    .get("timeout_secs")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(30)
                    .clamp(1, 30);

                match call_chat_completions(
                    client,
                    &base_url,
                    &model,
                    &api_key,
                    &system_prompt,
                    &prompt,
                    timeout_secs,
                )
                .await
                {
                    Ok(content) => Ok(json!({
                        "content": content,
                        "model": model
                    })),
                    Err(err) => Err(err),
                }
            }
            "notify" => {
                let timeout_secs = node
                    .data
                    .get("timeout_secs")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(15)
                    .clamp(1, 60);
                let provider = node
                    .data
                    .get("provider")
                    .and_then(|v| v.as_str())
                    .unwrap_or("discord")
                    .to_lowercase();
                let raw_message = node.data.get("message").and_then(|v| v.as_str()).unwrap_or("");
                let message = render_template(raw_message, context, env);
                if message.trim().is_empty() {
                    Err("Pesan notifikasi tidak boleh kosong".to_string())
                } else if provider == "telegram" {
                    let raw_token = node.data.get("bot_token").and_then(|v| v.as_str()).unwrap_or("");
                    let raw_chat = node.data.get("chat_id").and_then(|v| v.as_str()).unwrap_or("");
                    let bot_token = render_template(raw_token, context, env);
                    let chat_id = render_template(raw_chat, context, env);
                    if bot_token.trim().is_empty() || chat_id.trim().is_empty() {
                        Err("Bot token dan chat_id Telegram wajib diisi".to_string())
                    } else {
                        let url = format!("https://api.telegram.org/bot{}/sendMessage", bot_token.trim());
                        let fut = client
                            .post(&url)
                            .json(&json!({ "chat_id": chat_id.trim(), "text": message }))
                            .send();
                        match timeout(Duration::from_secs(timeout_secs), fut).await {
                            Ok(Ok(resp)) => {
                                let status = resp.status();
                                let text = truncate_output(read_body_limited(resp).await.unwrap_or_default());
                                if status.is_success() {
                                    Ok(serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!(text)))
                                } else {
                                    Err(format!("Telegram {}: {}", status.as_u16(), text))
                                }
                            }
                            Ok(Err(e)) => Err(e.to_string()),
                            Err(_) => Err(format!("Telegram timeout ({} detik)", timeout_secs)),
                        }
                    }
                } else {
                    let raw_url = node.data.get("webhook_url").and_then(|v| v.as_str()).unwrap_or("");
                    let webhook_url = render_template(raw_url, context, env);
                    if webhook_url.trim().is_empty() {
                        Err("Webhook URL Discord wajib diisi".to_string())
                    } else if let Err(e) = validate_safe_url(&webhook_url) {
                        Err(e)
                    } else {
                        let fut = client
                            .post(webhook_url.trim())
                            .json(&json!({ "content": message }))
                            .send();
                        match timeout(Duration::from_secs(timeout_secs), fut).await {
                            Ok(Ok(resp)) => {
                                let status = resp.status();
                                let text = truncate_output(read_body_limited(resp).await.unwrap_or_default());
                                if status.is_success() {
                                    Ok(json!({ "ok": true, "provider": "discord", "status": status.as_u16() }))
                                } else {
                                    Err(format!("Discord {}: {}", status.as_u16(), text))
                                }
                            }
                            Ok(Err(e)) => Err(e.to_string()),
                            Err(_) => Err(format!("Discord timeout ({} detik)", timeout_secs)),
                        }
                    }
                }
            }
            "wait" => {
                let secs = node.data.get("seconds").and_then(|v| v.as_u64()).unwrap_or(1).min(60);
                tokio::time::sleep(Duration::from_secs(secs)).await;
                Ok(context.clone())
            }
            "set" => {
                let raw_json = node.data.get("json").and_then(|v| v.as_str()).unwrap_or("{}");
                let rendered = render_template(raw_json, context, env);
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
                let timeout_secs = node
                    .data
                    .get("timeout_secs")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(15)
                    .clamp(1, 60);
                let raw_url = node.data.get("url").and_then(|v| v.as_str()).unwrap_or("");
                let url = render_template(raw_url, context, env);
                if url.trim().is_empty() {
                    Err("URL tidak boleh kosong".to_string())
                } else if let Err(e) = validate_safe_url(&url) {
                    Err(e)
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
                            client.post(&url).body(render_template(body, context, env))
                        }
                        "PUT" => {
                            let body = node.data.get("body").and_then(|v| v.as_str()).unwrap_or("");
                            client.put(&url).body(render_template(body, context, env))
                        }
                        "DELETE" => client.delete(&url),
                        _ => client.get(&url),
                    };

                    if let Some(hdr_str) = node.data.get("headers").and_then(|v| v.as_str()) {
                        let rendered_hdr = render_template(hdr_str, context, env);
                        if let Ok(map) = serde_json::from_str::<HashMap<String, String>>(&rendered_hdr) {
                            let mut hmap = HeaderMap::new();
                            for (k, v) in map {
                                if let (Ok(hn), Ok(hv)) = (
                                    HeaderName::from_bytes(k.as_bytes()),
                                    HeaderValue::from_str(&v),
                                ) {
                                    hmap.insert(hn, hv);
                                }
                            }
                            req = req.headers(hmap);
                        }
                    }

                    match timeout(Duration::from_secs(timeout_secs), req.send()).await {
                        Ok(Ok(resp)) => {
                            let status = resp.status();
                            let text = truncate_output(read_body_limited(resp).await.unwrap_or_default());
                            if status.is_success() {
                                let val = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!(text));
                                Ok(val)
                            } else {
                                Err(format!("HTTP {}: {}", status.as_u16(), text))
                            }
                        }
                        Ok(Err(e)) => Err(e.to_string()),
                        Err(_) => Err(format!("HTTP timeout ({} detik)", timeout_secs)),
                    }
                }
            }
            "shell" => {
                let timeout_secs = node
                    .data
                    .get("timeout_secs")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(30)
                    .clamp(1, 60);
                let raw_cmd = node.data.get("command").and_then(|v| v.as_str()).unwrap_or("");
                let cmd = render_template(raw_cmd, context, env);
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
                if !shell_node_enabled() {
                    Err("Shell node dinonaktifkan. Set ENABLE_SHELL_NODE=true untuk mengaktifkan di mode lokal/self-hosted.".to_string())
                } else if cmd.trim().is_empty() {
                    Err("Command tidak boleh kosong".to_string())
                } else if blocked.iter().any(|&b| lower.contains(b)) {
                    Err("Command diblokir demi keamanan".to_string())
                } else {
                    let mut command = Command::new("sh");
                    command.arg("-c").arg(&cmd).env_clear();
                    for key in ["PATH", "HOME", "LANG", "TERM"] {
                        if let Ok(val) = std::env::var(key) {
                            command.env(key, val);
                        }
                    }
                    match timeout(Duration::from_secs(timeout_secs), command.output()).await {
                        Ok(Ok(out)) => {
                            let stdout = truncate_output(String::from_utf8_lossy(&out.stdout).trim().to_string());
                            let stderr = truncate_output(String::from_utf8_lossy(&out.stderr).trim().to_string());
                            if out.status.success() {
                                Ok(json!(stdout))
                            } else {
                                Err(truncate_output(format!("{} {}", stdout, stderr).trim().to_string()))
                            }
                        }
                        Ok(Err(e)) => Err(e.to_string()),
                        Err(_) => Err(format!("Command timeout ({} detik)", timeout_secs)),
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
    }
}

pub async fn run_single_node(
    node: NodeItem,
    input: Value,
    env: &HashMap<String, String>,
) -> NodeLog {
    if node.node_type == "condition" {
        let op = node.data.get("operator").and_then(|v| v.as_str()).unwrap_or("contains");
        let val = node.data.get("value").and_then(|v| v.as_str()).unwrap_or("");
        let resolved_val = render_template(val, &input, env);
        let matched = eval_condition(op, &resolved_val, &input);
        return NodeLog {
            node_id: node.id,
            node_type: node.node_type,
            status: if matched { "true".to_string() } else { "false".to_string() },
            output: truncate_output(input.to_string()),
        };
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .unwrap_or_default();

    match execute_node(&node, &input, &client, env).await {
        Ok(out) => NodeLog {
            node_id: node.id,
            node_type: node.node_type,
            status: "ok".to_string(),
            output: redact_secrets(&truncate_output(out.to_string()), env),
        },
        Err(err) => NodeLog {
            node_id: node.id,
            node_type: node.node_type,
            status: "error".to_string(),
            output: redact_secrets(&truncate_output(err), env),
        },
    }
}

pub async fn run_workflow(
    nodes_json: &str,
    edges_json: &str,
    input: Value,
    env: &HashMap<String, String>,
) -> (String, Vec<NodeLog>) {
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
        if n.node_type == "trigger" || n.node_type == "webhook" {
            queue.push_back((n.id.clone(), input.clone()));
        }
    }
    if queue.is_empty() {
        if let Some(first) = nodes.first() {
            queue.push_back((first.id.clone(), input.clone()));
        }
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .unwrap_or_default();

    let mut logs: Vec<NodeLog> = Vec::new();
    let mut steps = 0usize;
    let mut had_unhandled_error = false;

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
            let resolved_val = render_template(val, &context, env);
            let matched = eval_condition(op, &resolved_val, &context);
            let branch = if matched { "true" } else { "false" };
            logs.push(NodeLog {
                node_id: node.id.clone(),
                node_type: node.node_type.clone(),
                status: branch.to_string(),
                output: truncate_output(context.to_string()),
            });
            for edge in edges.iter().filter(|e| e.source == node.id) {
                let h = edge.source_handle.as_deref().unwrap_or("true");
                if h == branch {
                    queue.push_back((edge.target.clone(), context.clone()));
                }
            }
            continue;
        }

        let continue_on_fail = node.data.get("continue_on_fail").and_then(|v| v.as_bool()).unwrap_or(false);
        let result = execute_node(node, &context, &client, env).await;

        match result {
            Ok(out) => {
                logs.push(NodeLog {
                    node_id: node.id.clone(),
                    node_type: node.node_type.clone(),
                    status: "ok".to_string(),
                    output: redact_secrets(&truncate_output(out.to_string()), env),
                });
                for edge in edges.iter().filter(|e| {
                    e.source == node.id && e.source_handle.as_deref() != Some("error")
                }) {
                    queue.push_back((edge.target.clone(), out.clone()));
                }
            }
            Err(err) => {
                let truncated_err = redact_secrets(&truncate_output(err.clone()), env);
                logs.push(NodeLog {
                    node_id: node.id.clone(),
                    node_type: node.node_type.clone(),
                    status: "error".to_string(),
                    output: truncated_err.clone(),
                });
                let error_edges: Vec<&EdgeItem> = edges
                    .iter()
                    .filter(|e| e.source == node.id && e.source_handle.as_deref() == Some("error"))
                    .collect();
                if !error_edges.is_empty() {
                    let err_ctx = json!({
                        "error": truncated_err,
                        "node_id": node.id,
                        "node_type": node.node_type,
                        "input": context
                    });
                    for edge in error_edges {
                        queue.push_back((edge.target.clone(), err_ctx.clone()));
                    }
                } else if continue_on_fail {
                    let err_ctx = json!({ "error": truncated_err });
                    for edge in edges.iter().filter(|e| {
                        e.source == node.id && e.source_handle.as_deref() != Some("error")
                    }) {
                        queue.push_back((edge.target.clone(), err_ctx.clone()));
                    }
                } else {
                    had_unhandled_error = true;
                    break;
                }
            }
        }
    }

    if had_unhandled_error {
        ("failed".to_string(), logs)
    } else {
        ("success".to_string(), logs)
    }
}
