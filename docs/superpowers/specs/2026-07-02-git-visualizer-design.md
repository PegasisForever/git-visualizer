# Git Visualizer — Design Spec

**Date:** 2026-07-02
**Status:** Approved (design), pending implementation plan

## Overview

A Tauri desktop app that visualizes a GitHub repository's recent commit activity as a
three-column commit list, annotating each branch with the Linear ticket and GitHub PR it
belongs to. Built for `wealthstack/stack`, but the repo and ticket-matching pattern are
configurable.

The default view is the **full repository over the past 30 days**, rendered newest-first as
a railroad-style git graph.

### The three columns

Each commit is one row. From left to right:

1. **Linear ticket · PR** — shown *only on a branch's tip commit*: the Linear identifier
   (e.g. `WE-598`) + ticket title, and a PR badge with state (`#1240 Merged`, `#1241 Open`,
   or `No PR yet`). A branch is linked to a ticket by its **name**, so branches with no PR
   are still shown and tagged.
2. **Graph** — the railroad: a `develop` trunk with colored feature lanes that sprout off it
   and either curve back in (merged) or end at an open tip. Hollow dot = merge commit. Lanes
   are **reused** by non-overlapping branches to keep the graph narrow.
3. **Commit** — author avatar (GitHub photo, initials fallback), commit message, author name,
   **full timestamp** (`2026-06-30 16:42`), and short SHA.

A toolbar above the list filters by **author** (avatar chips) and by **date range**.

## Decisions (locked)

| Decision | Choice |
|---|---|
| Scope | Full repo, past 30 days |
| Data source | GitHub API only (GraphQL); no local clone dependency |
| Tokens & repo | Manual entry screen, pre-filled from `gh` CLI + `linear-we` MCP config, stored locally |
| Settings storage | Plaintext `settings.json` in Tauri app-config dir, restrictive file perms (OS keychain is a future upgrade) |
| Timestamps | Absolute (`YYYY-MM-DD HH:MM`), not relative |
| Avatars | GitHub author avatar with colored-initials fallback |
| Filters | Author + date range |
| Graph lanes | Compacted — non-overlapping branches share a column |

## Architecture

Tauri app. **All external HTTP runs in the Rust backend** (`reqwest`) to sidestep browser
CORS on the GitHub/Linear APIs and keep tokens out of the webview. The **React frontend**
renders and performs the graph layout math.

```
┌─ React (webview) ──────────────┐        ┌─ Rust (Tauri commands) ─────────┐
│ Settings screen                │        │ discover_tokens()   gh + MCP key │
│ Toolbar (author/range filter)  │ invoke │ load/save_settings()  local file │
│ CommitList: tags│graph│commit  │ ─────► │ fetch_commit_graph(repo, since)  │
│ layout.ts (DAG → lanes → edges)│ ◄───── │ fetch_linear_tickets(ids[])      │
│ ticket.ts (branch → WE-123)    │  JSON  │ open_url(url)                    │
└────────────────────────────────┘        └──────────────────────────────────┘
                                              │ reqwest → GitHub GraphQL
                                              │ reqwest → Linear GraphQL
```

## Data flow

1. **Launch** → `load_settings()`. If repo or tokens are missing, show the **Settings screen**,
   pre-filled by `discover_tokens()`:
   - GitHub token: run `gh auth token`.
   - Linear token: read the `linear-we` server's `Authorization` header from `~/.claude.json`
     and strip the leading `Bearer ` — the remaining `lin_api_…` key is used directly.
   - User confirms; values are written to `settings.json` in the Tauri app-config dir.
