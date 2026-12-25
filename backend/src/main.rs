fn cron_match_field(field: &str, val: u32) -> bool {
    let f = field.trim();
    if f == "*" {
        return true;
    }
    for part in f.split(',') {
        let part = part.trim();
        if let Some(step_str) = part.strip_prefix("*/") {
            if let Ok(step) = step_str.parse::<u32>() {
                if step > 0 && val % step == 0 {
                    return true;
                }
            }
        } else if let Some((a, b)) = part.split_once('-') {
            if let (Ok(start), Ok(end)) = (a.trim().parse::<u32>(), b.trim().parse::<u32>()) {
                if val >= start && val <= end {
                    return true;
                }
            }
        } else if let Ok(n) = part.parse::<u32>() {
            if val == n {
                return true;
            }
        }
    }
    false
}

fn cron_matches_now(expr: &str, now: chrono::DateTime<chrono::Utc>) -> bool {
    let parts: Vec<&str> = expr.split_whitespace().collect();
    if parts.len() != 5 {
        return false;
    }
    use chrono::{Datelike, Timelike};
    let dow = now.weekday().num_days_from_sunday();
    cron_match_field(parts[0], now.minute())
        && cron_match_field(parts[1], now.hour())
        && cron_match_field(parts[2], now.day())
        && cron_match_field(parts[3], now.month())
        && cron_match_field(parts[4], dow)
}

use aes_gcm::{aead::{Aead, KeyInit}, Aes256Gcm, Nonce};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use rand::RngCore;
mod engine;

use axum::{
    extract::{Path, State},
    http::{HeaderMap, HeaderValue, StatusCode},
    middleware,
    routing::{delete, get, post, put},
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{sqlite::SqlitePoolOptions, FromRow, SqlitePool};
use std::collections::{HashMap, VecDeque};
use std::net::SocketAddr;
use std::sync::{Arc, OnceLock};
use tokio::sync::Mutex;
use tower_http::cors::CorsLayer;
use uuid::Uuid;

static EPHEMERAL_ENC_KEY: OnceLock<[u8; 32]> = OnceLock::new();

fn is_production() -> bool {
    for var in ["APP_ENV", "NOCTFLOW_ENV", "NODE_ENV"] {
        if let Ok(v) = std::env::var(var) {
            if v.trim().eq_ignore_ascii_case("production") || v.trim().eq_ignore_ascii_case("prod") {
                return true;
            }
        }
    }
    false
}

fn encryption_key_bytes() -> [u8; 32] {
    let from_env = std::env::var("ENCRYPTION_KEY")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| std::env::var("CREDENTIALS_KEY").ok().filter(|s| !s.trim().is_empty()));

    if let Some(raw) = from_env {
        let trimmed = raw.trim();
        if is_production() && (trimmed.len() < 16 || trimmed == "noctflow-dev-key-ganti-di-prod") {
            panic!("ENCRYPTION_KEY tidak valid untuk mode produksi (minimal 16 karakter dan bukan default)");
        }
        let digest = Sha256::digest(trimmed.as_bytes());
        let mut out = [0u8; 32];
        out.copy_from_slice(&digest);
        return out;
    }

    if is_production() {
        panic!("ENCRYPTION_KEY wajib diset pada mode produksi");
    }

    *EPHEMERAL_ENC_KEY.get_or_init(|| {
        let mut key = [0u8; 32];
        rand::rngs::OsRng.fill_bytes(&mut key);
        key
    })
}

#[derive(Clone)]
struct AppState {
    db: SqlitePool,
    live_logs: Arc<Mutex<HashMap<String, VecDeque<String>>>>,
    rate_limits: Arc<Mutex<HashMap<String, (u32, std::time::Instant)>>>,
}

async fn check_rate_limit(
    state: &AppState,
    key: &str,
    max_requests: u32,
    window_secs: u64,
) -> Result<(), (StatusCode, Json<Value>)> {
    let mut map = state.rate_limits.lock().await;
    let now = std::time::Instant::now();
    let entry = map.entry(key.to_string()).or_insert((0, now));
    if now.duration_since(entry.1).as_secs() >= window_secs {
        *entry = (1, now);
        return Ok(());
    }
    if entry.0 >= max_requests {
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({ "error": "Terlalu banyak permintaan. Coba lagi beberapa saat." })),
        ));
    }
    entry.0 += 1;
    Ok(())
}

async fn security_headers_middleware(
    req: axum::http::Request<axum::body::Body>,
    next: middleware::Next,
) -> axum::response::Response {
    let mut resp = next.run(req).await;
    let headers = resp.headers_mut();
    headers.insert("x-content-type-options", HeaderValue::from_static("nosniff"));
    headers.insert("x-frame-options", HeaderValue::from_static("DENY"));
    headers.insert("referrer-policy", HeaderValue::from_static("no-referrer"));
    resp
}

#[derive(Debug, Serialize, FromRow)]
struct UserPublic {
    id: String,
    name: String,
    email: String,
    created_at: String,
}

#[derive(Debug, FromRow)]
struct UserAuth {
    id: String,
    name: String,
    email: String,
    password_hash: String,
    created_at: String,
}

#[derive(Debug, Serialize, FromRow)]
struct Workflow {
    id: String,
    user_id: String,
    name: String,
    nodes_json: String,
    edges_json: String,
    active: i64,
    interval_secs: i64,
    cron_expr: String,
    created_at: String,
}

#[derive(Debug, Serialize, FromRow)]
struct Execution {
    id: String,
    workflow_id: String,
    status: String,
    input_json: String,
    logs_json: String,
    duration_ms: i64,
    created_at: String,
}

#[derive(Debug, Serialize, FromRow)]
struct CredentialPublic {
    id: String,
    name: String,
    service: String,
    created_at: String,
}

#[derive(Debug, Deserialize)]
struct RegisterReq {
    name: String,
    email: String,
    password: String,
}

#[derive(Debug, Deserialize)]
struct LoginReq {
    email: String,
    password: String,
}

#[derive(Debug, Deserialize)]
struct ForgotReq {
    email: String,
}

