use crate::models::Settings;
use std::path::Path;

pub fn read_settings_file(path: &Path) -> Option<Settings> {
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn write_settings_file(path: &Path, settings: &Settings) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let text = serde_json::to_string_pretty(settings)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    std::fs::write(path, text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_through_a_file() {
        let dir = std::env::temp_dir().join(format!("gv-settings-{}", std::process::id()));
        let path = dir.join("settings.json");
        let s = Settings {
            repo: "wealthstack/stack".into(),
            github_token: "gho_x".into(),
            linear_token: "lin_api_x".into(),
            since_days: 30,
        };
        write_settings_file(&path, &s).unwrap();
        let loaded = read_settings_file(&path).unwrap();
        assert_eq!(loaded.repo, "wealthstack/stack");
        assert_eq!(loaded.github_token, "gho_x");
        assert_eq!(loaded.linear_token, "lin_api_x");
        assert_eq!(loaded.since_days, 30);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn missing_file_returns_none() {
        assert!(read_settings_file(Path::new("/nonexistent/gv/settings.json")).is_none());
    }

    #[test]
    fn unparseable_file_returns_none() {
        let dir = std::env::temp_dir().join(format!("gv-settings-bad-{}", std::process::id()));
        let path = dir.join("settings.json");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(&path, "not valid json {{{").unwrap();
        assert!(read_settings_file(&path).is_none());
        std::fs::remove_dir_all(&dir).ok();
    }
}
