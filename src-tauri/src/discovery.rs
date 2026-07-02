use std::process::Command;

pub fn parse_linear_token(claude_json: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(claude_json).ok()?;
    let auth = v
        .get("mcpServers")?
        .get("linear-we")?
        .get("headers")?
        .get("Authorization")?
        .as_str()?;
    let token = auth.strip_prefix("Bearer ").unwrap_or(auth).trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

pub fn discover_github_token() -> Option<String> {
    let out = Command::new("gh").args(["auth", "token"]).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let token = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if token.is_empty() {
        None
    } else {
        Some(token)
    }
}

pub fn discover_linear_token() -> Option<String> {
    let home = std::env::var("HOME").ok()?;
    let path = std::path::Path::new(&home).join(".claude.json");
    let text = std::fs::read_to_string(path).ok()?;
    parse_linear_token(&text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_and_strips_bearer() {
        let json = r#"{
            "mcpServers": {
                "linear-we": {
                    "type": "http",
                    "headers": { "Authorization": "Bearer lin_api_abc123" }
                }
            }
        }"#;
        assert_eq!(parse_linear_token(json).as_deref(), Some("lin_api_abc123"));
    }

    #[test]
    fn missing_server_returns_none() {
        let json = r#"{ "mcpServers": {} }"#;
        assert_eq!(parse_linear_token(json), None);
    }
}
