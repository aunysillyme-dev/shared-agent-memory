# Changelog

All notable changes follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.3.1] - 2026-12-31

Includes all `0.3.0` additions (1-terminal `quickstart`, built-in `0600` `--bridge-ollama` socket bridge, Cursor and OpenCode profiles, interactive star tip, and Chinese/operations docs).

### Fixed

- Annotate void `Promise` constructors in `src/server/ollama-bridge.js` for TypeScript 7.0.2 `checkJs` compatibility in release CI.

## [0.3.0] - 2026-12-28

### Added

- Add `shared-agent-memory quickstart` for 1-terminal local onboarding with automatic source detection, ephemeral in-memory trial keys, built-in local Ollama bridging, doctor check, sample cross-agent search, and copy-pasteable MCP client snippets.
- Add `shared-agent-memory serve --bridge-ollama` to expose local loopback Ollama over a private `0600` Unix socket with no external `socat` dependency.
- Add official YAML source profiles and synthetic fixtures for Cursor (`.cursor/rules/**/*.mdc` and `AGENTS.md`) and OpenCode (`~/.config/opencode/AGENTS.md` and `AGENTS.md`).
- Add a one-time interactive TTY GitHub star tip after successful `quickstart`, `doctor`, or cross-agent `search --scope all` (suppressed in CI, MCP, non-TTY, or `SAM_NO_STAR_PROMPT=1`).
- Add `docs/README.zh-CN.md`, `docs/operations.md`, and a comparison table + live explainer link in `README.md`.

## [0.2.0] - 2026-12-24

Upgrade the server first, then the collectors. Existing notes start aging at upgrade. To backfill earlier file dates, run `shared-agent-memory rebuild --dry` and then `shared-agent-memory rebuild --confirm` on each device. [Configure ranking and core files](https://github.com/aunysillyme-dev/shared-agent-memory/blob/v0.2.0/docs/api.md#ranking).

### Added

- Rank visible memories across agents by relevance and age. Each hit reports its timestamp, age penalty and adjusted distance.
- Mark core identity files exempt from aging and use explicit revisions to replace outdated notes. Set `includeSuperseded` to inspect earlier visible revisions.

### Fixed

- Preserve the first section of a note when empty frontmatter precedes a horizontal rule. Rebuild to refresh affected notes indexed by earlier versions.

## [0.1.4] - 2026-12-15

### Fixed

- Retry temporary file and directory read errors once during collection.
- Sync readable agents while preserving the saved files of an unavailable agent. A partial run exits with `PARTIAL_COLLECTION` and leaves the last successful sync time unchanged on an updated server.
- Automatically resend an agent's files when the server reports fewer files than the collector previously confirmed.

## [0.1.3] - 2026-12-13

### Fixed

- Authenticate local and remote service connections before sending credentials or memory. Ollama requires an explicitly configured trusted endpoint.
- Constrain source discovery, server queues, and stored corpus growth. Recover interrupted rebuild files and include them in verified purge.
- Honor setup flags without an explicit command and allow search options on either side of the query.
- Show selected paths in interactive setup, report unavailable server dependencies in doctor, and allow uninstall after the state directory is removed.
- Preserve the original backup when retrying an interrupted purge.
- Respect explicit source overrides, limit glob traversal to matching paths, and keep Unicode characters intact across chunks. Rebuild to refresh text indexed by earlier versions.
- Return empty searches without embedding, and update local fingerprints after a rebuild.
- Declare the SQLite-compatible Node versions and test the minimum Node 22 release.
- Retry release dispatch for a tag already created by the same workflow commit.
- Document recovery from stale collector and server locks.

## [0.1.2] - 2026-12-05

### Added

- Releases publish from GitHub Actions with npm provenance.
- Interactive explainer page at `docs/explainer.html`.
- README in the aunysillyme.dev design: wordmark, numbered section headings, dividers and dark badges.
- `CREDITS.md`, a "For agents" line, and one description shared by npm, llms.txt and GitHub.

### Fixed

- The repo floor test checks that package.json, the CLI version and the changelog agree, in place of a fixed version.

## [0.1.1] - 2026-12-05

Tagged but not published: a test pinned the old version number. 0.1.2 carries these changes.

## [0.1.0] - 2026-12-03

### Added

- Profile-based local memory collection.
- Secret screening, SQLite vector storage and MCP search.
- Generated step docs, setup, doctor and manifest-based uninstall.
