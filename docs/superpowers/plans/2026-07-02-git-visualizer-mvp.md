# Git Visualizer MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Tauri desktop app that renders a GitHub repo's last-30-days commit activity as a three-column git graph (Linear ticket + PR / railroad graph / commit details).

**Architecture:** All external HTTP runs in the Rust backend (`reqwest`) to avoid webview CORS and keep tokens out of the frontend. React does rendering and the pure graph-layout math. Data comes solely from the GitHub GraphQL API (commits/branches/PRs) and the Linear GraphQL API (ticket labels).

**Tech Stack:** Tauri 2, Rust (edition 2021, `reqwest` w/ rustls), React 19, TypeScript (strict), Vite 7, Vitest + React Testing Library.

## Global Constraints

- Rust edition **2021**; crate lib name `git_visualizer_lib`.
- TypeScript **strict** mode is on, including `noUnusedLocals` and `noUnusedParameters` — every declared variable/param must be used.
- React **19**, `react-jsx` runtime (no `import React` needed for JSX, but keep existing imports where present).
- All network calls and secret handling live in **Rust**; the webview never calls GitHub/Linear directly.
- `reqwest` uses **rustls** (`default-features = false, features = ["json", "rustls-tls"]`) to avoid a system OpenSSL dependency.
- Row height is a shared constant **`ROW_HEIGHT = 52`** (px).
- Branch→ticket pattern default is the case-insensitive regex **`/([a-z]+)-(\d+)/i`** applied to the branch name, producing an uppercased key like `WE-598`. It is passed in as config, never hardcoded to `WE`.
- Default window is **30 days**.
- Settings persist as **plaintext `settings.json`** in the Tauri app-config dir.
- Serde structs returned to the frontend use `#[serde(rename_all = "camelCase")]` so TS sees `camelCase`.
- Work happens on branch **`feature/git-visualizer-mvp`**. Commit after every task.

---

## File Structure

**Rust (`src-tauri/src/`)**
- `models.rs` — shared serde types returned to the frontend
- `settings.rs` — `Settings` + file read/write
- `discovery.rs` — `gh auth token` + parse Linear token from `~/.claude.json`
- `github.rs` — GitHub GraphQL query + response parsing (dedup, PR match)
- `linear.rs` — Linear GraphQL filter builder + response parsing
- `commands.rs` — Tauri command wrappers
- `lib.rs` — module wiring + `invoke_handler`

**TypeScript (`src/`)**
- `constants.ts` — `ROW_HEIGHT`, lane palette
- `api.ts` — TS types mirroring Rust + typed `invoke` wrappers
- `graph/ticket.ts` — `parseTicketKey`
- `graph/types.ts` — `CommitNode`, `GraphEdge`, `Layout`
- `graph/order.ts` — `orderCommits` (topological)
- `graph/lanes.ts` — `assignLanes`
- `graph/edges.ts` — `computeEdges`
- `graph/layout.ts` — `computeLayout` (composes order→lanes→edges)
- `graph/model.ts` — `buildTipIndex` (tip oid → ticket + PR)
- `components/TagCell.tsx`, `CommitCell.tsx`, `GraphColumn.tsx`, `CommitList.tsx`, `Toolbar.tsx`, `Settings.tsx`
- `App.tsx` — state, data loading, filters, loading/error/empty states

---

## Task 1: Dev tooling (Rust deps + frontend test runner)

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Create: `vitest.config.ts`
- Create: `src/test/setup.ts`
- Modify: `package.json` (devDependencies + scripts)
- Create: `src/smoke.test.ts`
- Test: `src-tauri/src/lib.rs` (add a smoke unit test)

**Interfaces:**
- Produces: a working `cargo test` and `yarn test` so later tasks can TDD.

- [ ] **Step 1: Add Rust dependencies**

In `src-tauri/Cargo.toml`, under `[dependencies]`, add:

```toml
reqwest = { version = "0.12", default-features = false, features = ["json", "rustls-tls"] }
```

(`serde` and `serde_json` are already present.)

- [ ] **Step 2: Add a Rust smoke test**

Append to `src-tauri/src/lib.rs`:

```rust
#[cfg(test)]
mod tests {
    #[test]
    fn smoke() {
        assert_eq!(2 + 2, 4);
    }
}
```

- [ ] **Step 3: Run the Rust test to confirm the toolchain**

Run: `cd src-tauri && cargo test smoke`
Expected: PASS (`test tests::smoke ... ok`). First run compiles `reqwest`; allow a few minutes.

- [ ] **Step 4: Add frontend test dependencies and scripts**

In `package.json`, add to `devDependencies`:

```json
"vitest": "^3.0.0",
"jsdom": "^25.0.0",
"@testing-library/react": "^16.1.0",
"@testing-library/jest-dom": "^6.6.0",
"@testing-library/user-event": "^14.5.0"
```

Add to `scripts`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

Then run: `yarn install`

- [ ] **Step 5: Configure Vitest**

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
```

Create `src/test/setup.ts`:

```ts
import "@testing-library/jest-dom";
```

- [ ] **Step 6: Add a frontend smoke test**

Create `src/smoke.test.ts`:

```ts
import { describe, it, expect } from "vitest";

describe("toolchain", () => {
  it("runs", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 7: Run the frontend test**

Run: `yarn test`
Expected: PASS (1 test file, 1 passing test).

- [ ] **Step 8: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/lib.rs vitest.config.ts src/test/setup.ts src/smoke.test.ts package.json yarn.lock
git commit -m "chore: add reqwest and Vitest test tooling"
```

---

## Task 2: Rust shared models

**Files:**
- Create: `src-tauri/src/models.rs`
- Modify: `src-tauri/src/lib.rs` (add `mod models;`)

**Interfaces:**
- Produces (all `#[serde(rename_all = "camelCase")]`, `Serialize + Deserialize + Clone + Debug`):
  - `CommitAuthor { name: String, login: Option<String>, avatar_url: Option<String> }`
  - `Commit { oid: String, message_headline: String, committed_date: String, author: CommitAuthor, parents: Vec<String> }`
  - `Branch { name: String, tip_oid: String }`
  - `PullRequest { number: u64, url: String, state: String, head_ref_name: String, merge_commit_oid: Option<String> }`
  - `CommitGraph { commits: Vec<Commit>, branches: Vec<Branch>, pull_requests: Vec<PullRequest> }`
  - `LinearTicket { identifier: String, title: String, url: String, state: String }`
  - `Settings { repo: String, github_token: String, linear_token: String, since_days: u32 }`
  - `DiscoveredTokens { github_token: Option<String>, linear_token: Option<String> }`

- [ ] **Step 1: Write the failing test**

Create `src-tauri/src/models.rs`:

```rust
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
```

- [ ] **Step 2: Wire the module**

Add to the top of `src-tauri/src/lib.rs` (above the `greet` fn):

```rust
pub mod models;
```

- [ ] **Step 3: Run the test to verify it passes**

Run: `cd src-tauri && cargo test models::`
Expected: PASS (`pull_request_serializes_camel_case ... ok`).

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/models.rs src-tauri/src/lib.rs
git commit -m "feat: add shared Rust models for graph data"
```

---

## Task 3: Settings persistence

**Files:**
- Create: `src-tauri/src/settings.rs`
- Modify: `src-tauri/src/lib.rs` (add `mod settings;`)

**Interfaces:**
- Consumes: `models::Settings`.
- Produces:
  - `fn read_settings_file(path: &std::path::Path) -> Option<Settings>` — `None` if missing/unparseable.
  - `fn write_settings_file(path: &std::path::Path, settings: &Settings) -> std::io::Result<()>` — creates parent dirs.

- [ ] **Step 1: Write the failing test**

Create `src-tauri/src/settings.rs`:

```rust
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
        assert_eq!(loaded.since_days, 30);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn missing_file_returns_none() {
        assert!(read_settings_file(Path::new("/nonexistent/gv/settings.json")).is_none());
    }
}
```

- [ ] **Step 2: Wire the module**

Add to `src-tauri/src/lib.rs`:

```rust
pub mod settings;
```

- [ ] **Step 3: Run the tests**

Run: `cd src-tauri && cargo test settings::`
Expected: PASS (both tests).

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/settings.rs src-tauri/src/lib.rs
git commit -m "feat: settings file read/write"
```

---

## Task 4: Token discovery

**Files:**
- Create: `src-tauri/src/discovery.rs`
- Modify: `src-tauri/src/lib.rs` (add `mod discovery;`)

**Interfaces:**
- Produces:
  - `fn parse_linear_token(claude_json: &str) -> Option<String>` — reads `mcpServers["linear-we"].headers.Authorization`, strips a leading `"Bearer "`.
  - `fn discover_github_token() -> Option<String>` — runs `gh auth token`, trims whitespace, `None` on failure/empty.
  - `fn discover_linear_token() -> Option<String>` — reads `$HOME/.claude.json` and calls `parse_linear_token`.

- [ ] **Step 1: Write the failing test**

Create `src-tauri/src/discovery.rs`:

```rust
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
```

- [ ] **Step 2: Wire the module**

Add to `src-tauri/src/lib.rs`:

```rust
pub mod discovery;
```

- [ ] **Step 3: Run the tests**

Run: `cd src-tauri && cargo test discovery::`
Expected: PASS (both tests).

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/discovery.rs src-tauri/src/lib.rs
git commit -m "feat: discover GitHub + Linear tokens"
```

---

## Task 5: GitHub GraphQL client

**Files:**
- Create: `src-tauri/src/github.rs`
- Create: `src-tauri/tests/fixtures/github_response.json`
- Modify: `src-tauri/src/lib.rs` (add `mod github;`)

**Interfaces:**
- Consumes: `models::{Commit, Branch, PullRequest, CommitGraph, CommitAuthor}`.
- Produces:
  - `const GRAPHQL_QUERY: &str`
  - `fn parse_graph_response(body: &str) -> Result<CommitGraph, String>` — parses a GitHub GraphQL response, **dedupes commits by oid**, collects each ref's tip as a `Branch`, and returns PRs.
  - `async fn fetch_commit_graph(owner: &str, name: &str, since: &str, token: &str) -> Result<CommitGraph, String>` — posts the query, returns `parse_graph_response`.

- [ ] **Step 1: Create the fixture**

Create `src-tauri/tests/fixtures/github_response.json` (note `c-develop` appears under **two** branches — the dedup case; `we-609` has a commit but **no PR** — the tagged-without-PR case):

```json
{
  "data": {
    "repository": {
      "refs": {
        "pageInfo": { "hasNextPage": false, "endCursor": null },
        "nodes": [
          {
            "name": "develop",
            "target": {
              "history": {
                "nodes": [
                  { "oid": "c-develop", "messageHeadline": "Merge PR #1240", "committedDate": "2026-06-30T16:42:00Z",
                    "author": { "name": "Priya", "user": { "login": "priya", "avatarUrl": "https://x/p.png" } },
                    "parents": { "nodes": [ { "oid": "c-base" } ] } }
                ]
              }
            }
          },
          {
            "name": "feature/we-609-skills",
            "target": {
              "history": {
                "nodes": [
                  { "oid": "c-609", "messageHeadline": "Add skills", "committedDate": "2026-06-27T10:19:00Z",
                    "author": { "name": "Pegasis", "user": { "login": "PegasisForever", "avatarUrl": "https://x/pg.png" } },
                    "parents": { "nodes": [ { "oid": "c-develop" } ] } },
                  { "oid": "c-develop", "messageHeadline": "Merge PR #1240", "committedDate": "2026-06-30T16:42:00Z",
                    "author": { "name": "Priya", "user": { "login": "priya", "avatarUrl": "https://x/p.png" } },
                    "parents": { "nodes": [ { "oid": "c-base" } ] } }
                ]
              }
            }
          }
        ]
      },
      "pullRequests": {
        "pageInfo": { "hasNextPage": false, "endCursor": null },
        "nodes": [
          { "number": 1240, "url": "https://github.com/w/s/pull/1240", "state": "MERGED",
            "headRefName": "feature/we-598-risk", "mergeCommit": { "oid": "c-develop" } }
        ]
      }
    }
  }
}
```

- [ ] **Step 2: Write the failing test**

Create `src-tauri/src/github.rs`:

```rust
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
  }
}
"#;

