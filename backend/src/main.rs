use aes_gcm::{aead::{Aead, KeyInit}, Aes256Gcm, Nonce};
use base64::{engine::general_purpose::STANDARD, Engine as _};
mod engine;

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{delete, get, post, put},
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{sqlite::SqlitePoolOptions, FromRow, SqlitePool};
use std::net::SocketAddr;
use axum::http::HeaderValue;
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;

#[derive(Clone)]
struct AppState {
    db: SqlitePool,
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
    created_at: String,
}

#[derive(Debug, Serialize, FromRow)]
struct Execution {
    id: String,
    workflow_id: String,
    status: String,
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
}

#[derive(Debug, Deserialize)]
struct CreateCredential {
    name: String,
    service: String,
    secret: String,
}

fn hash_password(password: &str, salt: &str) -> String {
    let mut current = format!("{}:{}", salt, password);
    for _ in 0..4096 {
        let mut h = Sha256::new();
        h.update(current.as_bytes());
        current = hex::encode(h.finalize());
    }
    format!("{}${}", salt, current)
}

fn verify_password(password: &str, stored: &str) -> bool {
    let Some((salt, _)) = stored.split_once('$') else {
        return false;
    };
    hash_password(password, salt) == stored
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
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel workflows");
    let _ = sqlx::query("ALTER TABLE workflows ADD COLUMN interval_secs INTEGER NOT NULL DEFAULT 0").execute(&pool).await;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS executions (
            id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL,
            user_id TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL,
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
        return Ok(Json(json!({ "message": "Token reset dibuat", "reset_token": token })));
    }

    Ok(Json(json!({ "message": "Jika email terdaftar, token reset telah dikirim" })))
}

async fn reset_password(
    State(state): State<AppState>,
    Json(payload): Json<ResetReq>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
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
        "SELECT id, workflow_id, status, logs_json, duration_ms, created_at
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
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, created_at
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
        created_at: Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO workflows (id, user_id, name, nodes_json, edges_json, active, interval_secs, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&wf.id)
    .bind(&wf.user_id)
    .bind(&wf.name)
    .bind(&wf.nodes_json)
    .bind(&wf.edges_json)
    .bind(wf.active)
    .bind(wf.interval_secs)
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
        "UPDATE workflows SET name = ?, nodes_json = ?, edges_json = ?, active = ?, interval_secs = ?
         WHERE id = ? AND user_id = ?",
    )
    .bind(payload.name.trim())
    .bind(&payload.nodes_json)
    .bind(&payload.edges_json)
    .bind(payload.active.unwrap_or(1))
    .bind(payload.interval_secs.unwrap_or(0).max(0))
    .bind(&id)
    .bind(&user.id)
    .execute(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?;

    if res.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow tidak ditemukan" }))));
    }

    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, created_at FROM workflows WHERE id = ?",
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

