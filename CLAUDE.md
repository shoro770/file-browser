@AGENTS.md

## Tooling choices (Level 6: 3 MCPs · 1 skill · 1 command · graph-based review)

Why each piece exists, so nobody has to rediscover it. Config lives in `.mcp.json` and `.claude/`.

### MCP servers (3 in use)

| MCP | Why we use it | Use it for |
| --- | --- | --- |
| `code-review-graph` | Tree-sitter knowledge graph (callers, dependents, tests, risk scores) is cheaper than grepping files. Hooks in `.claude/settings.json` keep it fresh (`update` after Edit/Write, `status` at session start). | Exploring code, impact analysis, reviewing diffs. |
| `file-browser-quality` | Project-local server (`tools/mcp-quality-server`) that turns two project rules into callable checks: `verify_tree_node_id` (ids must be the deterministic slash-joined path, no UUID/`Math.random()`/timestamps) and `check_bundle_budget` (initial JS ≤ 150 KB gzipped). | After touching tree ids or when a change may grow the bundle. |
| `context7` | Current React / Vite / TypeScript docs instead of training-data guesses. | Library API questions only. |

- Dev-time tooling only: the app itself still makes no network requests (see Policy). `context7` is a remote HTTP server used by the agent, never by the app.
- `codebase-memory-mcp` is also in `.mcp.json` but overlaps with `code-review-graph`; it is not part of the 3 and is not used for reviews.
- The graph narrows scope; the source is the truth. Read the code and tests before changing anything.

### Skill (1): `story-commit`

`.claude/skills/story-commit/SKILL.md`. Verifies and commits exactly one finished story: scope check, `npm run build`, `npm run lint`, `npm test`, stage by name, conventional commit with a `Story: <epic>-<story>` footer. It encodes `.claude/rules/commit-story-id.md`, `verification-gates.md` and `commits-and-tracking.md`. It is `disable-model-invocation`, so it only runs when the user asks. Never marks a story `done` and never pushes.

### Command (1): `/commit-story <epic>-<story>`

`.claude/commands/commit-story.md`. Thin entry point to the skill: injects the current `git status --short`, passes the story id as the footer value, and restricts tools to read-only git plus the three gates and `git add`/`git commit`. Example: `/commit-story 1-4`.

### Graph-based review

Review with the `review-changes` skill (`.claude/skills/review-changes/SKILL.md`), driven by `code-review-graph`:

1. `detect_changes_tool` for risk-scored changes, test gaps and affected flows.
2. `query_graph_tool` with `pattern="tests_for"` on high-risk functions.
3. `get_impact_radius_tool` / `get_affected_flows_tool` when the blast radius is unclear.
4. Report findings by risk, then read the source before acting. Start with `get_minimal_context_tool`; keep to about five graph calls.

The other graph skills (`explore-codebase`, `debug-issue`, `refactor-safely`) come with the server and follow the same rule. `add-util` is a separate project skill for scaffolding `src/lib/` helpers.

## Background sessions (Level 7, Exercise 2)

Checked against `claude --help` on Claude Code 2.1.332 and confirmed with a manual run (sessions `l7-readonly` / `efb01df1` and `l7-second` / `3b2f517a`) on 2026-11-30.

### `--bg` vs `-p`

| | `claude --bg "<prompt>"` | `claude -p "<prompt>"` |
| --- | --- | --- |
| Lifetime | Detached full session, not tied to the tab that started it; returns at once and prints a short id. Survives closing the tab that started it. When its turn ends it stays listed in `claude agents` with `status: "idle"`, `state: "done"` and a live process waiting for re-attachment, so clean up explicitly with `claude stop <id>`. | Runs one prompt, prints the result to stdout and exits. Dies with its terminal. |
| Output | `claude logs <id>` prints recent terminal output without attaching (raw escape codes, so strip them before reading); `claude attach <id>` opens it (← back to agent view, Ctrl+Z to the shell, session keeps running). | stdout only (`--output-format text\|json\|stream-json`); redirect it to keep it. |
| Follow-ups | Attach and keep talking; resume by the same id with `--bg --resume <session-id>`. | One shot. Continue later with `-c`/`--resume` as a new run. |
| Flags | Interactive-only flags apply; `-p`-only flags (`--output-format`, `--max-budget-usd`, `--json-schema`, `--no-session-persistence`) do not. | All `-p` flags; workspace trust dialog is skipped. |

Name sessions with `-n <name>`: the name appears in `claude agents` and can be used in `jq` filters, but `claude stop` and `claude attach` need the short session id. `claude stop l7-second` failed with `No session matching 'l7-second'` while `claude stop 3b2f517a` worked. Use the id that `--bg` prints, or look it up with `claude agents --json`.

### `stop` vs `rm`

- `claude stop <id>` (alias `kill`) ends a background session, running or finished. Afterwards it is gone from `claude agents` and shows in `claude agents --json --all` with `state: "stopped"`. The full conversation history is kept: `claude attach <id>` reopens it, and `claude --resume` lists it.
- `claude rm <id>` removes the session from the `claude agents` list and deletes its worktree if it is safe. The conversation is still kept (`claude --resume` lists it). Unlike `stop`, it works on sessions that already exited. Neither command deletes the transcript; only `claude purge` does that.
- `claude respawn <id>|--all` restarts a background session on the current binary.

### Being told when an unattended run finishes

- Polling (verified): `claude agents --json` works without a terminal. Run this in the background and it raises a macOS notification when the session finishes:

  ```sh
  until claude agents --json | jq -e '.[] | select(.id=="ID") | select(.state=="done")' >/dev/null; do sleep 10; done; osascript -e 'display notification "ID finished" with title "Claude Code"'
  ```

  Wait on `state == "done"`, not `status != "busy"`: right after `--bg` returns, a new session briefly reports `status: "idle"` with `state: "working"`, which would trigger a `status` check before any work runs.
- Hooks: background sessions load the normal settings, so the user-level `Stop` hooks in `~/.claude/settings.json` (iTerm2 `cc-status`, `speak-summary.py`) run when the turn ends. `--bare` skips settings hooks, so leave it off when you want this notification. The manual run did not separately confirm that these hooks fired.

- `claude agents --json --all` also lists completed background sessions.
