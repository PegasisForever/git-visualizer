# Git Visualizer

A Tauri desktop app that visualizes a GitHub repository's recent commit activity as a
three-column git graph, annotating each branch with the Linear ticket and GitHub PR it
belongs to.

The default view is the **whole repository over the last 30 days**, rendered newest-first.

## What it shows

Each commit is one row, in three columns:

1. **Linear ticket · PR** — shown on each branch's tip commit: the Linear identifier
   (e.g. `WE-609`) with its ticket title, and a PR badge with state
   (`#528 Open`, `#1240 Merged`, or `No PR yet`). A branch is linked to a ticket by its
   **name**, so branches with no PR are still shown and tagged.
2. **Graph** — a railroad graph: the `develop` trunk with colored feature lanes that sprout
   off it and either curve back in (merged) or end at an open tip. Hollow dots are merge
   commits. Lanes are reused by non-overlapping branches to keep the graph narrow.
3. **Commit** — author avatar (GitHub photo, initials fallback), message, author, an
   absolute timestamp (`2026-06-30 16:42`), and the short SHA.

A toolbar filters by **author** (avatar chips) and by **date range**. Clicking a ticket
badge, PR badge, or commit row opens it in your browser.

Data comes entirely from the **GitHub GraphQL API** (commits, branches, PRs) and the
**Linear GraphQL API** (ticket titles/states). Nothing is cloned locally.

## Prerequisites

- [Node.js](https://nodejs.org/) + [Yarn](https://yarnpkg.com/) (v1)
- The [Rust toolchain](https://www.rust-lang.org/tools/install) and
  [Tauri v2 system dependencies](https://tauri.app/start/prerequisites/)
- **Tokens** — the Settings screen is pre-filled automatically when available, or you can
  paste them manually:
  - **GitHub**: the app runs `gh auth token`, so `gh auth login` with a token that has
    `repo` scope is the easiest path.
  - **Linear**: read from the `linear-we` MCP server's `Authorization` header in
    `~/.claude.json` (a `lin_api_…` personal API key). If you don't use that setup, paste a
    Linear API key manually.

## Running

```bash
yarn install
yarn tauri dev
```

On first run the Settings screen appears with the GitHub and Linear tokens pre-filled from
discovery. Enter a repo as `owner/name` (e.g. `wealthstack/stack`), pick a window, and click
**Save**. Settings are stored in the Tauri app-config directory as `settings.json`.

## Building

```bash
yarn tauri build
```

## Testing

```bash
yarn test                      # frontend (Vitest); runs with TZ=UTC for deterministic dates
cd src-tauri && cargo test     # Rust backend
```

## How commits map to Linear tickets

A branch is matched to a Linear ticket by parsing its name with the pattern
`/([a-z]+)-(\d+)/i` (case-insensitive), producing an uppercased key like `WE-609`. This is
defined in [`src/graph/ticket.ts`](src/graph/ticket.ts) — change the `DEFAULT_PATTERN` there
to match a different team-key convention.

Branches whose names contain an incidental `letters-digits` sequence (e.g. some
`dependabot/*` branches) may produce a key that doesn't resolve to a real Linear ticket; the
badge is then shown as unlinked.

## Known limitations

- The GitHub query fetches the 100 most-recently-updated PRs and up to 100 commits per branch
  in the window; a repo with more than that in a 30-day window may truncate. Deeper
  pagination is a future improvement.
- If two ticket-linked branches point at the *same* tip commit, only one tag is shown on that
  row.
- Settings (including tokens) are stored as plaintext in the app-config directory; OS-keychain
  storage is a future improvement.
- Filtering by author recomputes the graph over only that author's commits, so edges to
  filtered-out commits become boundary stubs (the graph looks fragmented while a filter is
  active).

## Architecture

All external HTTP runs in the Rust backend (`reqwest`) to avoid webview CORS and keep tokens
out of the frontend. React renders and computes the graph layout (topological ordering → lane
assignment → edges). See
[`docs/superpowers/specs/2026-07-02-git-visualizer-design.md`](docs/superpowers/specs/2026-07-02-git-visualizer-design.md)
for the full design.