// --- raw response shapes ---
#[derive(Deserialize)]
struct Resp { data: RespData }
#[derive(Deserialize)]
struct RespData { repository: Repo }
#[derive(Deserialize)]
struct Repo { refs: Refs, #[serde(rename = "pullRequests")] pull_requests: Prs }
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
    let repo = resp.data.repository;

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
    }
}
```

- [ ] **Step 3: Wire the module**

Add to `src-tauri/src/lib.rs`:

```rust
pub mod github;
```

- [ ] **Step 4: Run the test to verify it fails, then passes**

Run: `cd src-tauri && cargo test github::`
Expected: PASS (`dedupes_commits_and_collects_branches ... ok`).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/github.rs src-tauri/tests/fixtures/github_response.json src-tauri/src/lib.rs
git commit -m "feat: GitHub GraphQL client with dedup + PR parsing"
```

---

## Task 6: Linear GraphQL client

**Files:**
- Create: `src-tauri/src/linear.rs`
- Modify: `src-tauri/src/lib.rs` (add `mod linear;`)

**Interfaces:**
- Consumes: `models::LinearTicket`.
- Produces:
  - `fn split_identifier(identifier: &str) -> Option<(String, u64)>` — `"WE-598"` → `("WE", 598)`.
  - `fn build_variables(identifiers: &[String]) -> serde_json::Value` — groups by team key into a Linear `IssueFilter` (`{ "filter": { "or": [ { "and": [ {team:{key:{eq}}}, {number:{in:[...]}} ] } ] } }`).
  - `fn parse_tickets_response(body: &str) -> Result<Vec<LinearTicket>, String>`.
  - `async fn fetch_tickets(identifiers: &[String], token: &str) -> Result<Vec<LinearTicket>, String>`.

- [ ] **Step 1: Write the failing test**

Create `src-tauri/src/linear.rs`:

```rust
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
```

- [ ] **Step 2: Wire the module**

Add to `src-tauri/src/lib.rs`:

```rust
pub mod linear;
```

- [ ] **Step 3: Run the tests**

Run: `cd src-tauri && cargo test linear::`
Expected: PASS (all three tests).

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/linear.rs src-tauri/src/lib.rs
git commit -m "feat: Linear GraphQL client for ticket labels"
```

---

## Task 7: Tauri commands + wiring

**Files:**
- Create: `src-tauri/src/commands.rs`
- Modify: `src-tauri/src/lib.rs` (register handlers, add `mod commands;`)

**Interfaces:**
- Consumes: `models`, `settings`, `discovery`, `github`, `linear`.
- Produces Tauri commands (frontend-callable):
  - `discover_tokens() -> DiscoveredTokens`
  - `load_settings(app) -> Option<Settings>`
  - `save_settings(app, settings: Settings) -> Result<(), String>`
  - `fetch_commit_graph(repo: String, since: String, github_token: String) -> Result<CommitGraph, String>`
  - `fetch_linear_tickets(identifiers: Vec<String>, linear_token: String) -> Result<Vec<LinearTicket>, String>`

- [ ] **Step 1: Write the commands**

Create `src-tauri/src/commands.rs`:

```rust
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
```

- [ ] **Step 2: Register the handlers**

Replace the body of `src-tauri/src/lib.rs`'s `run()` and remove the `greet` command. The module declarations added in earlier tasks stay at the top. The file should read:

```rust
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
```

- [ ] **Step 3: Build to verify it compiles**

Run: `cd src-tauri && cargo build`
Expected: compiles with no errors (warnings about unused code are acceptable).

- [ ] **Step 4: Run the full Rust test suite**

Run: `cd src-tauri && cargo test`
Expected: all tests from Tasks 2–6 PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/commands.rs src-tauri/src/lib.rs
git commit -m "feat: expose Tauri commands for tokens, settings, and data fetch"
```

---

## Task 8: Constants + branch→ticket parsing

**Files:**
- Create: `src/constants.ts`
- Create: `src/graph/ticket.ts`
- Test: `src/graph/ticket.test.ts`

**Interfaces:**
- Produces:
  - `constants.ts`: `export const ROW_HEIGHT = 52;` and `export const LANE_PALETTE: string[]`.
  - `ticket.ts`: `export function parseTicketKey(branchName: string, pattern?: RegExp): string | null` — returns an uppercased `WE-598`-style key, or `null` when the branch has no match.

- [ ] **Step 1: Write the failing test**

Create `src/graph/ticket.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { parseTicketKey } from "./ticket";

describe("parseTicketKey", () => {
  it("extracts from a slash-style branch", () => {
    expect(parseTicketKey("feature/we-585/sftp-server")).toBe("WE-585");
  });
  it("extracts from a dash-style branch", () => {
    expect(parseTicketKey("feature/we-609-repo-skills-setup")).toBe("WE-609");
  });
  it("uppercases the team key", () => {
    expect(parseTicketKey("feature/We-12-x")).toBe("WE-12");
  });
  it("returns null for non-ticket branches", () => {
    expect(parseTicketKey("develop")).toBeNull();
    expect(parseTicketKey("dependabot/devcontainers/x-4.0.0")).toBe("DEVCONTAINERS-4"); // known false-positive, see note
  });
});
```

> **Note on `dependabot/*`:** the default regex will match numeric-suffixed path segments (e.g. `...-4.0.0` → `DEVCONTAINERS-4`). That's acceptable: the resulting key won't resolve to a real Linear ticket, so Task 17's UI shows it as an unlinked/greyed badge. The test documents the behavior rather than fighting it. If it proves noisy in Task 19's manual pass, tighten the pattern there.

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/graph/ticket.test.ts`
Expected: FAIL (`Cannot find module './ticket'`).

- [ ] **Step 3: Write the implementation**

Create `src/constants.ts`:

```ts
export const ROW_HEIGHT = 52;