#[derive(Debug, Deserialize)]
struct ResetReq {
    token: String,
    new_password: String,
}

#[derive(Debug, Deserialize)]
struct CreateWorkflow {
    name: String,
    nodes_json: String,
    edges_json: String,
    #[serde(default)]
    active: Option<i64>,
    #[serde(default)]
    interval_secs: Option<i64>,
    cron_expr: Option<String>,
}

#[derive(Debug, Deserialize)]
struct CreateCredential {
    name: String,
    service: String,
    secret: String,
}

fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn hash_password_rounds(password: &str, salt: &str, rounds: usize) -> String {
    let mut current = format!("{}:{}", salt, password);
    for _ in 0..rounds {
        let mut h = Sha256::new();
        h.update(current.as_bytes());
        current = hex::encode(h.finalize());
    }
    current
}

fn hash_password(password: &str, salt: &str) -> String {
    format!("v2${}${}", salt, hash_password_rounds(password, salt, 100_000))
}

fn verify_password(password: &str, stored: &str) -> bool {
    if let Some(rest) = stored.strip_prefix("v2$") {
        let Some((salt, expected)) = rest.split_once('$') else {
            return false;
        };
        let actual = hash_password_rounds(password, salt, 100_000);
        return ct_eq(actual.as_bytes(), expected.as_bytes());
    }
    let Some((salt, expected)) = stored.split_once('$') else {
        return false;
    };
    let actual = hash_password_rounds(password, salt, 4096);
    ct_eq(actual.as_bytes(), expected.as_bytes())
}

fn extract_bearer(headers: &HeaderMap) -> Option<String> {
    let raw = headers.get("authorization")?.to_str().ok()?;
    raw.strip_prefix("Bearer ").map(|s| s.trim().to_string())
}

async fn require_user(state: &AppState, headers: &HeaderMap) -> Result<UserPublic, (StatusCode, Json<Value>)> {
    let token = extract_bearer(headers).ok_or_else(|| {
        (StatusCode::UNAUTHORIZED, Json(json!({ "error": "Silakan masuk terlebih dahulu" })))
    })?;

    let row = sqlx::query_as::<_, (String, String, String, String, String)>(
        "SELECT u.id, u.name, u.email, u.created_at, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ?",
    )
    .bind(&token)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    let Some((id, name, email, created_at, expires_at)) = row else {
        return Err((StatusCode::UNAUTHORIZED, Json(json!({ "error": "Sesi tidak valid" }))));
    };

    if expires_at < Utc::now().to_rfc3339() {
        let _ = sqlx::query("DELETE FROM sessions WHERE token = ?").bind(&token).execute(&state.db).await;
        return Err((StatusCode::UNAUTHORIZED, Json(json!({ "error": "Sesi sudah kedaluwarsa" }))));
    }

    Ok(UserPublic { id, name, email, created_at })
}

async fn init_db() -> SqlitePool {
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect("sqlite:noctflow.db?mode=rwc")
        .await
        .expect("gagal konek sqlite");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            github_token TEXT NOT NULL DEFAULT '',
            github_username TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel users");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel sessions");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS password_resets (
            token TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel password_resets");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS workflows (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL,
            nodes_json TEXT NOT NULL,
            edges_json TEXT NOT NULL,
            active INTEGER NOT NULL DEFAULT 1,
            interval_secs INTEGER NOT NULL DEFAULT 0,
            cron_expr TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel workflows");
    let _ = sqlx::query("ALTER TABLE workflows ADD COLUMN interval_secs INTEGER NOT NULL DEFAULT 0").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE workflows ADD COLUMN cron_expr TEXT NOT NULL DEFAULT ''").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE users ADD COLUMN github_token TEXT NOT NULL DEFAULT ''").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE users ADD COLUMN github_username TEXT NOT NULL DEFAULT ''").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE executions ADD COLUMN input_json TEXT NOT NULL DEFAULT 'null'").execute(&pool).await;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS executions (
            id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL,
            user_id TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL,
            input_json TEXT NOT NULL DEFAULT 'null',
            logs_json TEXT NOT NULL,
            duration_ms INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel executions");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS credentials (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            service TEXT NOT NULL,
            secret TEXT NOT NULL,
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel credentials");

    let _ = sqlx::query("ALTER TABLE workflows ADD COLUMN user_id TEXT NOT NULL DEFAULT ''").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE workflows ADD COLUMN active INTEGER NOT NULL DEFAULT 1").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE executions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''").execute(&pool).await;
    let _ = sqlx::query("ALTER TABLE executions ADD COLUMN duration_ms INTEGER NOT NULL DEFAULT 0").execute(&pool).await;

    pool
}

async fn create_session(db: &SqlitePool, user_id: &str) -> Result<String, StatusCode> {
    let token = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let expires_at = (Utc::now() + Duration::days(7)).to_rfc3339();
    sqlx::query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
        .bind(&token)
        .bind(user_id)
        .bind(&expires_at)
        .execute(db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(token)
}

async fn register(
    State(state): State<AppState>,
    Json(payload): Json<RegisterReq>,
) -> Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)> {
    let email = payload.email.trim().to_lowercase();
    check_rate_limit(&state, &format!("register:{}", email), 10, 60).await?;
    let name = payload.name.trim();
    if name.is_empty() || !email.contains('@') || payload.password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Nama wajib diisi, email valid, dan password minimal 6 karakter" })),
        ));
    }

    let id = Uuid::new_v4().to_string();
    let salt = Uuid::new_v4().simple().to_string();
    let pw_hash = hash_password(&payload.password, &salt);
    let created_at = Utc::now().to_rfc3339();

    sqlx::query("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(&id)
        .bind(name)
        .bind(&email)
        .bind(&pw_hash)
        .bind(&created_at)
        .execute(&state.db)
        .await
        .map_err(|_| {
            (StatusCode::CONFLICT, Json(json!({ "error": "Email sudah terdaftar" })))
        })?;

    let token = create_session(&state.db, &id)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal membuat sesi" }))))?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "token": token,
            "user": UserPublic { id, name: name.to_string(), email, created_at }
        })),
    ))
}

