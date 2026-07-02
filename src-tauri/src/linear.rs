use crate::models::LinearTicket;
use serde::Deserialize;
use std::collections::BTreeMap;

pub const GRAPHQL_QUERY: &str = r#"
query($filter: IssueFilter) {
  issues(filter: $filter, first: 250) {
    nodes { identifier title url state { name } }
  }
}
"#;

pub fn split_identifier(identifier: &str) -> Option<(String, u64)> {
    let (key, num) = identifier.rsplit_once('-')?;
    let number = num.parse::<u64>().ok()?;
    if key.is_empty() { None } else { Some((key.to_uppercase(), number)) }
}

pub fn build_variables(identifiers: &[String]) -> serde_json::Value {
    let mut by_team: BTreeMap<String, Vec<u64>> = BTreeMap::new();
    for id in identifiers {
        if let Some((key, number)) = split_identifier(id) {
            by_team.entry(key).or_default().push(number);
        }
    }
    let ors: Vec<serde_json::Value> = by_team.into_iter().map(|(key, numbers)| {
        serde_json::json!({ "and": [
            { "team": { "key": { "eq": key } } },
            { "number": { "in": numbers } }
        ]})
    }).collect();
    serde_json::json!({ "filter": { "or": ors } })
}

#[derive(Deserialize)]
struct Resp { data: RespData }
#[derive(Deserialize)]
struct RespData { issues: Issues }
#[derive(Deserialize)]
struct Issues { nodes: Vec<RawIssue> }
#[derive(Deserialize)]
struct RawIssue { identifier: String, title: String, url: String, state: RawState }
#[derive(Deserialize)]
struct RawState { name: String }

pub fn parse_tickets_response(body: &str) -> Result<Vec<LinearTicket>, String> {
    let resp: Resp = serde_json::from_str(body).map_err(|e| format!("parse error: {e}"))?;
    Ok(resp.data.issues.nodes.into_iter().map(|i| LinearTicket {
        identifier: i.identifier,
        title: i.title,
        url: i.url,
        state: i.state.name,
    }).collect())
}

pub async fn fetch_tickets(identifiers: &[String], token: &str) -> Result<Vec<LinearTicket>, String> {
    if identifiers.is_empty() {
        return Ok(vec![]);
    }
    let client = reqwest::Client::new();
    let body = serde_json::json!({ "query": GRAPHQL_QUERY, "variables": build_variables(identifiers) });
    let resp = client
        .post("https://api.linear.app/graphql")
        .header("Authorization", token)
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Linear API returned {}", resp.status()));
    }
    let text = resp.text().await.map_err(|e| e.to_string())?;
    parse_tickets_response(&text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_identifiers() {
        assert_eq!(split_identifier("WE-598"), Some(("WE".into(), 598)));
        assert_eq!(split_identifier("we-12"), Some(("WE".into(), 12)));
        assert_eq!(split_identifier("bad"), None);
    }

    #[test]
    fn builds_grouped_filter() {
        let vars = build_variables(&["WE-1".into(), "WE-2".into(), "AB-9".into()]);
        let ors = vars["filter"]["or"].as_array().unwrap();
        assert_eq!(ors.len(), 2); // WE group + AB group
    }

    #[test]
    fn parses_tickets() {
        let body = r#"{"data":{"issues":{"nodes":[
            {"identifier":"WE-598","title":"Rename risk profiles","url":"https://linear.app/x","state":{"name":"In Progress"}}
        ]}}}"#;
        let tickets = parse_tickets_response(body).unwrap();
        assert_eq!(tickets.len(), 1);
        assert_eq!(tickets[0].identifier, "WE-598");
        assert_eq!(tickets[0].state, "In Progress");
    }
}
