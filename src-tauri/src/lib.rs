pub mod commands;
pub mod discovery;
pub mod github;
pub mod linear;
pub mod models;
pub mod settings;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::discover_tokens,
            commands::load_settings,
            commands::save_settings,
            commands::fetch_commit_graph,
            commands::fetch_linear_tickets,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn smoke() {
        assert_eq!(2 + 2, 4);
    }
}