async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let email = payload.email.trim().to_lowercase();
    check_rate_limit(&state, &format!("login:{}", email), 15, 60).await?;
    let user = sqlx::query_as::<_, UserAuth>(
        "SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    let Some(u) = user else {
        return Err((StatusCode::UNAUTHORIZED, Json(json!({ "error": "Email atau password salah" }))));
    };

    if !verify_password(&payload.password, &u.password_hash) {
        return Err((StatusCode::UNAUTHORIZED, Json(json!({ "error": "Email atau password salah" }))));
    }

    let token = create_session(&state.db, &u.id)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal membuat sesi" }))))?;

    Ok(Json(json!({
        "token": token,
        "user": UserPublic { id: u.id, name: u.name, email: u.email, created_at: u.created_at }
    })))
}

async fn logout(State(state): State<AppState>, headers: HeaderMap) -> StatusCode {
    if let Some(token) = extract_bearer(&headers) {
        let _ = sqlx::query("DELETE FROM sessions WHERE token = ?").bind(token).execute(&state.db).await;
    }
    StatusCode::NO_CONTENT
}

async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<UserPublic>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    Ok(Json(user))
}

async fn forgot_password(
    State(state): State<AppState>,
    Json(payload): Json<ForgotReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let email = payload.email.trim().to_lowercase();
    check_rate_limit(&state, &format!("forgot:{}", email), 5, 60).await?;
    let row = sqlx::query_as::<_, (String,)>("SELECT id FROM users WHERE email = ?")
        .bind(&email)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    if let Some((user_id,)) = row {
        let token = Uuid::new_v4().simple().to_string();
        let expires_at = (Utc::now() + Duration::hours(1)).to_rfc3339();
        let _ = sqlx::query("INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(&token)
            .bind(&user_id)
            .bind(&expires_at)
            .execute(&state.db)
            .await;
        if matches!(std::env::var("ALLOW_DEV_RESET_TOKEN").as_deref(), Ok("true") | Ok("1")) {
            return Ok(Json(json!({ "message": "Token reset dibuat", "reset_token": token })));
        }
    }

    Ok(Json(json!({ "message": "Jika email terdaftar, token reset telah dikirim" })))
}

async fn reset_password(
    State(state): State<AppState>,
    Json(payload): Json<ResetReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    check_rate_limit(&state, "reset:global", 10, 60).await?;
    if payload.new_password.len() < 6 {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Password minimal 6 karakter" }))));
    }

    let row = sqlx::query_as::<_, (String, String)>(
        "SELECT user_id, expires_at FROM password_resets WHERE token = ?",
    )
    .bind(payload.token.trim())
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    let Some((user_id, expires_at)) = row else {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Token reset tidak valid" }))));
    };

    if expires_at < Utc::now().to_rfc3339() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Token reset kedaluwarsa" }))));
    }

    let salt = Uuid::new_v4().simple().to_string();
    let pw_hash = hash_password(&payload.new_password, &salt);

    sqlx::query("UPDATE users SET password_hash = ? WHERE id = ?")
        .bind(&pw_hash)
        .bind(&user_id)
        .execute(&state.db)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal update password" }))))?;

    let _ = sqlx::query("DELETE FROM password_resets WHERE token = ?")
        .bind(payload.token.trim())
        .execute(&state.db)
        .await;
    let _ = sqlx::query("DELETE FROM sessions WHERE user_id = ?").bind(&user_id).execute(&state.db).await;

    Ok(Json(json!({ "message": "Password berhasil diubah" })))
}

async fn dashboard(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let total_wf: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM workflows WHERE user_id = ?")
        .bind(&user.id)
        .fetch_one(&state.db)
        .await
        .unwrap_or((0,));
    let active_wf: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM workflows WHERE user_id = ? AND active = 1")
        .bind(&user.id)
        .fetch_one(&state.db)
        .await
        .unwrap_or((0,));
    let total_ex: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM executions WHERE user_id = ?")
        .bind(&user.id)
        .fetch_one(&state.db)
        .await
        .unwrap_or((0,));
    let ok_ex: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM executions WHERE user_id = ? AND status = 'success'")
        .bind(&user.id)
        .fetch_one(&state.db)
        .await
        .unwrap_or((0,));
    let fail_ex: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM executions WHERE user_id = ? AND status = 'failed'")
        .bind(&user.id)
        .fetch_one(&state.db)
        .await
        .unwrap_or((0,));
    let recent = sqlx::query_as::<_, Execution>(
        "SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE user_id = ? ORDER BY created_at DESC LIMIT 8",
    )
    .bind(&user.id)
    .fetch_all(&state.db)
    .await
    .unwrap_or_default();

    Ok(Json(json!({
        "total_workflows": total_wf.0,
        "active_workflows": active_wf.0,
        "total_executions": total_ex.0,
        "successful_executions": ok_ex.0,
        "failed_executions": fail_ex.0,
        "recent_executions": recent
    })))
}

async fn list_workflows(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<Workflow>>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let rows = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE user_id = ? ORDER BY created_at DESC",
    )
    .bind(&user.id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;
    Ok(Json(rows))
}

