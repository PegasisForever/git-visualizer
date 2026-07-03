use crate::models::{Branch, Commit, CommitAuthor, CommitGraph, PullRequest};
use serde::Deserialize;
use std::collections::HashMap;

pub const GRAPHQL_QUERY: &str = r#"
query($owner:String!, $name:String!, $since:GitTimestamp!) {
  repository(owner:$owner, name:$name) {
    refs(refPrefix:"refs/heads/", first:100) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        target {
          ... on Commit {
            history(since:$since, first:100) {
              nodes {
                oid
                messageHeadline
                committedDate
                additions
                deletions
                author { name user { login avatarUrl } }
                parents(first:10) { nodes { oid } }
              }
            }
          }
        }
      }
    }
    pullRequests(first:100, states:[OPEN,MERGED,CLOSED], orderBy:{field:UPDATED_AT, direction:DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes { number url state headRefName mergeCommit { oid } }
    }
    defaultBranchRef { name }
  }
}
"#;

// --- raw response shapes ---
#[derive(Deserialize)]
struct Resp { data: Option<RespData>, errors: Option<Vec<GqlError>> }
#[derive(Deserialize)]
struct GqlError { message: String }
#[derive(Deserialize)]
struct RespData { repository: Option<Repo> }
#[derive(Deserialize)]
struct Repo {
    refs: Refs,
    #[serde(rename = "pullRequests")] pull_requests: Prs,
    #[serde(rename = "defaultBranchRef")] default_branch_ref: Option<RawRef>,
}
#[derive(Deserialize)]
struct RawRef { name: String }
#[derive(Deserialize)]
struct Refs { nodes: Vec<RefNode> }
#[derive(Deserialize)]
struct RefNode { name: String, target: Option<Target> }
#[derive(Deserialize)]
struct Target { history: Option<History> }
#[derive(Deserialize)]
struct History { nodes: Vec<RawCommit> }
#[derive(Deserialize)]
struct RawCommit {
    oid: String,
    #[serde(rename = "messageHeadline")] message_headline: String,
    #[serde(rename = "committedDate")] committed_date: String,
    author: RawAuthor,
    parents: RawParents,
    additions: u32,
    deletions: u32,
}
#[derive(Deserialize)]
struct RawAuthor { name: Option<String>, user: Option<RawUser> }
#[derive(Deserialize)]
struct RawUser { login: Option<String>, #[serde(rename = "avatarUrl")] avatar_url: Option<String> }
#[derive(Deserialize)]
struct RawParents { nodes: Vec<RawOid> }
#[derive(Deserialize)]
struct RawOid { oid: String }
#[derive(Deserialize)]
struct Prs { nodes: Vec<RawPr> }
#[derive(Deserialize)]
struct RawPr {
    number: u64, url: String, state: String,
    #[serde(rename = "headRefName")] head_ref_name: String,
    #[serde(rename = "mergeCommit")] merge_commit: Option<RawOid>,
}

pub fn parse_graph_response(body: &str) -> Result<CommitGraph, String> {
    let resp: Resp = serde_json::from_str(body).map_err(|e| format!("parse error: {e}"))?;

    if let Some(errors) = &resp.errors {
        if !errors.is_empty() {
            let messages: Vec<&str> = errors.iter().map(|e| e.message.as_str()).collect();
            return Err(messages.join("; "));
        }
    }

    let repo = resp
        .data
        .and_then(|d| d.repository)
        .ok_or_else(|| "repository not found — check the owner/name and that your token can access it".to_string())?;

    let default_branch = repo.default_branch_ref.map(|r| r.name).unwrap_or_default();

    let mut commits: HashMap<String, Commit> = HashMap::new();
    let mut branches: Vec<Branch> = Vec::new();

    for r in repo.refs.nodes {
        let history = match r.target.and_then(|t| t.history) {
            Some(h) => h,
            None => continue, // e.g. a ref pointing at a tag/annotated object
        };
        if let Some(first) = history.nodes.first() {
            branches.push(Branch { name: r.name.clone(), tip_oid: first.oid.clone() });
        }
        for rc in history.nodes {
            commits.entry(rc.oid.clone()).or_insert_with(|| Commit {
                oid: rc.oid.clone(),
                message_headline: rc.message_headline.clone(),
                committed_date: rc.committed_date.clone(),
                author: CommitAuthor {
                    name: rc.author.name.clone().unwrap_or_else(|| "Unknown".into()),
                    login: rc.author.user.as_ref().and_then(|u| u.login.clone()),
                    avatar_url: rc.author.user.as_ref().and_then(|u| u.avatar_url.clone()),
                },
                parents: rc.parents.nodes.iter().map(|p| p.oid.clone()).collect(),
                additions: rc.additions,
                deletions: rc.deletions,
            });
        }
    }

    let pull_requests = repo.pull_requests.nodes.into_iter().map(|p| PullRequest {
        number: p.number,
        url: p.url,
        state: p.state,
        head_ref_name: p.head_ref_name,
        merge_commit_oid: p.merge_commit.map(|m| m.oid),
    }).collect();

    Ok(CommitGraph {
        commits: commits.into_values().collect(),
        branches,
        pull_requests,
        default_branch,
    })
}

pub async fn fetch_commit_graph(
    owner: &str, name: &str, since: &str, token: &str,
) -> Result<CommitGraph, String> {
    let client = reqwest::Client::new();
    let body = serde_json::json!({
        "query": GRAPHQL_QUERY,
        "variables": { "owner": owner, "name": name, "since": since }
    });
    let resp = client
        .post("https://api.github.com/graphql")
        .header("Authorization", format!("Bearer {token}"))
        .header("User-Agent", "git-visualizer")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("GitHub API returned {}", resp.status()));
    }
    let text = resp.text().await.map_err(|e| e.to_string())?;
    parse_graph_response(&text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dedupes_commits_and_collects_branches() {
        let body = include_str!("../tests/fixtures/github_response.json");
        let graph = parse_graph_response(body).unwrap();
        // c-develop appears under two branches but only once in commits
        assert_eq!(graph.commits.iter().filter(|c| c.oid == "c-develop").count(), 1);
        assert_eq!(graph.commits.len(), 2); // c-develop + c-609
        assert_eq!(graph.branches.len(), 2);
        assert_eq!(graph.pull_requests.len(), 1);
        assert_eq!(graph.pull_requests[0].number, 1240);
        assert_eq!(graph.default_branch, "develop");
        let c609 = graph.commits.iter().find(|c| c.oid == "c-609").unwrap();
        assert_eq!(c609.additions, 5);
        assert_eq!(c609.deletions, 1);
    }

    #[test]
    fn surfaces_graphql_errors() {
        let body = r#"{"data":{"repository":null},"errors":[{"message":"Could not resolve to a Repository with the name 'x/y'."}]}"#;
        let err = parse_graph_response(body).unwrap_err();
        assert!(err.contains("Could not resolve"), "unexpected error: {err}");
    }

    #[test]
    fn missing_repository_is_a_clear_error() {
        let body = r#"{"data":{"repository":null}}"#;
        let err = parse_graph_response(body).unwrap_err();
        assert!(err.to_lowercase().contains("repository"), "unexpected error: {err}");
    }
}
