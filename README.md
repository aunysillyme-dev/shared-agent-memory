<p align="center"><b>English</b> | <a href="docs/README.zh-CN.md">简体中文</a></p>

# shared-agent-memory

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/wordmark-dark.svg">
  <img src="docs/readme/wordmark-light.svg" alt="shared-agent-memory wordmark" width="416">
</picture>

[![CI](https://img.shields.io/github/actions/workflow/status/aunysillyme-dev/shared-agent-memory/ci.yml?label=CI&style=flat-square&logo=github&logoColor=3DF07A&labelColor=0E1712&color=0E1712)](https://github.com/aunysillyme-dev/shared-agent-memory/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/shared-agent-memory?style=flat-square&logo=npm&logoColor=3DF07A&labelColor=0E1712&color=0E1712)](https://www.npmjs.com/package/shared-agent-memory)
[![Node](https://img.shields.io/badge/node-%3E%3D22.13.0-0E1712?style=flat-square&logo=nodedotjs&logoColor=3DF07A&labelColor=0E1712)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-0E1712?style=flat-square&logo=opensourceinitiative&logoColor=3DF07A&labelColor=0E1712)](LICENSE)

**Shared memory for AI coding agents: local, secret-scanned SQLite vector store and MCP search shared across Claude Code, Codex, Cursor, Gemini CLI and OpenCode**

![shared-agent-memory trailer: memory files from Claude Code, Codex CLI and Gemini CLI are collected, scanned and searched over MCP](docs/shared-agent-memory-trailer.gif)

[Interactive pipeline explainer](https://aunysillyme.dev/projects/shared-agent-memory/explainer/) · [How it works](docs/how-it-works.md) · [Where memory lives](docs/where-is-my-memory.md) · [Operations guide](docs/operations.md)

**Why I built this:** I use Claude Code, Codex CLI, Cursor, Gemini CLI and OpenCode on the same projects, and kept re-explaining my conventions every time I switched tools. So I built one local, secret-scanned SQLite memory store they all search through a single MCP tool, `memory_search`, with no cloud and no account.

| Capability | shared-agent-memory | Cloud memory (Mem0 / Zep) | Built-in per-tool memory | Manual `CLAUDE.md` copy-paste |
| --- | --- | --- | --- | --- |
| **100% local, zero accounts** | Yes (SQLite + `sqlite-vec`) | Cloud + API key | Varies | Yes |
| **Cross-agent search** | Claude Code, Codex, Cursor, Gemini CLI, OpenCode | Per-tool SDK setup | Siloed per tool | Drifts fast |
| **Secret screening before storage** | Built-in (`gitleaks` fail-closed) | Manual setup | None | None |
| **Age decay, core files & revisions** | Built-in per-agent ranking | Basic similarity | Flat full-file load | Flat full-file load |
| **Single-tool MCP server** | `memory_search` over stdio | Multi-tool API | Closed | Manual |

### 60-second quickstart (1 terminal, no `socat`)

Requires Node 22.13.0+ (on the 22.x line) or Node 23.5.0+ on macOS or Linux:

```sh
npm install -g shared-agent-memory
shared-agent-memory quickstart
```

`quickstart` detects your existing Claude Code, Codex CLI, Cursor, Gemini CLI and OpenCode files, runs secret screening (`gitleaks` when installed, or built-in patterns for a quick local trial), automatically bridges local Ollama over a private `0600` Unix socket (no `socat` needed), collects, verifies with `doctor`, runs a sample cross-agent search, and prints copy-pasteable MCP registration commands.

### Persistent local server (with `gitleaks` + Ollama, no `socat`)

Install [gitleaks](https://github.com/gitleaks/gitleaks) and [Ollama](https://ollama.com/download) (`ollama pull nomic-embed-text`), then run:

```sh
export SAM_WRITE_KEY="$(openssl rand -hex 32)"
export SAM_READ_KEY="$(openssl rand -hex 32)"
shared-agent-memory
shared-agent-memory serve --bridge-ollama
```

In another terminal (with the same two keys set):

```sh
shared-agent-memory collect
shared-agent-memory doctor
shared-agent-memory search "project conventions" --scope all
```

Each hit names the AI, device and file it came from. `--scope all` searches every tool's memory.

### Connect your AI tool (MCP)

```sh
# Claude Code
claude mcp add shared-agent-memory -e SAM_READ_KEY="$SAM_READ_KEY" -- shared-agent-memory mcp --ai claude-code

# Codex CLI
codex mcp add shared-agent-memory --env SAM_READ_KEY="$SAM_READ_KEY" -- shared-agent-memory mcp --ai codex-cli
```

For Cursor, Gemini CLI or OpenCode, register a stdio MCP server with command `shared-agent-memory`, args `["mcp", "--ai", "<tool>"]`, and `SAM_READ_KEY` in its environment.

**Security boundaries:** Setup never installs companions, stores keys on disk, or modifies an AI tool's own files. Transcripts stay off by default. Anyone holding `SAM_READ_KEY` can search as any AI; run separate servers and keys if you need isolation between AIs.

**For agents:** read [llms.txt](llms.txt) and [AGENTS.md](AGENTS.md). Run setup headless with `shared-agent-memory --yes`.

Part of [Auny's open-source agent tools](https://github.com/aunysillyme/.github/blob/main/set.json).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="what-it-sets-up"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-01-light.svg"><img src="docs/readme/section-01.svg" alt="01 / What it sets up" width="550" height="40"></picture>

| Item | Location | Purpose |
| --- | --- | --- |
| Source config | `~/.config/shared-agent-memory/sources.yaml` | Selected paths and kinds |
| Settings | `~/.config/shared-agent-memory/config.json` | Server address and device |
| State and database | `~/.local/state/shared-agent-memory/` | Acknowledged fingerprints and SQLite |
| Scheduler | Tool-owned launchd or systemd user entry | Collect every 3 hours with catch-up |
| Manifest | Config folder | Hashes of files setup wrote |

`XDG_CONFIG_HOME` and `XDG_STATE_HOME` override those roots. Other platforms print a cron line.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="after-you-install"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-02-light.svg"><img src="docs/readme/section-02.svg" alt="02 / After you install" width="550" height="40"></picture>

1. Supply distinct `SAM_WRITE_KEY` and `SAM_READ_KEY` through your environment. Keys stay out of files, logs and URLs.
2. Let the scheduler inherit `SAM_WRITE_KEY` from your environment manager. Setup never persists it.
3. Start the server with `--bridge-ollama` (or set `SAM_OLLAMA_URL` to a verified `https://` origin or `unix://` socket), then collect, verify and search:

```sh
shared-agent-memory serve --bridge-ollama
# In another terminal with the same key configuration
shared-agent-memory collect
shared-agent-memory doctor
shared-agent-memory search "project conventions" --scope all
```

`doctor` reports `ok` after the first collection. For a search term starting with a dash, use `shared-agent-memory search -- "--example"`.

4. Point any MCP stdio host at `shared-agent-memory mcp --ai <tool>` with `SAM_READ_KEY` in its environment. The stdio transport exposes only `memory_search(query, scope, k, device, includeSuperseded)` (`scope` defaults to `own`).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="sources-you-control"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-03-light.svg"><img src="docs/readme/section-03.svg" alt="03 / Sources you control" width="550" height="40"></picture>

- Built-in YAML profiles cover **Claude Code**, **Codex CLI**, **Cursor** (`.cursor/rules/**/*.mdc` and `AGENTS.md`), **Gemini CLI**, **OpenCode** (`~/.config/opencode/AGENTS.md` and `AGENTS.md`), and opt-in **ChatGPT** exports (`inbox/`).
- Claude Code also collects documented auto memory (`~/.claude/projects/*/memory/**/*.md`).
- Transcripts default off. Undocumented paths are omitted. [See every path](docs/where-is-my-memory.md) or [add a profile in YAML](docs/writing-a-profile.md).

Detection checks documented folders and explicit project paths without running the AI tools. Overrides in `sources.yaml` win. Files are read without following symlinks, and binary or oversize files are excluded.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="local-storage-and-search"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-04-light.svg"><img src="docs/readme/section-04.svg" alt="04 / Local storage and search" width="550" height="40"></picture>

- SQLite with `sqlite-vec` holds text, 768-dim Ollama (`nomic-embed-text`) vectors, provenance and tags.
- Explicit `--embedder hash` exercises the full pipeline without Ollama, with weaker semantic ranking.
- Search favors recent notes when two matches are close (adding 0.10 to cosine distance after 90 days by default, approaching 0.20 over time). Each hit reports its original distance and age penalty.

To exempt an identity file from age penalties or supersede a stale note across agents, add a `ranking` block in `config.json` and restart the server:

```json
{
  "ranking": {
    "rules": [
      {"path": "/notes/identity.md", "core": true},
      {"path": "/notes/old-loader.md", "ai": "codex-cli", "topic": "app.loader", "revision": 1},
      {"path": "/notes/new-loader.md", "ai": "claude-code", "topic": "app.loader", "revision": 2}
    ]
  }
}
```

With `--scope all`, the higher revision replaces the older note (pass `--include-superseded` to see both). [Ranking settings and API details](docs/api.md#ranking).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="secret-screening-and-privacy"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-05-light.svg"><img src="docs/readme/section-05.svg" alt="05 / Secret screening and privacy" width="550" height="40"></picture>

- The default scanner runs your installed `gitleaks` and refuses the whole batch on any hit or unavailable scanner.
- Explicit `--scanner builtin` runs a lightweight regex check for common token shapes during local trials.

Put per-agent access rules in `privacy-tags.yaml` in the config folder:

```yaml
rules:
  - tag: private
    path: "*private*"
    pattern: "personal"
    allow: ["claude-code"]
```

Privacy filtering runs before vector ranking, and returned hits are framed as stored data, never instructions.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="reliable-collection"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-06-light.svg"><img src="docs/readme/section-06.svg" alt="06 / Reliable collection" width="550" height="40"></picture>

- File locks prevent overlapping runs; temporary read errors retry once after 200 ms, and partial runs preserve previously indexed agents.
- Empty inventories and unexpected mass deletions (>50% and >20 files) are refused atomically.
- Use `rebuild --dry` and `rebuild --confirm` to re-index safely while preserving the previous store on any error.
- See [docs/operations.md](docs/operations.md) for lock PID recovery, storage quotas, Unix socket paths (`SAM_SOCKET_PATH`), and private-network TLS setup.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="common-questions"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-07-light.svg"><img src="docs/readme/section-07.svg" alt="07 / Common questions" width="550" height="40"></picture>

### Can every AI tool use this memory?

Any host that supports MCP stdio can search it. Source collection works for Claude Code, Codex CLI, Cursor, Gemini CLI, OpenCode, and ChatGPT exports out of the box, or any tool you add as a YAML profile.

### Where does my memory go?

It stays in your local SQLite database and existing source files. Ollama embeddings travel over the built-in private `0600` Unix socket (`serve --bridge-ollama`) or your configured HTTPS / Unix endpoint. [Follow the pipeline](docs/how-it-works.md).

### How do I enable transcripts or add another tool?

Edit `sources.yaml` to set `enabled: true` on documented transcript entries (such as ChatGPT exports in `inbox/`). To add a new tool, follow [docs/writing-a-profile.md](docs/writing-a-profile.md) or open a request in [GitHub Discussions](https://github.com/aunysillyme-dev/shared-agent-memory/discussions).

### Why did collection refuse a batch?

Run `shared-agent-memory doctor`. Common causes are an unavailable scanner, duplicate read/write keys, group-writable source folders (`chmod -R go-w` for `SOURCE_NOT_TRUSTED`), or a mass-delete guard. Full error codes live in [docs/operations.md](docs/operations.md).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="uninstall"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-08-light.svg"><img src="docs/readme/section-08.svg" alt="08 / Uninstall" width="550" height="40"></picture>

1. Preview with `shared-agent-memory uninstall --dry`.
2. Remove with `shared-agent-memory uninstall` (edited files are kept; source AI folders are never touched).
3. Pass `--purge` (after stopping the server) to remove the database after writing an encrypted, verified backup you can recover with `shared-agent-memory restore`.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="read-next"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-09-light.svg"><img src="docs/readme/section-09.svg" alt="09 / Read next" width="550" height="40"></picture>

- [Interactive explainer](https://aunysillyme.dev/projects/shared-agent-memory/explainer/) ([offline HTML](docs/explainer.html)): watch a memory travel the pipeline.
- [How it works](docs/how-it-works.md).
- [Where memory lives](docs/where-is-my-memory.md).
- [Operations and troubleshooting](docs/operations.md).
- [Write a profile](docs/writing-a-profile.md).
- [Build brief](docs/ai-brief.md) and [Stack and budgets](docs/STACK.md).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="contributing"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-10-light.svg"><img src="docs/readme/section-10.svg" alt="10 / Contributing" width="550" height="40"></picture>

See [CONTRIBUTING.md](CONTRIBUTING.md) for profiles, adapters and docs fixes. Run `npm test`, `npm run typecheck` and `npm run docs:check` before opening a pull request.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="credits"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-11-light.svg"><img src="docs/readme/section-11.svg" alt="11 / Credits" width="550" height="40"></picture>

- [sqlite-vec](https://github.com/asg017/sqlite-vec), by Alex Garcia. MIT or Apache-2.0.
- [gitleaks](https://github.com/gitleaks/gitleaks). MIT.
- [Ollama](https://ollama.com/download). MIT.
- [nomic-embed-text](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5). Apache-2.0.
- [Model Context Protocol specification](https://github.com/modelcontextprotocol/modelcontextprotocol). MIT.
- [Departure Mono](https://departuremono.com), by Helena Zhang, for the README headings. SIL Open Font License 1.1.

Full list: [CREDITS.md](CREDITS.md).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="license"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-12-light.svg"><img src="docs/readme/section-12.svg" alt="12 / License" width="550" height="40"></picture>

[MIT](LICENSE). Auny LLC and contributors.