async fn create_workflow(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateWorkflow>,
) -> Result<(StatusCode, Json<Workflow>), (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let wf = Workflow {
        id: Uuid::new_v4().to_string(),
        user_id: user.id,
        name: payload.name.trim().to_string(),
        nodes_json: payload.nodes_json,
        edges_json: payload.edges_json,
        active: payload.active.unwrap_or(1),
        interval_secs: payload.interval_secs.unwrap_or(0).max(0),
        cron_expr: payload.cron_expr.unwrap_or_default().trim().to_string(),
        created_at: Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO workflows (id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&wf.id)
    .bind(&wf.user_id)
    .bind(&wf.name)
    .bind(&wf.nodes_json)
    .bind(&wf.edges_json)
    .bind(wf.active)
    .bind(wf.interval_secs)
    .bind(&wf.cron_expr)
    .bind(&wf.created_at)
    .execute(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal simpan workflow" }))))?;

    Ok((StatusCode::CREATED, Json(wf)))
}

async fn update_workflow(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(payload): Json<CreateWorkflow>,
) -> Result<Json<Workflow>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let res = sqlx::query(
        "UPDATE workflows SET name = ?, nodes_json = ?, edges_json = ?, active = ?, interval_secs = ?, cron_expr = ?
         WHERE id = ? AND user_id = ?",
    )
    .bind(payload.name.trim())
    .bind(&payload.nodes_json)
    .bind(&payload.edges_json)
    .bind(payload.active.unwrap_or(1))
    .bind(payload.interval_secs.unwrap_or(0).max(0))
    .bind(payload.cron_expr.unwrap_or_default().trim().to_string())
    .bind(&id)
    .bind(&user.id)
    .execute(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    if res.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow tidak ditemukan" }))));
    }

    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at FROM workflows WHERE id = ?",
    )
    .bind(&id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    Ok(Json(wf))
}

async fn delete_workflow(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    sqlx::query("DELETE FROM workflows WHERE id = ? AND user_id = ?")
        .bind(&id)
        .bind(&user.id)
        .execute(&state.db)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;
    Ok(StatusCode::NO_CONTENT)
}

fn decrypt_secret(stored: &str) -> Option<String> {
    let (nonce_b64, ct_b64) = stored.split_once(':')?;
    let key = encryption_key_bytes();
    let cipher = Aes256Gcm::new_from_slice(&key).ok()?;
    let nonce_bytes = STANDARD.decode(nonce_b64).ok()?;
    let nonce = Nonce::try_from(nonce_bytes.as_slice()).ok()?;
    let ct = STANDARD.decode(ct_b64).ok()?;
    let plain = cipher.decrypt(&nonce, ct.as_ref()).ok()?;
    String::from_utf8(plain).ok()
}

async fn load_user_env(db: &SqlitePool, user_id: &str) -> HashMap<String, String> {
    let mut env = HashMap::new();
    let rows = sqlx::query_as::<_, (String, String)>(
        "SELECT name, secret FROM credentials WHERE user_id = ?",
    )
    .bind(user_id)
    .fetch_all(db)
    .await
    .unwrap_or_default();
    for (name, secret) in rows {
        if let Some(plain) = decrypt_secret(&secret) {
            env.insert(name, plain);
        }
    }
    env
}

async fn run_and_store(
    db: &SqlitePool,
    wf: &Workflow,
    input: Value,
    live_logs: Option<&Arc<Mutex<HashMap<String, VecDeque<String>>>>>,
) -> Result<Execution, StatusCode> {
    let input_json = serde_json::to_string(&input).unwrap_or_else(|_| "null".to_string());
    let env = load_user_env(db, &wf.user_id).await;
    let start = std::time::Instant::now();
    let (status, logs) = engine::run_workflow(&wf.nodes_json, &wf.edges_json, input, &env).await;
    let duration_ms = start.elapsed().as_millis() as i64;
    let raw_logs_json = serde_json::to_string(&logs).unwrap_or_else(|_| "[]".to_string());
    let logs_json = engine::redact_secrets(&raw_logs_json, &env);

    let exec = Execution {
        id: Uuid::new_v4().to_string(),
        workflow_id: wf.id.clone(),
        input_json: engine::redact_secrets(&input_json, &env),
        status,
        logs_json,
        duration_ms,
        created_at: Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO executions (id, workflow_id, user_id, status, input_json, logs_json, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&exec.id)
    .bind(&exec.workflow_id)
    .bind(&wf.user_id)
    .bind(&exec.status)
    .bind(&exec.input_json)
    .bind(&exec.logs_json)
    .bind(exec.duration_ms)
    .bind(&exec.created_at)
    .execute(db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    if let Some(buf) = live_logs {
        let mut map = buf.lock().await;
        let q = map.entry(wf.user_id.clone()).or_insert_with(|| VecDeque::with_capacity(200));
        for l in &logs {
            let line = engine::redact_secrets(
                &format!("[{}] {} ({}): {}", wf.name, l.node_id, l.status, l.output),
                &env,
            );
            if q.len() >= 200 {
                q.pop_front();
            }
            q.push_back(line);
        }
    }
    Ok(exec)
}

async fn execute_workflow(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> Result<Json<Execution>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE id = ? AND user_id = ?",
    )
    .bind(&id)
    .bind(&user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?
    .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow tidak ditemukan" }))))?;

    let input = body.map(|b| b.0).unwrap_or(Value::Null);
    let exec = run_and_store(&state.db, &wf, input, Some(&state.live_logs))
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Eksekusi gagal" }))))?;
    Ok(Json(exec))
}

async fn webhook_trigger(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> Result<Json<Execution>, StatusCode> {
    if check_rate_limit(&state, &format!("webhook:{}", id), 60, 60).await.is_err() {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE id = ? AND active = 1",
    )
    .bind(&id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .ok_or(StatusCode::NOT_FOUND)?;

    let input = body.map(|b| b.0).unwrap_or(Value::Null);
    let exec = run_and_store(&state.db, &wf, input, Some(&state.live_logs)).await?;
    Ok(Json(exec))
}

async fn custom_hook_trigger(
    State(state): State<AppState>,
    Path(hook_path): Path<String>,
    body: Option<Json<Value>>,
) -> Result<Json<Execution>, (StatusCode, Json<Value>)> {
    let target = hook_path.trim().trim_matches('/').to_lowercase();
    if target.is_empty() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Webhook path kosong" }))));
    }
    check_rate_limit(&state, &format!("hook:{}", target), 60, 60).await?;

    let rows = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE active = 1 ORDER BY created_at DESC",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    let matched = rows.into_iter().find(|wf| {
        let Ok(nodes) = serde_json::from_str::<Vec<Value>>(&wf.nodes_json) else {
            return false;
        };
        nodes.iter().any(|n| {
            let ntype = n.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if ntype != "webhook" {
                return false;
            }
            let p = n
                .get("data")
                .and_then(|d| d.get("path"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .trim_matches('/')
                .to_lowercase();
            !p.is_empty() && p == target
        })
    });

    let Some(wf) = matched else {
        return Err((StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow webhook tidak ditemukan" }))));
    };

    let input = body.map(|b| b.0).unwrap_or(Value::Null);
    let exec = run_and_store(&state.db, &wf, input, Some(&state.live_logs))
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Eksekusi gagal" }))))?;
    Ok(Json(exec))
}

async fn list_executions(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Vec<Execution>>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let rows = sqlx::query_as::<_, Execution>(
        "SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE workflow_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30",
    )
    .bind(id)
    .bind(&user.id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;
    Ok(Json(rows))
}

async fn list_all_executions(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<Execution>>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let rows = sqlx::query_as::<_, Execution>(
        "SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
    )
    .bind(&user.id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;
    Ok(Json(rows))
}

async fn list_credentials(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<CredentialPublic>>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let rows = sqlx::query_as::<_, CredentialPublic>(
        "SELECT id, name, service, created_at FROM credentials WHERE user_id = ? ORDER BY created_at DESC",
    )
    .bind(&user.id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;
    Ok(Json(rows))
}

fn encrypt_secret(plain: &str) -> Result<String, (StatusCode, Json<Value>)> {
    let key = encryption_key_bytes();
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Key enkripsi tidak valid" }))))?;
    let mut nonce_bytes = [0u8; 12];
    rand::rngs::OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::try_from(&nonce_bytes[..])
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal membuat nonce" }))))?;
    let ct = cipher
        .encrypt(&nonce, plain.as_bytes())
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal enkripsi secret" }))))?;
    Ok(format!("{}:{}", STANDARD.encode(nonce_bytes), STANDARD.encode(ct)))
}

async fn create_credential(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateCredential>,
) -> Result<(StatusCode, Json<CredentialPublic>), (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    if payload.name.trim().is_empty() || payload.secret.trim().is_empty() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Nama dan secret wajib diisi" }))));
    }
    let cred = CredentialPublic {
        id: Uuid::new_v4().to_string(),
        name: payload.name.trim().to_string(),
        service: payload.service.trim().to_string(),
        created_at: Utc::now().to_rfc3339(),
    };
    sqlx::query(
        "INSERT INTO credentials (id, user_id, name, service, secret, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&cred.id)
    .bind(&user.id)
    .bind(&cred.name)
    .bind(&cred.service)
    .bind(encrypt_secret(payload.secret.trim())?)
    .bind(&cred.created_at)
    .execute(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal simpan credential" }))))?;
    Ok((StatusCode::CREATED, Json(cred)))
}

async fn delete_credential(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    sqlx::query("DELETE FROM credentials WHERE id = ? AND user_id = ?")
        .bind(id)
        .bind(&user.id)
        .execute(&state.db)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;
    Ok(StatusCode::NO_CONTENT)
}


#[derive(Debug, Deserialize)]
struct GithubCallbackQuery {
    code: String,
}

#[derive(Debug, Deserialize)]
struct PushGithubReq {
    repo: String,
    #[serde(default)]
    path: Option<String>,
    #[serde(default)]
    branch: Option<String>,
}

async fn github_auth_redirect() -> axum::response::Redirect {
    let client_id = std::env::var("GITHUB_CLIENT_ID").unwrap_or_default();
    let redirect = std::env::var("GITHUB_REDIRECT_URI")
        .unwrap_or_else(|_| "http://localhost:3000/api/auth/github/callback".to_string());
    let url = format!(
        "https://github.com/login/oauth/authorize?client_id={}&redirect_uri={}&scope=repo,read:user,user:email",
        client_id, redirect
    );
    axum::response::Redirect::temporary(&url)
}

async fn github_auth_callback(
    State(state): State<AppState>,
    axum::extract::Query(q): axum::extract::Query<GithubCallbackQuery>,
) -> axum::response::Redirect {
    let frontend = std::env::var("FRONTEND_URL").unwrap_or_else(|_| "http://localhost:5173".to_string());
    let client_id = std::env::var("GITHUB_CLIENT_ID").unwrap_or_default();
    let client_secret = std::env::var("GITHUB_CLIENT_SECRET").unwrap_or_default();

    let client = reqwest::Client::new();
    let token_res = client
        .post("https://github.com/login/oauth/access_token")
        .header("Accept", "application/json")
        .json(&json!({
            "client_id": client_id,
            "client_secret": client_secret,
            "code": q.code
        }))
        .send()
        .await;

    let Ok(resp) = token_res else {
        return axum::response::Redirect::temporary(&format!("{}?gh_error=token_req", frontend));
    };
    let Ok(token_json) = resp.json::<Value>().await else {
        return axum::response::Redirect::temporary(&format!("{}?gh_error=token_parse", frontend));
    };
    let Some(gh_token) = token_json.get("access_token").and_then(|v| v.as_str()) else {
        return axum::response::Redirect::temporary(&format!("{}?gh_error=no_token", frontend));
    };

    let user_res = client
        .get("https://api.github.com/user")
        .header("User-Agent", "NoctFlow")
        .bearer_auth(gh_token)
        .send()
        .await;
    let Ok(u_resp) = user_res else {
        return axum::response::Redirect::temporary(&format!("{}?gh_error=user_req", frontend));
    };
    let Ok(u_json) = u_resp.json::<Value>().await else {
        return axum::response::Redirect::temporary(&format!("{}?gh_error=user_parse", frontend));
    };

    let gh_login = u_json.get("login").and_then(|v| v.as_str()).unwrap_or("github-user").to_string();
    let gh_name = u_json.get("name").and_then(|v| v.as_str()).unwrap_or(&gh_login).to_string();
    let email = u_json
        .get("email")
        .and_then(|v| v.as_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_else(|| format!("{}@users.noreply.github.com", gh_login.to_lowercase()));

    let existing = sqlx::query_scalar::<_, String>("SELECT id FROM users WHERE email = ?")
        .bind(&email)
        .fetch_optional(&state.db)
        .await
        .ok()
        .flatten();

    let enc_gh_token = encrypt_secret(gh_token).ok().unwrap_or_default();
    let user_id = if let Some(id) = existing {
        let _ = sqlx::query("UPDATE users SET github_token = ?, github_username = ? WHERE id = ?")
            .bind(&enc_gh_token)
            .bind(&gh_login)
            .bind(&id)
            .execute(&state.db)
            .await;
        id
    } else {
        let id = uuid::Uuid::new_v4().to_string();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, github_token, github_username, created_at) VALUES (?, ?, ?, '', ?, ?, ?)",
        )
        .bind(&id)
        .bind(&gh_name)
        .bind(&email)
        .bind(&enc_gh_token)
        .bind(&gh_login)
        .bind(&now)
        .execute(&state.db)
        .await;
        id
    };

    let Ok(sess_token) = create_session(&state.db, &user_id).await else {
        return axum::response::Redirect::temporary(&format!("{}?gh_error=session", frontend));
    };

    axum::response::Redirect::temporary(&format!("{}?gh_token={}", frontend, sess_token))
}

async fn push_workflow_github(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(payload): Json<PushGithubReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let stored_gh_token = sqlx::query_scalar::<_, String>("SELECT github_token FROM users WHERE id = ?")
        .bind(&user.id)
        .fetch_optional(&state.db)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    let gh_token = decrypt_secret(&stored_gh_token).unwrap_or_default();

    if gh_token.is_empty() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Akun belum terhubung dengan GitHub" }))));
    }

    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at FROM workflows WHERE id = ? AND user_id = ?",
    )
    .bind(&id)
    .bind(&user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?
    .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow tidak ditemukan" }))))?;

    let content_json = serde_json::to_string_pretty(&json!({
        "name": wf.name,
        "active": wf.active,
        "interval_secs": wf.interval_secs,
        "cron_expr": wf.cron_expr,
        "nodes": serde_json::from_str::<Value>(&wf.nodes_json).unwrap_or(json!([])),
        "edges": serde_json::from_str::<Value>(&wf.edges_json).unwrap_or(json!([]))
    }))
    .unwrap_or_default();

    use base64::{engine::general_purpose::STANDARD, Engine as _};
    let encoded = STANDARD.encode(content_json.as_bytes());
    let file_path = payload
        .path
        .unwrap_or_else(|| format!("workflows/{}.json", wf.id));
    let branch = payload.branch.unwrap_or_else(|| "main".to_string());
    let api_url = format!("https://api.github.com/repos/{}/contents/{}", payload.repo.trim(), file_path);

    let client = reqwest::Client::new();
    let existing_sha = client
        .get(&api_url)
        .header("User-Agent", "NoctFlow")
        .bearer_auth(&gh_token)
        .query(&[("ref", &branch)])
        .send()
        .await
        .ok()
        .and_then(|r| if r.status().is_success() { Some(r) } else { None });

    let sha = match existing_sha {
        Some(r) => r.json::<Value>().await.ok().and_then(|v| v.get("sha").and_then(|s| s.as_str()).map(|s| s.to_string())),
        None => None,
    };

    let mut body = json!({
        "message": format!("sync workflow {}", wf.name),
        "content": encoded,
        "branch": branch
    });
    if let Some(s) = sha {
        body["sha"] = json!(s);
    }

    let put_res = client
        .put(&api_url)
        .header("User-Agent", "NoctFlow")
        .bearer_auth(&gh_token)
        .json(&body)
        .send()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, Json(json!({ "error": e.to_string() }))))?;

    let status = put_res.status();
    if !status.is_success() {
        return Err((StatusCode::BAD_GATEWAY, Json(json!({ "error": "Gagal push ke GitHub" }))));
    }

    Ok(Json(json!({ "ok": true, "path": file_path, "repo": payload.repo })))
}


async fn replay_execution(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Execution>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let row = sqlx::query_as::<_, Execution>(
        "SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE id = ? AND user_id = ?",
    )
    .bind(&id)
    .bind(&user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?
    .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({ "error": "Eksekusi tidak ditemukan" }))))?;

    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE id = ? AND user_id = ?",
    )
    .bind(&row.workflow_id)
    .bind(&user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?
    .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow tidak ditemukan" }))))?;

    let input: Value = serde_json::from_str(&row.input_json).unwrap_or(Value::Null);
    let exec = run_and_store(&state.db, &wf, input, Some(&state.live_logs))
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal replay workflow" }))))?;
    Ok(Json(exec))
}


#[derive(Debug, Deserialize)]
struct TestNodeReq {
    node: engine::NodeItem,
    #[serde(default)]
    input: Value,
}

#[derive(Debug, Deserialize)]
struct GenerateWorkflowAiReq {
    prompt: String,
    #[serde(default)]
    base_url: Option<String>,
    model: String,
    #[serde(default)]
    credential_name: Option<String>,
}

fn strip_code_fences(raw: &str) -> &str {
    let trimmed = raw.trim();
    if let Some(after_open) = trimmed.strip_prefix("```") {
        let content = after_open
            .strip_prefix("json")
            .or_else(|| after_open.strip_prefix("JSON"))
            .unwrap_or(after_open)
            .trim_start_matches(['\r', '\n']);
        if let Some(inner) = content.strip_suffix("```") {
            return inner.trim();
        }
        return content.trim();
    }
    trimmed
}

async fn generate_workflow_ai(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<GenerateWorkflowAiReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let user_prompt = payload.prompt.trim();
    if user_prompt.is_empty() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Instruksi workflow tidak boleh kosong" }))));
    }

    let base_url = payload
        .base_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("https://api.openai.com/v1")
        .to_string();
    let model = payload.model.trim().to_string();
    if model.is_empty() {
        return Err((StatusCode::BAD_REQUEST, Json(json!({ "error": "Model tidak boleh kosong" }))));
    }

    let api_key = if let Some(cred_name) = payload
        .credential_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let env = load_user_env(&state.db, &user.id).await;
        let Some(secret) = env.get(cred_name) else {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": format!("Credential '{}' tidak ditemukan", cred_name) })),
            ));
        };
        secret.clone()
    } else {
        String::new()
    };

    let system_prompt = r#"You are a workflow generator for NoctFlow.
Respond with ONLY a single valid JSON object and NO markdown fences, NO explanations.
Format:
{
  "name": "Short workflow name",
  "cron_expr": "",
  "nodes": [
    {
      "id": "1",
      "type": "trigger",
      "position": { "x": 200, "y": 60 },
      "data": { "label": "Start", "nodeType": "trigger" }
    }
  ],
  "edges": [
    { "id": "e1", "source": "1", "target": "2", "source_handle": null }
  ]
}
Supported node types and their data fields:
- trigger: { label, nodeType }
- webhook: { label, nodeType, path }
- http_request: { label, nodeType, method, url, headers, body, timeout_secs }
- shell: { label, nodeType, command, timeout_secs }
- condition: { label, nodeType, operator ("contains"|"equals"|"not_contains"|"not_empty"), value } (edges use source_handle "true" or "false")
- wait: { label, nodeType, seconds }
- set: { label, nodeType, json }
- notify: { label, nodeType, provider ("discord"|"telegram"), webhook_url, bot_token, chat_id, message, timeout_secs }
- ai_agent: { label, nodeType, base_url, model, api_key, system_prompt, prompt, timeout_secs }
Action nodes may also route failure via edge source_handle "error".
Use {{ $env.NAME }} placeholders for secrets (never invent real keys).
Use string IDs for nodes and edges, and vertical spacing of ~140px on y axis."#;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .unwrap_or_default();

    let raw_content = engine::call_chat_completions(
        &client,
        &base_url,
        &model,
        &api_key,
        system_prompt,
        user_prompt,
        30,
    )
    .await
    .map_err(|e| {
        let mut temp_env = HashMap::new();
        if !api_key.is_empty() {
            temp_env.insert("key".to_string(), api_key.clone());
        }
        (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": engine::redact_secrets(&e, &temp_env) })),
        )
    })?;

    let cleaned = strip_code_fences(&raw_content);
    let parsed: Value = serde_json::from_str(cleaned).map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": format!("Model mengembalikan JSON tidak valid: {}", e) })),
        )
    })?;

    let name = parsed
        .get("name")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Workflow AI")
        .to_string();
    let cron_expr = parsed
        .get("cron_expr")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let nodes = parsed
        .get("nodes")
        .and_then(|v| v.as_array())
        .ok_or_else(|| (StatusCode::BAD_GATEWAY, Json(json!({ "error": "JSON hasil AI tidak memiliki array nodes" }))))?;
    let edges = parsed
        .get("edges")
        .and_then(|v| v.as_array())
        .ok_or_else(|| (StatusCode::BAD_GATEWAY, Json(json!({ "error": "JSON hasil AI tidak memiliki array edges" }))))?;

    Ok(Json(json!({
        "name": name,
        "cron_expr": cron_expr,
        "nodes": nodes,
        "edges": edges
    })))
}

