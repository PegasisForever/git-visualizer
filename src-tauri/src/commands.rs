use crate::models::{CommitGraph, DiscoveredTokens, LinearTicket, Settings};
use crate::{discovery, github, linear, settings};
use tauri::Manager;

fn settings_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("settings.json"))
}

#[tauri::command]
pub fn discover_tokens() -> DiscoveredTokens {
    DiscoveredTokens {
        github_token: discovery::discover_github_token(),
        linear_token: discovery::discover_linear_token(),
    }
}

#[tauri::command]
pub fn load_settings(app: tauri::AppHandle) -> Option<Settings> {
    let path = settings_path(&app).ok()?;
    settings::read_settings_file(&path)
}

#[tauri::command]
pub fn save_settings(app: tauri::AppHandle, settings: Settings) -> Result<(), String> {
    let path = settings_path(&app)?;
    settings::write_settings_file(&path, &settings).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn fetch_commit_graph(
    repo: String,
    since: String,
    github_token: String,
) -> Result<CommitGraph, String> {
    let (owner, name) = repo
        .split_once('/')
        .ok_or_else(|| format!("repo must be 'owner/name', got '{repo}'"))?;
    github::fetch_commit_graph(owner, name, &since, &github_token).await
}

#[tauri::command]
pub async fn fetch_linear_tickets(
    identifiers: Vec<String>,
    linear_token: String,
) -> Result<Vec<LinearTicket>, String> {
    linear::fetch_tickets(&identifiers, &linear_token).await
}