// Lane colors, cycled per branch segment. Index 0 (first allocation) is the trunk.
export const LANE_PALETTE = [
  "#0969da", // blue
  "#1a7f37", // green
  "#bc4c00", // orange
  "#8250df", // purple
  "#0a7ea4", // teal
  "#cf222e", // red
  "#9a6700", // brown
  "#bf3989", // magenta
];
```

Create `src/graph/ticket.ts`:

```ts
const DEFAULT_PATTERN = /([a-z]+)-(\d+)/i;

export function parseTicketKey(
  branchName: string,
  pattern: RegExp = DEFAULT_PATTERN,
): string | null {
  const m = branchName.match(pattern);
  if (!m) return null;
  return `${m[1].toUpperCase()}-${m[2]}`;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/graph/ticket.test.ts`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
git add src/constants.ts src/graph/ticket.ts src/graph/ticket.test.ts
git commit -m "feat: branch-name to Linear ticket key parsing"
```

---

## Task 9: Graph types + topological ordering

**Files:**
- Create: `src/graph/types.ts`
- Create: `src/graph/order.ts`
- Test: `src/graph/order.test.ts`

**Interfaces:**
- Consumes: `Commit` (import from `../api` — defined in Task 12; for now define a local structural type in `types.ts` to avoid a cycle, see Step 1).
- Produces:
  - `types.ts`: `GraphCommit` (structural commit shape), `CommitNode`, `GraphEdge`, `Layout`.
  - `order.ts`: `export function orderCommits(commits: GraphCommit[]): GraphCommit[]` — children before parents, ties broken by `committedDate` desc then `oid`.

- [ ] **Step 1: Define graph types**

Create `src/graph/types.ts`:

```ts
export interface GraphCommit {
  oid: string;
  parents: string[];
  committedDate: string;
  messageHeadline: string;
  author: { name: string; login: string | null; avatarUrl: string | null };
}

export interface CommitNode {
  oid: string;
  row: number;
  lane: number;
  color: string;
  isMerge: boolean;
  commit: GraphCommit;
}

export interface GraphEdge {
  fromRow: number;
  fromLane: number;
  toRow: number | null; // null => parent is outside the window (boundary stub)
  toLane: number | null;
  color: string;
}

export interface Layout {
  nodes: CommitNode[];
  edges: GraphEdge[];
  laneCount: number;
}
```

- [ ] **Step 2: Write the failing test**

Create `src/graph/order.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { orderCommits } from "./order";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("orderCommits", () => {
  it("puts children before parents, newest first", () => {
    // c1 -> c0 (c1 is newer child of c0). Input deliberately out of order.
    const ordered = orderCommits([
      c("c0", ["cX"], "2026-06-01T00:00:00Z"),
      c("c1", ["c0"], "2026-06-02T00:00:00Z"),
    ]);
    expect(ordered.map((c) => c.oid)).toEqual(["c1", "c0"]);
  });

  it("prefers the newest available tip when multiple are ready", () => {
    const ordered = orderCommits([
      c("trunk", ["base"], "2026-06-10T00:00:00Z"),
      c("feat", ["trunk"], "2026-06-05T00:00:00Z"), // older tip
    ]);
    // 'feat' is a child of 'trunk' so must come before it despite older date
    expect(ordered.map((c) => c.oid)).toEqual(["feat", "trunk"]);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `yarn test src/graph/order.test.ts`
Expected: FAIL (`Cannot find module './order'`).

- [ ] **Step 4: Write the implementation**

Create `src/graph/order.ts`:

```ts
import type { GraphCommit } from "./types";

/**
 * Topological order where every commit appears before its parents (children on
 * top), choosing the newest committedDate among ready commits. Kahn's algorithm
 * over edges commit->parent, with in-degree = number of in-window children.
 */
export function orderCommits(commits: GraphCommit[]): GraphCommit[] {
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  const indegree = new Map<string, number>();
  for (const c of commits) indegree.set(c.oid, 0);
  for (const c of commits) {
    for (const p of c.parents) {
      if (indegree.has(p)) indegree.set(p, (indegree.get(p) ?? 0) + 1);
    }
  }

  const ready: string[] = [];
  for (const [oid, deg] of indegree) if (deg === 0) ready.push(oid);

  const order: GraphCommit[] = [];
  while (ready.length > 0) {
    // pick newest committedDate, tie-break oid desc for determinism
    let bestIdx = 0;
    for (let i = 1; i < ready.length; i++) {
      const a = byOid.get(ready[i])!;
      const b = byOid.get(ready[bestIdx])!;
      if (a.committedDate > b.committedDate ||
          (a.committedDate === b.committedDate && a.oid > b.oid)) {
        bestIdx = i;
      }
    }
    const oid = ready.splice(bestIdx, 1)[0];
    const commit = byOid.get(oid)!;
    order.push(commit);
    for (const p of commit.parents) {
      if (!indegree.has(p)) continue;
      const deg = (indegree.get(p) ?? 0) - 1;
      indegree.set(p, deg);
      if (deg === 0) ready.push(p);
    }
  }
  return order;
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `yarn test src/graph/order.test.ts`
Expected: PASS (both tests).

- [ ] **Step 6: Commit**

```bash
git add src/graph/types.ts src/graph/order.ts src/graph/order.test.ts
git commit -m "feat: topological commit ordering for the graph"
```

---

## Task 10: Lane assignment

**Files:**
- Create: `src/graph/lanes.ts`
- Test: `src/graph/lanes.test.ts`

**Interfaces:**
- Consumes: `orderCommits`, `GraphCommit`, `CommitNode`, `LANE_PALETTE`.
- Produces: `export function assignLanes(ordered: GraphCommit[]): { nodes: CommitNode[]; laneCount: number }`.
  - Rules: a commit claims the lane reserved for it (leftmost if several converge, freeing the rest); otherwise it allocates a free/new lane and takes the **next palette color** (so a reused lane gets a distinct color per branch). The first in-window parent continues the same lane; additional in-window parents (merges) reserve new/existing lanes; a commit with no in-window parent frees its lane.

- [ ] **Step 1: Write the failing test**

Create `src/graph/lanes.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { assignLanes } from "./lanes";
import { orderCommits } from "./order";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

/**
 * Trunk d0<-d1<-d2 ; a feature f branches off d2 and merges into d1.
 *   d0 (merge of d1's... ) — keep it simple:
 *   d2 (oldest) <- d1 <- d0 (newest) on the trunk
 *   f1 branches from d2, merges into d0
 */
describe("assignLanes", () => {
  it("keeps the trunk on lane 0 and reuses freed lanes with new colors", () => {
    const commits = [
      c("d0", ["d1", "fa"], "2026-06-10T00:00:00Z"), // merge commit (2 parents)
      c("fa", ["d2"], "2026-06-09T00:00:00Z"),       // feature A tip, branched from d2
      c("d1", ["d2"], "2026-06-08T00:00:00Z"),
      c("d2", ["base"], "2026-06-07T00:00:00Z"),      // base is out of window
    ];
    const { nodes } = assignLanes(orderCommits(commits));
    const byOid = new Map(nodes.map((n) => [n.oid, n]));
    expect(byOid.get("d0")!.lane).toBe(0);
    expect(byOid.get("d1")!.lane).toBe(0);
    expect(byOid.get("d2")!.lane).toBe(0);
    expect(byOid.get("fa")!.lane).toBe(1); // feature took a second lane
    expect(byOid.get("d0")!.isMerge).toBe(true);
    // feature color differs from trunk color
    expect(byOid.get("fa")!.color).not.toBe(byOid.get("d0")!.color);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/graph/lanes.test.ts`
Expected: FAIL (`Cannot find module './lanes'`).

- [ ] **Step 3: Write the implementation**

Create `src/graph/lanes.ts`:

```ts
import { LANE_PALETTE } from "../constants";
import type { CommitNode, GraphCommit } from "./types";

interface Slot { oid: string | null; color: string }

export function assignLanes(ordered: GraphCommit[]): { nodes: CommitNode[]; laneCount: number } {
  const known = new Set(ordered.map((c) => c.oid));
  const lanes: Slot[] = [];
  let nextColor = 0;
  let maxLanes = 0;

  const allocate = (oid: string): number => {
    let idx = lanes.findIndex((s) => s.oid === null);
    const color = LANE_PALETTE[nextColor++ % LANE_PALETTE.length];
    if (idx === -1) {
      lanes.push({ oid, color });
      idx = lanes.length - 1;
    } else {
      lanes[idx] = { oid, color };
    }
    return idx;
  };

  const nodes: CommitNode[] = [];

  ordered.forEach((commit, row) => {
    const matched: number[] = [];
    lanes.forEach((s, i) => { if (s.oid === commit.oid) matched.push(i); });

    let lane: number;
    let color: string;
    if (matched.length > 0) {
      lane = matched[0];
      color = lanes[lane].color;
      // converge: free the duplicate reservations
      for (let k = 1; k < matched.length; k++) lanes[matched[k]] = { oid: null, color: "" };
    } else {
      lane = allocate(commit.oid);
      color = lanes[lane].color;
    }

    nodes.push({
      oid: commit.oid,
      row,
      lane,
      color,
      isMerge: commit.parents.length > 1,
      commit,
    });

    // reserve lanes for parents
    const knownParents = commit.parents.filter((p) => known.has(p));
    if (knownParents.length === 0) {
      lanes[lane] = { oid: null, color: "" }; // nothing continues -> free
    } else {
      lanes[lane] = { oid: knownParents[0], color }; // first parent continues here
      for (let i = 1; i < knownParents.length; i++) {
        const p = knownParents[i];
        if (lanes.some((s) => s.oid === p)) continue; // already reserved elsewhere
        allocate(p);
      }
    }

    maxLanes = Math.max(maxLanes, lanes.length);
  });

  return { nodes, laneCount: maxLanes };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/graph/lanes.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/graph/lanes.ts src/graph/lanes.test.ts
git commit -m "feat: lane assignment with compaction and per-branch colors"
```

---

## Task 11: Edges + layout composition

**Files:**
- Create: `src/graph/edges.ts`
- Create: `src/graph/layout.ts`
- Test: `src/graph/edges.test.ts`
- Test: `src/graph/layout.test.ts`

**Interfaces:**
- Consumes: `CommitNode`, `GraphEdge`, `Layout`, `assignLanes`, `orderCommits`.
- Produces:
  - `edges.ts`: `export function computeEdges(nodes: CommitNode[]): GraphEdge[]` — one edge per commit→in-window-parent (first parent colored by child lane, merge parents by parent lane); a single boundary stub (`toRow: null`) when any parent is out of window.
  - `layout.ts`: `export function computeLayout(commits: GraphCommit[]): Layout`.

- [ ] **Step 1: Write the failing tests**

Create `src/graph/edges.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { computeEdges } from "./edges";
import { assignLanes } from "./lanes";
import { orderCommits } from "./order";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("computeEdges", () => {
  it("emits a boundary stub for out-of-window parents", () => {
    const { nodes } = assignLanes(orderCommits([c("only", ["gone"], "2026-06-01T00:00:00Z")]));
    const edges = computeEdges(nodes);
    expect(edges).toHaveLength(1);
    expect(edges[0].toRow).toBeNull();
  });

  it("colors a merge edge by the merged parent's lane", () => {
    const commits = [
      c("d0", ["d1", "fa"], "2026-06-10T00:00:00Z"),
      c("fa", ["d1"], "2026-06-09T00:00:00Z"),
      c("d1", ["base"], "2026-06-08T00:00:00Z"),
    ];
    const { nodes } = assignLanes(orderCommits(commits));
    const fa = nodes.find((n) => n.oid === "fa")!;
    const edges = computeEdges(nodes);
    const mergeEdge = edges.find((e) => e.fromRow === 0 && e.toRow === fa.row)!;
    expect(mergeEdge.color).toBe(fa.color);
  });
});
```

Create `src/graph/layout.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { computeLayout } from "./layout";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("computeLayout", () => {
  it("produces one node per commit and a positive lane count", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z"),
      c("b", ["gone"], "2026-06-01T00:00:00Z"),
    ]);
    expect(layout.nodes).toHaveLength(2);
    expect(layout.laneCount).toBeGreaterThan(0);
    expect(layout.edges.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `yarn test src/graph/edges.test.ts src/graph/layout.test.ts`
Expected: FAIL (missing modules).

- [ ] **Step 3: Write the implementations**

Create `src/graph/edges.ts`:

```ts
import type { CommitNode, GraphEdge } from "./types";

export function computeEdges(nodes: CommitNode[]): GraphEdge[] {
  const byOid = new Map(nodes.map((n) => [n.oid, n]));
  const edges: GraphEdge[] = [];

  for (const n of nodes) {
    let boundaryDrawn = false;
    n.commit.parents.forEach((p, idx) => {
      const pn = byOid.get(p);
      if (pn) {
        edges.push({
          fromRow: n.row,
          fromLane: n.lane,
          toRow: pn.row,
          toLane: pn.lane,
          color: idx === 0 ? n.color : pn.color,
        });
      } else if (!boundaryDrawn) {
        boundaryDrawn = true;
        edges.push({
          fromRow: n.row,
          fromLane: n.lane,
          toRow: null,
          toLane: null,
          color: n.color,
        });
      }
    });
  }
  return edges;
}
```

Create `src/graph/layout.ts`:

```ts
import { assignLanes } from "./lanes";
import { computeEdges } from "./edges";
import { orderCommits } from "./order";
import type { GraphCommit, Layout } from "./types";

export function computeLayout(commits: GraphCommit[]): Layout {
  const ordered = orderCommits(commits);
  const { nodes, laneCount } = assignLanes(ordered);
  const edges = computeEdges(nodes);
  return { nodes, edges, laneCount };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `yarn test src/graph/edges.test.ts src/graph/layout.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/graph/edges.ts src/graph/layout.ts src/graph/edges.test.ts src/graph/layout.test.ts
git commit -m "feat: graph edges and layout composition"
```

---

## Task 12: Frontend API layer

**Files:**
- Create: `src/api.ts`
- Test: `src/api.test.ts`

**Interfaces:**
- Consumes: `invoke` from `@tauri-apps/api/core`; `openUrl` from `@tauri-apps/plugin-opener`; `GraphCommit` from `./graph/types`.
- Produces TS types mirroring Rust (`Commit`, `Branch`, `PullRequest`, `CommitGraph`, `LinearTicket`, `Settings`, `DiscoveredTokens`) and wrappers:
  - `discoverTokens(): Promise<DiscoveredTokens>`
  - `loadSettings(): Promise<Settings | null>`
  - `saveSettings(s: Settings): Promise<void>`
  - `fetchCommitGraph(repo, since, githubToken): Promise<CommitGraph>`
  - `fetchLinearTickets(identifiers, linearToken): Promise<LinearTicket[]>`
  - `openExternal(url: string): Promise<void>`

- [ ] **Step 1: Write the failing test**

Create `src/api.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => invoke(...a) }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

import { fetchCommitGraph, saveSettings } from "./api";

describe("api wrappers", () => {
  beforeEach(() => invoke.mockReset());

  it("calls fetch_commit_graph with the right args", async () => {
    invoke.mockResolvedValue({ commits: [], branches: [], pullRequests: [] });
    await fetchCommitGraph("wealthstack/stack", "2026-06-01T00:00:00Z", "gho_x");
    expect(invoke).toHaveBeenCalledWith("fetch_commit_graph", {
      repo: "wealthstack/stack",
      since: "2026-06-01T00:00:00Z",
      githubToken: "gho_x",
    });
  });

  it("passes settings under a 'settings' key", async () => {
    invoke.mockResolvedValue(null);
    await saveSettings({ repo: "a/b", githubToken: "g", linearToken: "l", sinceDays: 30 });
    expect(invoke).toHaveBeenCalledWith("save_settings", {
      settings: { repo: "a/b", githubToken: "g", linearToken: "l", sinceDays: 30 },
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/api.test.ts`
Expected: FAIL (`Cannot find module './api'`).

- [ ] **Step 3: Write the implementation**

Create `src/api.ts`:

```ts
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { GraphCommit } from "./graph/types";

export type Commit = GraphCommit;

export interface Branch {
  name: string;
  tipOid: string;
}

export interface PullRequest {
  number: number;
  url: string;
  state: string; // "OPEN" | "MERGED" | "CLOSED"
  headRefName: string;
  mergeCommitOid: string | null;
}

export interface CommitGraph {
  commits: Commit[];
  branches: Branch[];
  pullRequests: PullRequest[];
}

export interface LinearTicket {
  identifier: string;
  title: string;
  url: string;
  state: string;
}

export interface Settings {
  repo: string;
  githubToken: string;
  linearToken: string;
  sinceDays: number;
}

export interface DiscoveredTokens {
  githubToken: string | null;
  linearToken: string | null;
}

export function discoverTokens(): Promise<DiscoveredTokens> {
  return invoke("discover_tokens");
}

export function loadSettings(): Promise<Settings | null> {
  return invoke("load_settings");
}

export function saveSettings(settings: Settings): Promise<void> {
  return invoke("save_settings", { settings });
}

export function fetchCommitGraph(
  repo: string,
  since: string,
  githubToken: string,
): Promise<CommitGraph> {
  return invoke("fetch_commit_graph", { repo, since, githubToken });
}

export function fetchLinearTickets(
  identifiers: string[],
  linearToken: string,
): Promise<LinearTicket[]> {
  return invoke("fetch_linear_tickets", { identifiers, linearToken });
}

export function openExternal(url: string): Promise<void> {
  return openUrl(url);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/api.test.ts`
Expected: PASS (both tests).

- [ ] **Step 5: Commit**

```bash
git add src/api.ts src/api.test.ts
git commit -m "feat: typed frontend API layer over Tauri commands"
```

---

## Task 13: Tip index (tip oid → ticket + PR)

**Files:**
- Create: `src/graph/model.ts`
- Test: `src/graph/model.test.ts`

**Interfaces:**
- Consumes: `Branch`, `PullRequest`, `LinearTicket` from `../api`; `parseTicketKey`.
- Produces:
  - `interface TipInfo { ticketKey: string | null; ticket: LinearTicket | null; pr: PullRequest | null }`
  - `function buildTipIndex(branches, pullRequests, tickets, pattern?): Map<string, TipInfo>` keyed by tip oid.
  - `function ticketKeysFromBranches(branches, pattern?): string[]` — unique keys, for the Linear fetch.

- [ ] **Step 1: Write the failing test**

Create `src/graph/model.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { buildTipIndex, ticketKeysFromBranches } from "./model";
import type { Branch, PullRequest, LinearTicket } from "../api";

const branches: Branch[] = [
  { name: "feature/we-598-risk", tipOid: "c-598" },
  { name: "feature/we-609-skills", tipOid: "c-609" },
  { name: "develop", tipOid: "c-dev" },
];
const prs: PullRequest[] = [
  { number: 1240, url: "u", state: "MERGED", headRefName: "feature/we-598-risk", mergeCommitOid: "m" },
];
const tickets: LinearTicket[] = [
  { identifier: "WE-598", title: "Risk", url: "l", state: "Done" },
];

describe("tip index", () => {
  it("lists unique ticket keys (ignoring non-ticket branches where unresolved)", () => {
    expect(ticketKeysFromBranches(branches).sort()).toEqual(["WE-598", "WE-609"]);
  });

  it("links tip oid to its ticket and PR", () => {
    const idx = buildTipIndex(branches, prs, tickets);
    expect(idx.get("c-598")).toEqual({
      ticketKey: "WE-598",
      ticket: tickets[0],
      pr: prs[0],
    });
    // we-609 has a ticket key but no ticket resolved and no PR
    expect(idx.get("c-609")).toEqual({ ticketKey: "WE-609", ticket: null, pr: null });
    // develop has no ticket key
    expect(idx.get("c-dev")).toEqual({ ticketKey: null, ticket: null, pr: null });
  });
});
```

> Note: `develop` resolves to `null` here only because it contains no `letters-digits` sequence. Branches like `dependabot/...-4.0.0` will produce a bogus key with `ticket: null` — rendered as an unlinked badge downstream.

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/graph/model.test.ts`
Expected: FAIL (`Cannot find module './model'`).

- [ ] **Step 3: Write the implementation**

Create `src/graph/model.ts`:

```ts
import type { Branch, PullRequest, LinearTicket } from "../api";
import { parseTicketKey } from "./ticket";

export interface TipInfo {
  ticketKey: string | null;
  ticket: LinearTicket | null;
  pr: PullRequest | null;
}

export function ticketKeysFromBranches(branches: Branch[], pattern?: RegExp): string[] {
  const keys = new Set<string>();
  for (const b of branches) {
    const key = parseTicketKey(b.name, pattern);
    if (key) keys.add(key);
  }
  return [...keys];
}

export function buildTipIndex(
  branches: Branch[],
  pullRequests: PullRequest[],
  tickets: LinearTicket[],
  pattern?: RegExp,
): Map<string, TipInfo> {
  const ticketByKey = new Map(tickets.map((t) => [t.identifier.toUpperCase(), t]));
  const prByHead = new Map(pullRequests.map((p) => [p.headRefName, p]));

  const index = new Map<string, TipInfo>();
  for (const b of branches) {
    const ticketKey = parseTicketKey(b.name, pattern);
    index.set(b.tipOid, {
      ticketKey,
      ticket: ticketKey ? ticketByKey.get(ticketKey) ?? null : null,
      pr: prByHead.get(b.name) ?? null,
    });
  }
  return index;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/graph/model.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/graph/model.ts src/graph/model.test.ts
git commit -m "feat: map branch tips to Linear tickets and PRs"
```

---

## Task 14: Presentational cells (TagCell + CommitCell)

**Files:**
- Create: `src/components/TagCell.tsx`
- Create: `src/components/CommitCell.tsx`
- Create: `src/components/Avatar.tsx`
- Test: `src/components/cells.test.tsx`

**Interfaces:**
- Consumes: `TipInfo` from `../graph/model`; `Commit` from `../api`; `openExternal`.
- Produces:
  - `Avatar({ name, avatarUrl })` — round image with initials fallback (fallback shown when `avatarUrl` is null).
  - `TagCell({ tip })` — renders the Linear badge (`WE-598`), PR badge (`#1240 Merged` / `Open` / `No PR yet`), and ticket title; badges are buttons that call `openExternal`. Renders empty when `tip` is undefined.
  - `CommitCell({ commit })` — avatar + message + `author · YYYY-MM-DD HH:MM · shortOid`.

- [ ] **Step 1: Write the failing test**

Create `src/components/cells.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TagCell } from "./TagCell";
import { CommitCell } from "./CommitCell";
import type { Commit } from "../api";

describe("TagCell", () => {
  it("shows ticket and PR state", () => {
    render(<TagCell tip={{
      ticketKey: "WE-598",
      ticket: { identifier: "WE-598", title: "Risk profiles", url: "u", state: "Done" },
      pr: { number: 1240, url: "p", state: "MERGED", headRefName: "x", mergeCommitOid: null },
    }} />);
    expect(screen.getByText("WE-598")).toBeInTheDocument();
    expect(screen.getByText(/#1240/)).toBeInTheDocument();
    expect(screen.getByText(/Merged/i)).toBeInTheDocument();
    expect(screen.getByText("Risk profiles")).toBeInTheDocument();
  });

  it("shows 'No PR yet' when a ticket branch has no PR", () => {
    render(<TagCell tip={{ ticketKey: "WE-609", ticket: null, pr: null }} />);
    expect(screen.getByText("WE-609")).toBeInTheDocument();
    expect(screen.getByText(/No PR yet/i)).toBeInTheDocument();
  });
});

describe("CommitCell", () => {
  it("renders message, author and a formatted timestamp", () => {
    const commit: Commit = {
      oid: "abcdef1234", parents: [], committedDate: "2026-06-30T16:42:00Z",
      messageHeadline: "Rename risk profiles",
      author: { name: "Priya", login: "priya", avatarUrl: null },
    };
    render(<CommitCell commit={commit} />);
    expect(screen.getByText("Rename risk profiles")).toBeInTheDocument();
    expect(screen.getByText(/Priya/)).toBeInTheDocument();
    expect(screen.getByText(/abcdef1/)).toBeInTheDocument(); // short oid
    expect(screen.getByText(/2026-06-30/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/components/cells.test.tsx`
Expected: FAIL (missing modules).

- [ ] **Step 3: Write the components**

Create `src/components/Avatar.tsx`:

```tsx
import { useState } from "react";

export function Avatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const showImg = avatarUrl && !failed;
  return (
    <span className="ava" aria-hidden="true">
      {initials}
      {showImg && (
        <img src={avatarUrl} alt="" onError={() => setFailed(true)} />
      )}
    </span>
  );
}
```

Create `src/components/TagCell.tsx`:

```tsx
import type { TipInfo } from "../graph/model";
import { openExternal } from "../api";

function prLabel(state: string): string {
  if (state === "MERGED") return "Merged";
  if (state === "OPEN") return "Open";
  return "Closed";
}

export function TagCell({ tip }: { tip?: TipInfo }) {
  if (!tip || !tip.ticketKey) return <div className="tag-cell" />;
  return (
    <div className="tag-cell">
      <div className="tagline">
        <button
          className={"badge b-linear" + (tip.ticket ? "" : " b-unlinked")}
          disabled={!tip.ticket}
          onClick={() => tip.ticket && openExternal(tip.ticket.url)}
        >
          {tip.ticketKey}
        </button>
        {tip.pr ? (
          <button
            className={"badge b-pr-" + tip.pr.state.toLowerCase()}
            onClick={() => openExternal(tip.pr!.url)}
          >
            #{tip.pr.number} {prLabel(tip.pr.state)}
          </button>
        ) : (
          <span className="badge b-pr-none">No PR yet</span>
        )}
      </div>
      {tip.ticket && <div className="tkt-title">{tip.ticket.title}</div>}
    </div>
  );
}
```

Create `src/components/CommitCell.tsx`:

```tsx
import type { Commit } from "../api";
import { Avatar } from "./Avatar";
import { openExternal } from "../api";

function formatTs(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CommitCell({ commit, repoUrl }: { commit: Commit; repoUrl?: string }) {
  const shortOid = commit.oid.slice(0, 7);
  return (
    <div
      className="commit-cell"
      onClick={() => repoUrl && openExternal(`${repoUrl}/commit/${commit.oid}`)}
    >
      <Avatar name={commit.author.name} avatarUrl={commit.author.avatarUrl} />
      <div className="rowtext">
        <div className="msg">{commit.messageHeadline}</div>
        <div className="meta">
          {commit.author.name} · {formatTs(commit.committedDate)} · <code>{shortOid}</code>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/components/cells.test.tsx`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
git add src/components/Avatar.tsx src/components/TagCell.tsx src/components/CommitCell.tsx src/components/cells.test.tsx
git commit -m "feat: TagCell, CommitCell, Avatar presentational components"
```

---

## Task 15: GraphColumn (SVG railroad)

**Files:**
- Create: `src/components/GraphColumn.tsx`
- Test: `src/components/GraphColumn.test.tsx`

**Interfaces:**
- Consumes: `Layout`, `CommitNode`, `GraphEdge` from `../graph/types`; `ROW_HEIGHT`.
- Produces: `GraphColumn({ layout })` — an SVG sized `laneCount*LANE_GAP+PAD` wide by `nodes.length*ROW_HEIGHT` tall, drawing one `<circle>` per node (hollow when `isMerge`) and one `<path>`/`<line>` per edge. Boundary edges (`toRow === null`) draw a short downward stub. Exposes `laneX(lane)` and `rowY(row)` helpers.

- [ ] **Step 1: Write the failing test**

Create `src/components/GraphColumn.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { GraphColumn } from "./GraphColumn";
import { computeLayout } from "../graph/layout";
import type { GraphCommit } from "../graph/types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("GraphColumn", () => {
  it("draws one circle per commit", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z"),
      c("b", ["gone"], "2026-06-01T00:00:00Z"),
    ]);
    const { container } = render(<GraphColumn layout={layout} />);
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    // at least the a->b edge plus b's boundary stub
    expect(container.querySelectorAll("path").length).toBeGreaterThanOrEqual(2);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/components/GraphColumn.test.tsx`
Expected: FAIL (`Cannot find module './GraphColumn'`).

- [ ] **Step 3: Write the component**

Create `src/components/GraphColumn.tsx`:

```tsx
import { ROW_HEIGHT } from "../constants";
import type { GraphEdge, Layout } from "../graph/types";

const LANE_GAP = 22;
const LANE_PAD = 18;

const laneX = (lane: number) => LANE_PAD + lane * LANE_GAP;
const rowY = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

function edgePath(e: GraphEdge): string {
  const x1 = laneX(e.fromLane);
  const y1 = rowY(e.fromRow);
  if (e.toRow === null || e.toLane === null) {
    // boundary stub: short downward fade
    return `M${x1},${y1} L${x1},${y1 + ROW_HEIGHT * 0.6}`;
  }
  const x2 = laneX(e.toLane);
  const y2 = rowY(e.toRow);
  if (x1 === x2) return `M${x1},${y1} L${x2},${y2}`;
  const midY = (y1 + y2) / 2;
  return `M${x1},${y1} C${x1},${midY} ${x2},${midY} ${x2},${y2}`;
}

export function GraphColumn({ layout }: { layout: Layout }) {
  const width = LANE_PAD + layout.laneCount * LANE_GAP;
  const height = layout.nodes.length * ROW_HEIGHT;
  return (
    <svg className="graph-col" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {layout.edges.map((e, i) => (
        <path
          key={i}
          d={edgePath(e)}
          fill="none"
          stroke={e.color}
          strokeWidth={2.5}
          opacity={e.toRow === null ? 0.35 : 1}
        />
      ))}
      {layout.nodes.map((n) => (
        <circle
          key={n.oid}
          cx={laneX(n.lane)}
          cy={rowY(n.row)}
          r={n.isMerge ? 6.5 : 5}
          fill={n.isMerge ? "#ffffff" : n.color}
          stroke={n.color}
          strokeWidth={n.isMerge ? 2.5 : 1.5}
        />
      ))}
    </svg>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/components/GraphColumn.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/GraphColumn.tsx src/components/GraphColumn.test.tsx
git commit -m "feat: SVG railroad graph column"
```

---

## Task 16: CommitList (three aligned columns)

**Files:**
- Create: `src/components/CommitList.tsx`
- Test: `src/components/CommitList.test.tsx`
- Modify: `src/App.css` (add layout styles — see Step 5)

**Interfaces:**
- Consumes: `Layout`, `TipInfo` map, `GraphColumn`, `TagCell`, `CommitCell`, `ROW_HEIGHT`.
- Produces: `CommitList({ layout, tips, repoUrl })` — a flex row of three columns (tags / graph / commits). Tag and commit columns are stacks of `ROW_HEIGHT`-tall rows aligned by index to the graph's dots.

- [ ] **Step 1: Write the failing test**

Create `src/components/CommitList.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CommitList } from "./CommitList";
import { computeLayout } from "../graph/layout";
import type { GraphCommit } from "../graph/types";
import type { TipInfo } from "../graph/model";

function c(oid: string, parents: string[], date: string, msg: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: msg,
    author: { name: "Priya", login: "priya", avatarUrl: null } };
}

describe("CommitList", () => {
  it("renders a tag on the branch tip and a row per commit", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z", "Tip commit"),
      c("b", ["gone"], "2026-06-01T00:00:00Z", "Base commit"),
    ]);
    const tips = new Map<string, TipInfo>([
      ["a", { ticketKey: "WE-1", ticket: null, pr: null }],
    ]);
    render(<CommitList layout={layout} tips={tips} repoUrl="https://github.com/w/s" />);
    expect(screen.getByText("Tip commit")).toBeInTheDocument();
    expect(screen.getByText("Base commit")).toBeInTheDocument();
    expect(screen.getByText("WE-1")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/components/CommitList.test.tsx`
Expected: FAIL (`Cannot find module './CommitList'`).

- [ ] **Step 3: Write the component**

Create `src/components/CommitList.tsx`:

```tsx
import { ROW_HEIGHT } from "../constants";
import type { Layout } from "../graph/types";
import type { TipInfo } from "../graph/model";
import { GraphColumn } from "./GraphColumn";
import { TagCell } from "./TagCell";
import { CommitCell } from "./CommitCell";

export function CommitList({
  layout,
  tips,
  repoUrl,
}: {
  layout: Layout;
  tips: Map<string, TipInfo>;
  repoUrl?: string;
}) {
  return (
    <div className="commit-list">
      <div className="col-tags">
        {layout.nodes.map((n) => (
          <div className="row" style={{ height: ROW_HEIGHT }} key={n.oid}>
            <TagCell tip={tips.get(n.oid)} />
          </div>
        ))}
      </div>
      <div className="col-graph">
        <GraphColumn layout={layout} />
      </div>
      <div className="col-info">
        {layout.nodes.map((n) => (
          <div className="row" style={{ height: ROW_HEIGHT }} key={n.oid}>
            <CommitCell commit={n.commit} repoUrl={repoUrl} />
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/components/CommitList.test.tsx`
Expected: PASS.

- [ ] **Step 5: Add layout styles**

Append to `src/App.css`:

```css
.commit-list { display: flex; align-items: flex-start; text-align: left; }
.col-tags { width: 260px; flex: 0 0 auto; }
.col-graph { flex: 0 0 auto; }
.col-info { flex: 1 1 auto; min-width: 0; }
.commit-list .row { display: flex; align-items: center; box-sizing: border-box; border-bottom: 1px solid #eef1f4; }
.col-tags .row { justify-content: flex-end; }
.tag-cell { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; padding: 0 10px; }
.tagline { display: flex; gap: 6px; align-items: center; }
.badge { font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 20px; border: 1px solid #d0d7de; background: #fff; cursor: pointer; }
.badge:disabled { cursor: default; }
.b-linear { color: #3a2c8f; border-color: #c8c0f0; background: #f3f0ff; font-family: ui-monospace, Menlo, monospace; }
.b-unlinked { color: #656d76; background: #f6f8fa; border-color: #d0d7de; }
.b-pr-merged { color: #8250df; border-color: #e0d3f5; background: #faf5ff; }
.b-pr-open { color: #1a7f37; border-color: #c3e6cd; background: #f2fbf5; }
.b-pr-closed { color: #cf222e; border-color: #f0c8cc; background: #fff5f5; }
.b-pr-none { color: #656d76; background: #f6f8fa; border-color: #d0d7de; }
.tkt-title { font-size: 11px; color: #656d76; max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.commit-cell { display: flex; align-items: center; gap: 10px; padding: 0 14px; width: 100%; cursor: pointer; }
.rowtext { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.msg { font-size: 13.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta { font-size: 11.5px; color: #656d76; }
.meta code { font-family: ui-monospace, Menlo, monospace; }
.ava { width: 26px; height: 26px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: #fff; font-size: 10px; font-weight: 700; background: #57606a; position: relative; overflow: hidden; flex: 0 0 auto; }
.ava img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.graph-col { display: block; }
```

- [ ] **Step 6: Re-run the test and commit**

Run: `yarn test src/components/CommitList.test.tsx`
Expected: PASS.

```bash
git add src/components/CommitList.tsx src/components/CommitList.test.tsx src/App.css
git commit -m "feat: three-column commit list with aligned rows"
```

---

## Task 17: Toolbar (author + range filters)

**Files:**
- Create: `src/components/Toolbar.tsx`
- Test: `src/components/Toolbar.test.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: `Toolbar({ repo, authors, selectedAuthor, onSelectAuthor, sinceDays, onChangeSince, onRefresh, onOpenSettings })`.
  - `authors: { name: string; login: string | null; avatarUrl: string | null }[]` (deduped).
  - `selectedAuthor: string | null` (author name; `null` = all).
  - Clicking an author chip calls `onSelectAuthor(name)`; clicking the active one again calls `onSelectAuthor(null)`.

- [ ] **Step 1: Write the failing test**

Create `src/components/Toolbar.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toolbar } from "./Toolbar";

describe("Toolbar", () => {
  it("toggles author selection", async () => {
    const onSelectAuthor = vi.fn();
    render(
      <Toolbar
        repo="w/s"
        authors={[{ name: "Priya", login: "priya", avatarUrl: null }]}
        selectedAuthor={null}
        onSelectAuthor={onSelectAuthor}
        sinceDays={30}
        onChangeSince={() => {}}
        onRefresh={() => {}}
        onOpenSettings={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Priya/ }));
    expect(onSelectAuthor).toHaveBeenCalledWith("Priya");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/components/Toolbar.test.tsx`
Expected: FAIL (`Cannot find module './Toolbar'`).

- [ ] **Step 3: Write the component**

Create `src/components/Toolbar.tsx`:

```tsx
import { Avatar } from "./Avatar";

interface Author { name: string; login: string | null; avatarUrl: string | null }

export function Toolbar({
  repo,
  authors,
  selectedAuthor,
  onSelectAuthor,
  sinceDays,
  onChangeSince,
  onRefresh,
  onOpenSettings,
}: {
  repo: string;
  authors: Author[];
  selectedAuthor: string | null;
  onSelectAuthor: (name: string | null) => void;
  sinceDays: number;
  onChangeSince: (days: number) => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <div className="toolbar">
      <div className="left">
        <span className="repo">📁 {repo}</span>
        <label className="range">
          Range
          <select value={sinceDays} onChange={(e) => onChangeSince(Number(e.target.value))}>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
        </label>
      </div>
      <div className="right">
        <div className="chips">
          {authors.map((a) => (
            <button
              key={a.name}
              className={"chip-ava" + (selectedAuthor === a.name ? " active" : "")}
              title={a.name}
              onClick={() => onSelectAuthor(selectedAuthor === a.name ? null : a.name)}
            >
              <Avatar name={a.name} avatarUrl={a.avatarUrl} />
            </button>
          ))}
        </div>
        <button className="tb-btn" onClick={onRefresh}>Refresh</button>
        <button className="tb-btn" onClick={onOpenSettings}>Settings</button>
      </div>
    </div>
  );
}
```

Append to `src/App.css`:

```css
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 9px 12px; border-bottom: 1px solid #d8dee4; background: #f6f8fa; }
.toolbar .left, .toolbar .right { display: flex; align-items: center; gap: 10px; }
.toolbar .repo { font-weight: 600; }
.toolbar select { margin-left: 6px; }
.chips { display: flex; gap: 4px; }
.chip-ava { padding: 0; border: 2px solid transparent; border-radius: 50%; background: none; cursor: pointer; line-height: 0; }
.chip-ava.active { border-color: #0969da; }
.tb-btn { font-size: 12px; padding: 4px 10px; border: 1px solid #d0d7de; border-radius: 6px; background: #fff; cursor: pointer; }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/components/Toolbar.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/Toolbar.tsx src/components/Toolbar.test.tsx src/App.css
git commit -m "feat: toolbar with author and range filters"
```

---

## Task 18: Settings screen

**Files:**
- Create: `src/components/Settings.tsx`
- Test: `src/components/Settings.test.tsx`

**Interfaces:**
- Consumes: `Settings`, `DiscoveredTokens` from `../api`.
- Produces: `SettingsScreen({ initial, discovered, onSave })` — a form with repo / GitHub token / Linear token fields, pre-filled from `initial ?? discovered`. "Save" calls `onSave(settings)`. A "Use discovered" affordance fills empty fields from `discovered`.

- [ ] **Step 1: Write the failing test**

Create `src/components/Settings.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsScreen } from "./Settings";

describe("SettingsScreen", () => {
  it("pre-fills from discovered tokens and saves entered values", async () => {
    const onSave = vi.fn();
    render(
      <SettingsScreen
        initial={null}
        discovered={{ githubToken: "gho_disc", linearToken: "lin_disc" }}
        onSave={onSave}
      />,
    );
    const repo = screen.getByLabelText(/repo/i);
    await userEvent.type(repo, "wealthstack/stack");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenCalledWith({
      repo: "wealthstack/stack",
      githubToken: "gho_disc",
      linearToken: "lin_disc",
      sinceDays: 30,
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/components/Settings.test.tsx`
Expected: FAIL (`Cannot find module './Settings'`).

- [ ] **Step 3: Write the component**

Create `src/components/Settings.tsx`:

```tsx
import { useState } from "react";
import type { Settings, DiscoveredTokens } from "../api";

export function SettingsScreen({
  initial,
  discovered,
  onSave,
}: {
  initial: Settings | null;
  discovered: DiscoveredTokens;
  onSave: (s: Settings) => void;
}) {
  const [repo, setRepo] = useState(initial?.repo ?? "");
  const [githubToken, setGithubToken] = useState(initial?.githubToken ?? discovered.githubToken ?? "");
  const [linearToken, setLinearToken] = useState(initial?.linearToken ?? discovered.linearToken ?? "");
  const [sinceDays, setSinceDays] = useState(initial?.sinceDays ?? 30);

  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ repo: repo.trim(), githubToken: githubToken.trim(), linearToken: linearToken.trim(), sinceDays });
      }}
    >
      <h2>Settings</h2>
      <label>
        Repo (owner/name)
        <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="wealthstack/stack" />
      </label>
      <label>
        GitHub token
        <input type="password" value={githubToken} onChange={(e) => setGithubToken(e.target.value)} />
      </label>
      <label>
        Linear token
        <input type="password" value={linearToken} onChange={(e) => setLinearToken(e.target.value)} />
      </label>
      <label>
        Window (days)
        <input type="number" min={1} value={sinceDays} onChange={(e) => setSinceDays(Number(e.target.value))} />
      </label>
      <button type="submit">Save</button>
    </form>
  );
}
```

Append to `src/App.css`:

```css
.settings { display: flex; flex-direction: column; gap: 12px; max-width: 480px; margin: 40px auto; text-align: left; }
.settings label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; }
.settings input { padding: 8px; border: 1px solid #d0d7de; border-radius: 6px; font-size: 13px; }
.settings button { padding: 8px 16px; border-radius: 6px; border: 1px solid #0969da; background: #0969da; color: #fff; cursor: pointer; align-self: flex-start; }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/components/Settings.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/Settings.tsx src/components/Settings.test.tsx src/App.css
git commit -m "feat: settings screen with token discovery pre-fill"
```

---

## Task 19: App wiring + data loading

**Files:**
- Modify: `src/App.tsx` (replace scaffold)
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: everything above (`api`, `computeLayout`, `buildTipIndex`, `ticketKeysFromBranches`, components).
- Produces the top-level state machine: `settings` → `loading` → `ready | error`, with author/range filters applied by recomputing the layout over the filtered commit set.

- [ ] **Step 1: Write the failing test**

Create `src/App.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const api = {
  loadSettings: vi.fn(),
  discoverTokens: vi.fn(),
  saveSettings: vi.fn(),
  fetchCommitGraph: vi.fn(),
  fetchLinearTickets: vi.fn(),
  openExternal: vi.fn(),
};
vi.mock("./api", () => api);

import App from "./App";

describe("App", () => {
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset()));

  it("shows the commit list once settings exist and data loads", async () => {
    api.loadSettings.mockResolvedValue({ repo: "w/s", githubToken: "g", linearToken: "l", sinceDays: 30 });
    api.discoverTokens.mockResolvedValue({ githubToken: null, linearToken: null });
    api.fetchCommitGraph.mockResolvedValue({
      commits: [
        { oid: "a", parents: ["gone"], committedDate: "2026-06-30T10:00:00Z",
          messageHeadline: "Hello commit", author: { name: "Priya", login: "priya", avatarUrl: null } },
      ],
      branches: [{ name: "feature/we-1-x", tipOid: "a" }],
      pullRequests: [],
    });
    api.fetchLinearTickets.mockResolvedValue([]);

    render(<App />);
    await waitFor(() => expect(screen.getByText("Hello commit")).toBeInTheDocument());
    expect(screen.getByText("WE-1")).toBeInTheDocument();
  });

  it("shows settings when none are stored", async () => {
    api.loadSettings.mockResolvedValue(null);
    api.discoverTokens.mockResolvedValue({ githubToken: "gho_x", linearToken: "lin_x" });
    render(<App />);
    await waitFor(() => expect(screen.getByRole("heading", { name: /settings/i })).toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn test src/App.test.tsx`
Expected: FAIL (App still renders the Tauri scaffold, not the settings/list).

- [ ] **Step 3: Replace App.tsx**

Replace the entire contents of `src/App.tsx`:

```tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  discoverTokens,
  fetchCommitGraph,
  fetchLinearTickets,
  loadSettings,
  saveSettings,
  type CommitGraph,
  type DiscoveredTokens,
  type LinearTicket,
  type Settings,
} from "./api";
import { computeLayout } from "./graph/layout";
import { buildTipIndex, ticketKeysFromBranches } from "./graph/model";
import { CommitList } from "./components/CommitList";
import { Toolbar } from "./components/Toolbar";
import { SettingsScreen } from "./components/Settings";

type Status =
  | { kind: "init" }
  | { kind: "settings" }
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "error"; message: string };

function isoSince(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export default function App() {
  const [status, setStatus] = useState<Status>({ kind: "init" });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredTokens>({ githubToken: null, linearToken: null });
  const [graph, setGraph] = useState<CommitGraph | null>(null);
  const [tickets, setTickets] = useState<LinearTicket[]>([]);
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(null);

  const load = useCallback(async (s: Settings) => {
    setStatus({ kind: "loading" });
    try {
      const g = await fetchCommitGraph(s.repo, isoSince(s.sinceDays), s.githubToken);
      const keys = ticketKeysFromBranches(g.branches);
      let t: LinearTicket[] = [];
      try {
        t = await fetchLinearTickets(keys, s.linearToken);
      } catch {
        t = []; // Linear failure is non-fatal: show ticket keys without titles
      }
      setGraph(g);
      setTickets(t);
      setStatus({ kind: "ready" });
    } catch (e) {
      setStatus({ kind: "error", message: String(e) });
    }
  }, []);

  useEffect(() => {
    (async () => {
      const [s, d] = await Promise.all([loadSettings(), discoverTokens()]);
      setDiscovered(d);
      if (s && s.repo && s.githubToken) {
        setSettings(s);
        void load(s);
      } else {
        setSettings(s);
        setStatus({ kind: "settings" });
      }
    })();
  }, [load]);

  const onSave = useCallback(
    async (s: Settings) => {
      await saveSettings(s);
      setSettings(s);
      void load(s);
    },
    [load],
  );

  const authors = useMemo(() => {
    if (!graph) return [];
    const seen = new Map<string, { name: string; login: string | null; avatarUrl: string | null }>();
    for (const c of graph.commits) if (!seen.has(c.author.name)) seen.set(c.author.name, c.author);
    return [...seen.values()];
  }, [graph]);

  const view = useMemo(() => {
    if (!graph) return null;
    const commits = selectedAuthor
      ? graph.commits.filter((c) => c.author.name === selectedAuthor)
      : graph.commits;
    const layout = computeLayout(commits);
    const tips = buildTipIndex(graph.branches, graph.pullRequests, tickets);
    return { layout, tips };
  }, [graph, tickets, selectedAuthor]);

  if (status.kind === "init" || status.kind === "loading") {
    return <div className="app-msg">Loading…</div>;
  }
  if (status.kind === "settings" || !settings) {
    return (
      <SettingsScreen
        initial={settings}
        discovered={discovered}
        onSave={onSave}
      />
    );
  }
  if (status.kind === "error") {
    return (
      <div className="app-msg">
        <p>Failed to load: {status.message}</p>
        <button onClick={() => setStatus({ kind: "settings" })}>Open settings</button>
        <button onClick={() => settings && load(settings)}>Retry</button>
      </div>
    );
  }

  const repoUrl = `https://github.com/${settings.repo}`;
  return (
    <div className="app">
      <Toolbar
        repo={settings.repo}
        authors={authors}
        selectedAuthor={selectedAuthor}
        onSelectAuthor={setSelectedAuthor}
        sinceDays={settings.sinceDays}
        onChangeSince={(days) => {
          const next = { ...settings, sinceDays: days };
          setSettings(next);
          void load(next);
        }}
        onRefresh={() => settings && load(settings)}
        onOpenSettings={() => setStatus({ kind: "settings" })}
      />
      {view && view.layout.nodes.length > 0 ? (
        <CommitList layout={view.layout} tips={view.tips} repoUrl={repoUrl} />
      ) : (
        <div className="app-msg">No commits in this window.</div>
      )}
    </div>
  );
}
```

Append to `src/App.css`:

```css
.app { display: flex; flex-direction: column; height: 100vh; }
.app-msg { padding: 40px; text-align: center; color: #656d76; display: flex; flex-direction: column; gap: 12px; align-items: center; }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn test src/App.test.tsx`
Expected: PASS (both cases).

- [ ] **Step 5: Run the full frontend suite + typecheck**

Run: `yarn test && yarn tsc --noEmit -p tsconfig.json`
Expected: all tests PASS; no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/App.tsx src/App.test.tsx src/App.css
git commit -m "feat: wire app state, data loading, and filters"
```

---

## Task 20: End-to-end verification + README

**Files:**
- Modify: `README.md`

**Interfaces:** none (manual verification against the real repo).

- [ ] **Step 1: Full build + test gate**

Run: `yarn test && (cd src-tauri && cargo test)`
Expected: all frontend and Rust tests PASS.

- [ ] **Step 2: Launch the app against the real repo**

Run: `yarn tauri dev`
Expected: the window opens. On first run the Settings screen appears; the GitHub and Linear tokens are pre-filled from discovery. Enter `wealthstack/stack`, click Save.

- [ ] **Step 3: Verify the visualization**

Confirm against `wealthstack/stack`:
- Commits from the last 30 days render newest-first.
- The `develop` trunk is a single lane; feature branches sprout and (where merged) curve back in; lanes are reused by non-overlapping branches.
- Branch tips show `WE-###` + PR badge (or `No PR yet`); `WE-598`-style tickets that resolve show their title.
- Author avatars load (real GitHub photos, initials fallback); timestamps are absolute.
- Clicking the author filter narrows the list; clicking a ticket/PR badge opens the browser.

Note any mismatch and fix in the relevant task's module before proceeding.

- [ ] **Step 4: Write the README**

Replace `README.md` with usage docs: what the app shows, prerequisites (`gh auth login`, the `linear-we` MCP configured, or paste tokens manually), how to run (`yarn install`, `yarn tauri dev`), and how to build (`yarn tauri build`). Document that the branch→ticket pattern defaults to `letters-digits` and where to change it (`src/graph/ticket.ts`).

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs: usage and setup for the git visualizer"
```

---

## Self-Review Notes

**Spec coverage** — every spec section maps to a task:
- Three-column layout → Tasks 14–16, 19
- Full repo / past 30 days → Task 19 (`isoSince`), Task 5 (`since` variable)
- GitHub GraphQL as sole source → Task 5
- Tokens: manual entry, pre-filled from gh/MCP → Tasks 4, 18, 19
- Settings plaintext in app-config dir → Tasks 3, 7
- Branch→ticket by name, configurable → Task 8
- Linear labels → Task 6, 13
- Lane compaction + per-branch colors → Task 10
- Boundary parents → Tasks 11, 15
- Avatars + absolute timestamps → Task 14
- Author + range filters → Tasks 17, 19
- Interactions (open Linear/PR/commit) → Tasks 12, 14
- Error/empty/loading states → Task 19
- Testing targets (pure fns + Rust fixtures) → Tasks 5, 6, 8–13

**Type consistency** — `GraphCommit` (graph) and `Commit` (api alias) are the same shape; Rust `camelCase` serde matches the TS interfaces; command arg names (`githubToken`, `settings`, `identifiers`, `linearToken`, `since`, `repo`) match Task 12's wrappers and Task 7's command signatures.

**Known limitations (documented, intentional for MVP):**
- Per-branch `history(first:100)` is not deep-paginated; a branch with >100 commits in the window truncates. Acceptable for a 30-day view; deeper pagination is a follow-up.
- `dependabot/*` and similar branches yield bogus ticket keys rendered as unlinked badges (Task 8 note).
- No row virtualization; fine for the low-hundreds commit counts expected here.