async fn test_single_node(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<TestNodeReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let env = load_user_env(&state.db, &user.id).await;
    let start = std::time::Instant::now();
    let log = engine::run_single_node(payload.node, payload.input, &env).await;
    let duration_ms = start.elapsed().as_millis() as i64;
    Ok(Json(json!({
        "log": log,
        "duration_ms": duration_ms
    })))
}

#[derive(Debug, Deserialize)]
struct BugReportReq {
    title: String,
    description: String,
    #[serde(default)]
    steps: Option<String>,
    #[serde(default)]
    meta: Option<String>,
}

fn encode_uri_component(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

async fn submit_bug_report(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<BugReportReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let title = payload.title.trim();
    let description = payload.description.trim();
    if title.is_empty() || description.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul dan deskripsi bug wajib diisi" })),
        ));
    }
    if title.chars().count() > 160 || description.chars().count() > 3000 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul maks 160 karakter dan deskripsi maks 3000 karakter" })),
        ));
    }

    let user_opt = require_user(&state, &headers).await.ok();
    let reporter_key = user_opt
        .as_ref()
        .map(|u| u.id.clone())
        .unwrap_or_else(|| "anon".to_string());
    let reporter_label = user_opt
        .as_ref()
        .map(|u| format!("{} <{}>", u.name, u.email))
        .unwrap_or_else(|| "Anonim".to_string());

    check_rate_limit(&state, &format!("bug:{}", reporter_key), 4, 60).await?;

    let steps = payload
        .steps
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(2000).collect::<String>());
    let meta = payload
        .meta
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(400).collect::<String>());

    let mut message = format!(
        "[NoctFlow Bug Report]\nJudul: {}\nPelapor: {}\n\nDeskripsi:\n{}",
        title, reporter_label, description
    );
    if let Some(ref st) = steps {
        message.push_str(&format!("\n\nLangkah Reproduksi:\n{}", st));
    }
    if let Some(ref mt) = meta {
        message.push_str(&format!("\n\nInfo:\n{}", mt));
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .unwrap_or_default();

    let mut delivered = false;

    if let Ok(webhook_url) = std::env::var("BUG_WEBHOOK_URL") {
        let trimmed = webhook_url.trim();
        if !trimmed.is_empty() {
            let discord_text: String = message.chars().take(1950).collect();
            if let Ok(resp) = client
                .post(trimmed)
                .json(&json!({ "content": discord_text }))
                .send()
                .await
            {
                if resp.status().is_success() {
                    delivered = true;
                }
            }
        }
    }

    if let (Ok(tg_token), Ok(tg_chat)) = (
        std::env::var("BUG_TELEGRAM_TOKEN"),
        std::env::var("BUG_TELEGRAM_CHAT_ID"),
    ) {
        let token_t = tg_token.trim();
        let chat_t = tg_chat.trim();
        if !token_t.is_empty() && !chat_t.is_empty() {
            let tg_url = format!("https://api.telegram.org/bot{}/sendMessage", token_t);
            let tg_text: String = message.chars().take(3800).collect();
            if let Ok(resp) = client
                .post(&tg_url)
                .json(&json!({ "chat_id": chat_t, "text": tg_text }))
                .send()
                .await
            {
                if resp.status().is_success() {
                    delivered = true;
                }
            }
        }
    }

    let issue_body = {
        let mut b = format!("**Deskripsi**\n{}\n", description);
        if let Some(st) = steps {
            b.push_str(&format!("\n**Langkah Reproduksi**\n{}\n", st));
        }
        if let Some(mt) = meta {
            b.push_str(&format!("\n**Info**\n{}\n", mt));
        }
        b
    };
    let fallback_url = format!(
        "https://github.com/N0CT1C-S/NoctFlow/issues/new?title={}&body={}",
        encode_uri_component(title),
        encode_uri_component(&issue_body)
    );

    Ok(Json(json!({
        "ok": true,
        "delivered": delivered,
        "fallback_url": fallback_url
    })))
}

