use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CommitAuthor {
    pub name: String,
    pub login: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Commit {
    pub oid: String,
    pub message_headline: String,
    pub committed_date: String,
    pub author: CommitAuthor,
    pub parents: Vec<String>,
    pub additions: u32,
    pub deletions: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Branch {
    pub name: String,
    pub tip_oid: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PullRequest {
    pub number: u64,
    pub url: String,
    pub state: String,
    pub head_ref_name: String,
    pub merge_commit_oid: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CommitGraph {
    pub commits: Vec<Commit>,
    pub branches: Vec<Branch>,
    pub pull_requests: Vec<PullRequest>,
    pub default_branch: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LinearTicket {
    pub identifier: String,
    pub title: String,
    pub url: String,
    pub state: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub repo: String,
    pub github_token: String,
    pub linear_token: String,
    pub since_days: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredTokens {
    pub github_token: Option<String>,
    pub linear_token: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pull_request_serializes_camel_case() {
        let pr = PullRequest {
            number: 1240,
            url: "https://github.com/x/y/pull/1240".into(),
            state: "MERGED".into(),
            head_ref_name: "feature/we-598-x".into(),
            merge_commit_oid: Some("abc".into()),
        };
        let json = serde_json::to_string(&pr).unwrap();
        assert!(json.contains("\"headRefName\""));
        assert!(json.contains("\"mergeCommitOid\""));
    }
}