async fn run_and_store(db: &SqlitePool, wf: &Workflow, input: Value) -> Result<Execution, StatusCode> {
    let start = std::time::Instant::now();
    let (status, logs) = engine::run_workflow(&wf.nodes_json, &wf.edges_json, input).await;
    let duration_ms = start.elapsed().as_millis() as i64;
    let logs_json = serde_json::to_string(&logs).unwrap_or_else(|_| "[]".to_string());

    let exec = Execution {
        id: Uuid::new_v4().to_string(),
        workflow_id: wf.id.clone(),
        status,
        logs_json,
        duration_ms,
        created_at: Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO executions (id, workflow_id, user_id, status, logs_json, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&exec.id)
    .bind(&exec.workflow_id)
    .bind(&wf.user_id)
    .bind(&exec.status)
    .bind(&exec.logs_json)
    .bind(exec.duration_ms)
    .bind(&exec.created_at)
    .execute(db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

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
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, created_at
         FROM workflows WHERE id = ? AND user_id = ?",
    )
    .bind(&id)
    .bind(&user.id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Database error" }))))?
    .ok_or_else(|| (StatusCode::NOT_FOUND, Json(json!({ "error": "Workflow tidak ditemukan" }))))?;

    let input = body.map(|b| b.0).unwrap_or(Value::Null);
    let exec = run_and_store(&state.db, &wf, input)
        .await
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Eksekusi gagal" }))))?;
    Ok(Json(exec))
}

async fn webhook_trigger(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> Result<Json<Execution>, StatusCode> {
    let wf = sqlx::query_as::<_, Workflow>(
        "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, created_at
         FROM workflows WHERE id = ?",
    )
    .bind(&id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .ok_or(StatusCode::NOT_FOUND)?;

    let input = body.map(|b| b.0).unwrap_or(Value::Null);
    let exec = run_and_store(&state.db, &wf, input).await?;
    Ok(Json(exec))
}

async fn list_executions(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Vec<Execution>>, (StatusCode, Json<Value>)> {
    let user = require_user(&state, &headers).await?;
    let rows = sqlx::query_as::<_, Execution>(
        "SELECT id, workflow_id, status, logs_json, duration_ms, created_at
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
        "SELECT id, workflow_id, status, logs_json, duration_ms, created_at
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
    let raw_key = std::env::var("CREDENTIALS_KEY")
        .unwrap_or_else(|_| "noctflow-dev-key-ganti-di-prod".to_string());
    let key = Sha256::digest(raw_key.as_bytes());
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Key enkripsi tidak valid" }))))?;
    let nonce_id = Uuid::new_v4();
    let nonce = Nonce::from_slice(&nonce_id.as_bytes()[..12]);
    let ct = cipher
        .encrypt(&nonce, plain.as_bytes())
        .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Gagal enkripsi secret" }))))?;
    Ok(format!("{}:{}", STANDARD.encode(nonce), STANDARD.encode(ct)))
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

#[tokio::main]
async fn main() {
    let db = init_db().await;
    let state = AppState { db };

    let app = Router::new()
        .route("/api/auth/register", post(register))
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
        .route("/api/auth/forgot", post(forgot_password))
        .route("/api/auth/reset", post(reset_password))
        .route("/api/dashboard", get(dashboard))
        .route("/api/workflows", get(list_workflows).post(create_workflow))
        .route("/api/workflows/:id", put(update_workflow).delete(delete_workflow))
        .route("/api/workflows/:id/run", post(execute_workflow))
        .route("/api/workflows/:id/executions", get(list_executions))
        .route("/api/executions", get(list_all_executions))
        .route("/api/credentials", get(list_credentials).post(create_credential))
        .route("/api/credentials/:id", delete(delete_credential))
        .route("/webhook/:id", post(webhook_trigger))
        .layer(
            CorsLayer::new()
                .allow_origin(
                    std::env::var("ALLOWED_ORIGIN")
                        .unwrap_or_else(|_| "http://localhost:5173".to_string())
                        .parse::<HeaderValue>()
                        .expect("ALLOWED_ORIGIN tidak valid"),
                )
                .allow_methods(Any)
                .allow_headers([axum::http::header::AUTHORIZATION, axum::http::header::CONTENT_TYPE]),
        )
        .with_state(state.clone());

    let sched_db = state.db.clone();
    tokio::spawn(async move {
        let mut last_run: std::collections::HashMap<String, std::time::Instant> = std::collections::HashMap::new();
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
            let rows = sqlx::query_as::<_, Workflow>(
                "SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, created_at FROM workflows WHERE active = 1 AND interval_secs > 0",
            )
            .fetch_all(&sched_db)
            .await;
            if let Ok(wfs) = rows {
                let now = std::time::Instant::now();
                for wf in wfs {
                    let due = match last_run.get(&wf.id) {
                        Some(prev) => prev.elapsed().as_secs() >= wf.interval_secs as u64,
                        None => {
                            last_run.insert(wf.id.clone(), now);
                            false
                        }
                    };
                    if due {
                        last_run.insert(wf.id.clone(), now);
                        let db_c = sched_db.clone();
                        tokio::spawn(async move {
                            let _ = run_and_store(&db_c, &wf, json!({ "trigger": "schedule" })).await;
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