async fn latest_live_logs(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<String>>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let logs = state.live_logs.lock().await;
    let user_logs = logs
        .get(&user.id)
        .map(|q| q.iter().cloned().collect())
        .unwrap_or_default();
    Ok(Json(user_logs))
}

#[tokio::main]
async fn main() {
    let _ = encryption_key_bytes();
    let db = init_db().await;
    let live_logs = Arc::new(Mutex::new(HashMap::new()));
    let rate_limits = Arc::new(Mutex::new(HashMap::new()));
    let state = AppState { db, live_logs, rate_limits };

    let allowed_origins: Vec<HeaderValue> = std::env::var("ALLOWED_ORIGINS")
        .or_else(|_| std::env::var("ALLOWED_ORIGIN"))
        .unwrap_or_else(|_| "http://localhost:5173".to_string())
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "*")
        .filter_map(|s| s.parse::<HeaderValue>().ok())
        .collect();

    let cors = if allowed_origins.is_empty() {
        CorsLayer::new()
            .allow_origin("http://localhost:5173".parse::<HeaderValue>().expect("origin tidak valid"))
    } else {
        CorsLayer::new().allow_origin(allowed_origins)
    }
    .allow_methods([
        axum::http::Method::GET,
        axum::http::Method::POST,
        axum::http::Method::PUT,
        axum::http::Method::DELETE,
        axum::http::Method::OPTIONS,
    ])
    .allow_headers([axum::http::header::AUTHORIZATION, axum::http::header::CONTENT_TYPE]);

    let app = Router::new()
        .route("/api/auth/register", post(register))
        .route("/api/auth/github", get(github_auth_redirect))
        .route("/api/auth/github/callback", get(github_auth_callback))
        .route("/api/workflows/:id/push-github", post(push_workflow_github))
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
        .route("/api/auth/forgot", post(forgot_password))
        .route("/api/auth/reset", post(reset_password))
        .route("/api/dashboard", get(dashboard))
        .route("/api/workflows", get(list_workflows).post(create_workflow))
        .route("/api/workflows/:id", put(update_workflow).delete(delete_workflow))
        .route("/api/workflows/:id/run", post(execute_workflow))
        .route("/api/nodes/test", post(test_single_node))
        .route("/api/ai/generate-workflow", post(generate_workflow_ai))
        .route("/api/workflows/:id/executions", get(list_executions))
        .route("/api/executions/:id/replay", post(replay_execution))
        .route("/api/executions/live-logs", get(latest_live_logs))
        .route("/api/executions", get(list_all_executions))
        .route("/api/credentials", get(list_credentials).post(create_credential))
        .route("/api/credentials/:id", delete(delete_credential))
        .route("/api/bug-report", post(submit_bug_report))
        .route("/api/hooks/*path", post(custom_hook_trigger))
        .route("/webhook/:id", post(webhook_trigger))
        .layer(middleware::from_fn(security_headers_middleware))
        .layer(cors)
        .with_state(state.clone());

    let sched_db = state.db.clone();
    let sched_logs = state.live_logs.clone();
    tokio::spawn(async move {
        let mut last_run: std::collections::HashMap<String, std::time::Instant> = std::collections::HashMap::new();
        let mut last_cron_min: std::collections::HashMap<String, String> = std::collections::HashMap::new();
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
            let rows = sqlx::query_as::<_, Workflow>(
                "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at FROM workflows WHERE active = 1 AND (interval_secs > 0 OR cron_expr != '')",
            )
            .fetch_all(&sched_db)
            .await;
            if let Ok(wfs) = rows {
                let now = std::time::Instant::now();
                let utc_now = chrono::Utc::now();
                let min_key = utc_now.format("%Y-%m-%d %H:%M").to_string();
                for wf in wfs {
                    let interval_due = if wf.interval_secs > 0 {
                        match last_run.get(&wf.id) {
                            Some(prev) => prev.elapsed().as_secs() >= wf.interval_secs as u64,
                            None => {
                                last_run.insert(wf.id.clone(), now);
                                false
                            }
                        }
                    } else {
                        false
                    };
                    let cron_due = if !wf.cron_expr.trim().is_empty() && cron_matches_now(&wf.cron_expr, utc_now) {
                        last_cron_min.get(&wf.id).map(|m| m != &min_key).unwrap_or(true)
                    } else {
                        false
                    };
                    if interval_due || cron_due {
                        if interval_due {
                            last_run.insert(wf.id.clone(), now);
                        }
                        if cron_due {
                            last_cron_min.insert(wf.id.clone(), min_key.clone());
                        }
                        let db_c = sched_db.clone();
                        let logs_c = sched_logs.clone();
                        tokio::spawn(async move {
                            let _ = run_and_store(&db_c, &wf, json!({ "trigger": "schedule" }), Some(&logs_c)).await;
                        });
                    }
                }
            }
        }
    });

    let addr = SocketAddr::from(([0, 0, 0, 0], 3000));
    println!("NoctFlow jalan di http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
