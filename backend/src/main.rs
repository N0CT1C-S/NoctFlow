mod engine;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{sqlite::SqlitePoolOptions, FromRow, SqlitePool};
use std::net::SocketAddr;
use tower_http::cors::CorsLayer;
use uuid::Uuid;

#[derive(Clone)]
struct AppState {
    db: SqlitePool,
}

#[derive(Debug, Serialize, FromRow)]
struct Workflow {
    id: String,
    name: String,
    nodes_json: String,
    edges_json: String,
    created_at: String,
}

#[derive(Debug, Serialize, FromRow)]
struct Execution {
    id: String,
    workflow_id: String,
    status: String,
    logs_json: String,
    created_at: String,
}

#[derive(Debug, Deserialize)]
struct CreateWorkflow {
    name: String,
    nodes_json: String,
    edges_json: String,
}

async fn init_db() -> SqlitePool {
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect("sqlite:noctflow.db?mode=rwc")
        .await
        .expect("gagal konek sqlite");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS workflows (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            nodes_json TEXT NOT NULL,
            edges_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel workflows");

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS executions (
            id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL,
            status TEXT NOT NULL,
            logs_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )",
    )
    .execute(&pool)
    .await
    .expect("gagal buat tabel executions");

    pool
}

async fn list_workflows(State(state): State<AppState>) -> Result<Json<Vec<Workflow>>, StatusCode> {
    let rows = sqlx::query_as::<_, Workflow>("SELECT * FROM workflows ORDER BY created_at DESC")
        .fetch_all(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows))
}

async fn create_workflow(
    State(state): State<AppState>,
    Json(payload): Json<CreateWorkflow>,
) -> Result<(StatusCode, Json<Workflow>), StatusCode> {
    let wf = Workflow {
        id: Uuid::new_v4().to_string(),
        name: payload.name,
        nodes_json: payload.nodes_json,
        edges_json: payload.edges_json,
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO workflows (id, name, nodes_json, edges_json, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&wf.id)
    .bind(&wf.name)
    .bind(&wf.nodes_json)
    .bind(&wf.edges_json)
    .bind(&wf.created_at)
    .execute(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok((StatusCode::CREATED, Json(wf)))
}


async fn update_workflow(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<CreateWorkflow>,
) -> Result<Json<Workflow>, StatusCode> {
    sqlx::query("UPDATE workflows SET name = ?, nodes_json = ?, edges_json = ? WHERE id = ?")
        .bind(&payload.name)
        .bind(&payload.nodes_json)
        .bind(&payload.edges_json)
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let wf: Workflow = sqlx::query_as("SELECT id, name, nodes_json, edges_json, created_at FROM workflows WHERE id = ?")
        .bind(&id)
        .fetch_optional(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    Ok(Json(wf))
}

async fn delete_workflow(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM workflows WHERE id = ?")
        .bind(id)
        .execute(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn execute_workflow(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> Result<Json<Execution>, StatusCode> {
    let wf = sqlx::query_as::<_, Workflow>("SELECT * FROM workflows WHERE id = ?")
        .bind(&id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    let input = body.map(|b| b.0).unwrap_or(Value::Null);
    let (status, logs) = engine::run_workflow(&wf.nodes_json, &wf.edges_json, input).await;
    let logs_json = serde_json::to_string(&logs).unwrap_or_else(|_| "[]".to_string());

    let exec = Execution {
        id: Uuid::new_v4().to_string(),
        workflow_id: id,
        status,
        logs_json,
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO executions (id, workflow_id, status, logs_json, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&exec.id)
    .bind(&exec.workflow_id)
    .bind(&exec.status)
    .bind(&exec.logs_json)
    .bind(&exec.created_at)
    .execute(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(exec))
}

async fn list_executions(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<Vec<Execution>>, StatusCode> {
    let rows = sqlx::query_as::<_, Execution>(
        "SELECT * FROM executions WHERE workflow_id = ? ORDER BY created_at DESC LIMIT 20",
    )
    .bind(id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows))
}

#[tokio::main]
async fn main() {
    let db = init_db().await;
    let state = AppState { db };

    let app = Router::new()
        .route("/api/workflows", get(list_workflows).post(create_workflow))
        .route("/api/workflows/:id", axum::routing::put(update_workflow).delete(delete_workflow))
        .route("/api/workflows/:id/run", post(execute_workflow))
        .route("/api/workflows/:id/executions", get(list_executions))
        .route("/webhook/:id", post(execute_workflow))
        .layer(CorsLayer::permissive())
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], 3000));
    println!("NoctFlow jalan di http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