2. **Fetch commit graph** → `fetch_commit_graph(repo, since = now − 30d)` via GitHub GraphQL:
   - `repository.refs(refPrefix:"refs/heads/", first:N)` → for each branch,
     `target ... on Commit { history(since:$since, first:M) { nodes { oid, messageHeadline,
     committedDate, author { name, user { login, avatarUrl } }, parents(first:8) { nodes { oid } } } } }`.
   - Commits are **deduped by `oid`** across branches (the trunk appears in every branch's history).
   - Pagination: page `refs` and each branch's `history` as needed.
3. **Fetch PRs** → `repository.pullRequests(states:[OPEN,MERGED,CLOSED], orderBy:{field:UPDATED_AT,direction:DESC})`
   → `number, url, state, headRefName, mergeCommit { oid }`. Matched to branches by `headRefName`.
4. **Branch → ticket** (`graph/ticket.ts`): case-insensitive regex `we-(\d+)` on each ref name
   → `WE-<n>`. The pattern is **configurable** (default = Linear identifier form) so it is not
   hardcoded to the `WE` team.
5. **Fetch Linear tickets** → `fetch_linear_tickets(uniqueIdentifiers)` against
   `https://api.linear.app/graphql` (`Authorization: <key>`) → `{ identifier, title, state, url }`
   per ticket.
6. Frontend assembles the model (commits, branches, tip→{ticket, pr}) and renders.

## Graph layout algorithm (`graph/layout.ts` — pure, unit-tested)

The core complexity of the app. Input: commits (with parent oids) in the window. Output: for
each commit a `{ lane, color }`, and a list of edges to render.

- **Ordering**: reverse-chronological but topologically safe — a parent never appears above its
  child. Primary sort by `committedDate` desc, with a topological guard.
- **Lane assignment** (single top-down sweep — the source of column reuse): maintain a set of
  active lanes, each holding the `oid` it is waiting to emit. For each commit row:
  1. Claim the lane whose pending target equals this commit; otherwise allocate a free (or new)
     lane.
  2. The commit's **first parent** continues in the same lane. **Additional parents** (a merge)
     open new lanes, or reuse a lane already awaiting that oid.
  3. When a lane's target is emitted and nothing continues it, the lane is **freed** and becomes
     available for a later branch → horizontal compaction.
- **Edges**: vertical segment (same lane) or a curved bezier when a lane changes (branch/merge),
  colored by lane.
- **Boundary parents**: if a parent oid is older than the window and thus absent, the edge
  terminates at a faded stub and the lane frees. Keeps the graph bounded to the window.
- **Colors**: a fixed palette cycled per lane; stable across a branch's run.

## Rendering

- Fixed **52px row height**. The graph column is a single full-height **SVG**; the tag and
  commit columns are HTML rows aligned by row index.
- **Toolbar**: author filter (avatar chips + dropdown) and date-range control.
- **Interactions** (via `open_url`): ticket badge → Linear URL, PR badge → PR URL, commit row →
  GitHub commit page.
- **Scale**: MVP renders all commits in the window (≈ low hundreds for this repo over 30 days).
  Row virtualization is a noted follow-up if a window ever produces thousands of commits.

## Error handling & edge cases

| Case | Behavior |
|---|---|
| Missing/invalid GitHub token (401) | Open Settings with an error message |
| GitHub rate limit exceeded | Show reset time; offer retry |
| Repo not found / no access | Clear, specific message |
| Linear 401 or ticket inaccessible | Show `WE-123` badge without title (greyed) |
| Branch matches pattern but ticket doesn't exist | Unlinked/greyed badge |
| No commits in the window | Empty state |
| Offline / network error | Error state with retry |
| Avatar image fails to load | Colored-initials fallback |

## Module structure (small, single-purpose, testable)

**Rust (`src-tauri/src/`)**
- `github.rs` — GraphQL client + response types for commits/branches/PRs
- `linear.rs` — GraphQL client + response types for tickets
- `discovery.rs` — `gh auth token`; parse `linear-we` key from `~/.claude.json`
- `settings.rs` — load/save `settings.json`
- `commands.rs` — Tauri command wrappers; wired in `lib.rs`

**TypeScript (`src/`)**
- `api.ts` — typed `invoke` wrappers
- `graph/layout.ts` — pure: build DAG, assign lanes, compute edges
- `graph/ticket.ts` — pure: parse ticket key from a branch name
- `components/` — `Settings`, `Toolbar`, `CommitList`, `GraphColumn`, `TagCell`, `CommitCell`
- `App.tsx` — app state and data loading

## Testing

Highest value is the pure functions:

- **`graph/ticket.ts`**: `feature/we-585/sftp` → `WE-585`; `feature/we-609-repo-skills` → `WE-609`;
  uppercase input; non-ticket branches (`develop`, `master`, `dependabot/*`,
  `feature/collabora-integration`) → no ticket.
- **`graph/layout.ts`**: lane indices for a known DAG; lane reuse/compaction; merge and branch
  edges; boundary-parent handling.
- **Rust**: deserialization tests against GraphQL fixture JSON (GitHub + Linear); token-discovery
  parsing against a fixture `~/.claude.json`.

Component/interaction tests are a later, lower-priority addition.

## Out of scope (YAGNI for v1)

- Local-clone / offline git reading (GitHub API only)
- OS keychain token storage
- Row virtualization
- Editing/creating commits, branches, PRs, or tickets (read-only visualizer)
- Multi-repo views
