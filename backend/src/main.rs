use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{delete, get},
    Json, Router,
};
use serde::{Deserialize, Serialize};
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

#[tokio::main]
async fn main() {
    let db = init_db().await;
    let state = AppState { db };

    let app = Router::new()
        .route("/api/workflows", get(list_workflows).post(create_workflow))
        .route("/api/workflows/:id", delete(delete_workflow))
        .layer(CorsLayer::permissive())
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], 3000));
    println!("NoctFlow jalan di http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
