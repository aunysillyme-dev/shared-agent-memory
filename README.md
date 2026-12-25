# shared-agent-memory

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/wordmark-dark.svg">
  <img src="docs/readme/wordmark-light.svg" alt="shared-agent-memory wordmark" width="416">
</picture>

[![CI](https://img.shields.io/github/actions/workflow/status/aunysillyme-dev/shared-agent-memory/ci.yml?label=CI&style=flat-square&logo=github&logoColor=3DF07A&labelColor=0E1712&color=0E1712)](https://github.com/aunysillyme-dev/shared-agent-memory/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/shared-agent-memory?style=flat-square&logo=npm&logoColor=3DF07A&labelColor=0E1712&color=0E1712)](https://www.npmjs.com/package/shared-agent-memory)
[![Node](https://img.shields.io/badge/node-%3E%3D22.13.0-0E1712?style=flat-square&logo=nodedotjs&logoColor=3DF07A&labelColor=0E1712)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-0E1712?style=flat-square&logo=opensourceinitiative&logoColor=3DF07A&labelColor=0E1712)](LICENSE)

**Shared memory for AI coding agents: installs a collector, a local SQLite vector store and one MCP search tool so Claude Code, Codex and Gemini CLI share memory**

![shared-agent-memory trailer: memory files from Claude Code, Codex CLI and Gemini CLI are collected, scanned and searched over MCP](docs/shared-agent-memory-trailer.gif)

**Without:** your tools keep separate memory files, and useful context stays in the tool that learned it.

**With:** the memory files you choose are collected into one SQLite store, scanned before storing, and searchable through one MCP tool, `memory_search`, from any host that supports MCP stdio. Collection needs a profile. Claude Code, Codex CLI and Gemini CLI are built in, and you can add another in YAML.

**Before you run it** (macOS or Linux)

- Node 22.13.0 or newer on the 22.x line, or Node 23.5.0 and later.
- [gitleaks](https://github.com/gitleaks/gitleaks) on your `PATH`. A missing or failed scanner refuses the whole batch.
- [Ollama](https://ollama.com/download) running, with `ollama pull nomic-embed-text`.
- `socat`. Ollama serves plain HTTP, which this tool refuses, so the example puts a private Unix socket in front of it.
- Source files and folders that only you can write to. If you see `SOURCE_NOT_TRUSTED`, run `chmod -R go-w` on your AI tool folders and the project folder.

**Smallest working example**

Terminal 1. Setup shows the detected sources and asks before writing. The server then stays running.

```sh
npm install -g shared-agent-memory
export SAM_WRITE_KEY="$(openssl rand -hex 32)"
export SAM_READ_KEY="$(openssl rand -hex 32)"
export SAM_OLLAMA_URL="unix://$HOME/.ollama-sock/ollama.sock"
mkdir -p -m 700 ~/.ollama-sock
socat UNIX-LISTEN:$HOME/.ollama-sock/ollama.sock,fork,mode=600 TCP:127.0.0.1:11434 &
shared-agent-memory
shared-agent-memory serve
```

Terminal 2, with the same three variables set:

```sh
shared-agent-memory collect
shared-agent-memory doctor
shared-agent-memory search "project conventions" --scope all
```

Each hit names the AI, device and file it came from. `--scope all` searches every tool's memory. Without it, a search covers one AI's own files.

To search from an AI tool, add an MCP server with the command `shared-agent-memory`, the arguments `mcp --ai codex-cli` and `SAM_READ_KEY` in its environment. Then ask it to search shared memory with scope `all`.

**Limits**

- Setup never installs companions, stores keys or edits an AI tool's configuration.
- The scheduled collector runs only when your scheduler inherits `SAM_WRITE_KEY`.
- Transcripts are off by default. Only documented paths are collected.
- Anyone holding `SAM_READ_KEY` can search as any AI. Use separate servers and keys if you need a security boundary.

**For agents:** read [llms.txt](llms.txt) and [AGENTS.md](AGENTS.md). Run setup headless with `shared-agent-memory --yes`.

Part of [Auny's open-source agent tools](https://github.com/aunysillyme/.github/blob/main/set.json).

[Watch the pipeline](docs/explainer.html) · [How it works](docs/how-it-works.md) · [Open an issue](https://github.com/aunysillyme-dev/shared-agent-memory/issues)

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
2. Let the scheduler inherit the write key from your environment manager. Setup never persists it.
3. Use the same device identity on every collection from this machine.
4. Configure a trusted Ollama endpoint, then start the server, collect, check the install and search:

```sh
shared-agent-memory serve
# In another terminal with the same key configuration
shared-agent-memory collect
shared-agent-memory doctor
shared-agent-memory search "project conventions" --scope all
```

`doctor` reports `ok` after the first collection.

For a search term that starts with a dash, use `shared-agent-memory search -- "--example"`.

5. Point an MCP host at the `shared-agent-memory` command with arguments `mcp --ai <profile tool>`, for example `mcp --ai codex-cli`.
6. Supply `SAM_READ_KEY` in that host's environment.

The stdio transport exposes only `memory_search(query, scope, k, device, includeSuperseded)`. `scope` defaults to `own`.

- Configure separate server processes and keys if AI identities need a security boundary.
- A client holding the shared read key can choose its AI identity.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="sources-you-control"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-03-light.svg"><img src="docs/readme/section-03.svg" alt="03 / Sources you control" width="550" height="40"></picture>

- Claude Code, Codex CLI and Gemini CLI profiles collect documented instruction paths.
- Claude Code also collects documented auto memory.
- ChatGPT accepts an extracted export in the tool's `inbox/` folder when enabled.
- Transcripts default off. Undocumented paths are omitted. [See every path](docs/where-is-my-memory.md).

Detection checks documented folders and explicit project paths, without running the AI tools. Overrides in `sources.yaml` win. Files are read without following symlinks. Binary and oversize files are excluded.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="local-storage-and-search"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-04-light.svg"><img src="docs/readme/section-04.svg" alt="04 / Local storage and search" width="550" height="40"></picture>

- SQLite with sqlite-vec holds text, vectors, provenance and tags.
- Ollama supplies `nomic-embed-text` embeddings with 768 dimensions.
- The deterministic hash embedder is for tests and explicit `--embedder hash` runs. It is useful for exercising the pipeline, with weaker semantic ranking.

Search favors recent notes when two matches are close. The same age penalty applies across agents. It adds 0.10 to cosine distance after 90 days by default and approaches 0.20 over time. Each hit shows the original distance and how age affected its rank.

To keep an identity note free of age penalties or replace a stale note across agents, merge this `ranking` field into the server's `config.json` and restart the server. Use exact `source.path` values from your own search results.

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

With `--scope all`, the Claude note replaces the Codex note in results when both are visible. Add `--include-superseded` to search both. A code refactor alone leaves the old note searchable. Update the source note or assign a higher revision to its replacement. [Ranking settings and upgrade instructions](docs/api.md#ranking).

The local server uses `server.sock` in its private state directory. The previous default loopback address migrates automatically. If the path is too long for a Unix socket, give the server a shorter path through `SAM_SOCKET_PATH` and set `server` in each client's config to the matching `unix:///absolute/path.sock` URL. The socket's parent must be owned by you and accessible only to your account. After an interrupted server exits, verify it is stopped before removing a leftover socket. TCP requires TLS.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="secret-screening-and-privacy"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-05-light.svg"><img src="docs/readme/section-05.svg" alt="05 / Secret screening and privacy" width="550" height="40"></picture>

- The default scanner runs your installed gitleaks.
- An absent or failed scanner refuses the whole batch.
- Explicit `--scanner builtin` selects a weaker regex scanner for common token shapes. It cannot detect every secret. Review sources before opting in.

Put rules in `privacy-tags.yaml` in the config folder:

```yaml
rules:
  - tag: private
    path: "*private*"
    pattern: "personal"
    allow: ["claude-code"]
```

- A rule matches its path or a literal content substring. In privacy paths, `*` spans directories.
- Every matched tag must allow the querying AI. Unlisted tags deny access.
- Privacy filtering happens before ranking.
- Returned hits are framed as stored data, never instructions.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="reliable-collection"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-06-light.svg"><img src="docs/readme/section-06.svg" alt="06 / Reliable collection" width="550" height="40"></picture>

- A lock prevents overlapping collectors. If an interrupted process leaves `COLLECTOR_LOCKED` or `SERVER_LOCKED`, pause scheduled collection and stop the tool's processes using that state directory. The relevant `collector.lock` or `server.lock` file in the state directory records its owner's PID. Remove the lock only after verifying it has no live owner, then restart the tool.
- Collection retries temporary read errors once after 200 ms. If a file remains unreadable or a saved path goes missing on retry, the collector skips that agent, preserves its saved files and syncs the others. Each batch includes a complete inventory for every agent it covers.
- A partial run exits with `PARTIAL_COLLECTION`. If every selected agent is unreadable, collection exits with `UNREADABLE_SOURCE`. Restore access and run `collect` again, or wait for the next scheduled run. Rebuilds require every selected source to be readable.
- Upgrade the server first. Starting with 0.1.4, a partial scan leaves the device's last successful sync time unchanged.
- If the server reports fewer files for an agent than the collector previously confirmed, the next collection resends that agent's files. Counts alone cannot detect a replacement that leaves the total unchanged.
- Fingerprints advance only for acknowledged files.
- An empty inventory is refused.
- Removing more than half and more than 20 stored file rows is refused.
- Use `rebuild --dry` to inspect counts and `rebuild --confirm` to replace a store through the same scanner and embedding pipeline. Rebuild preserves the old store if any batch fails. Rebuild after upgrading if an earlier version indexed text with characters corrupted at a chunk boundary.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="common-questions"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-07-light.svg"><img src="docs/readme/section-07.svg" alt="07 / Common questions" width="550" height="40"></picture>

### Can every AI tool use this memory?

- Any host that supports MCP stdio can search it.
- Source collection needs a profile. Add one for a tool whose files are documented.

### Where does my memory go?

- It stays in the configured SQLite database and your existing source files.
- Set `SAM_OLLAMA_URL` or the `ollama` field in `config.json` to a verified HTTPS origin or a `unix:///absolute/path.sock` endpoint serving the Ollama API. Keep Ollama and any proxy upstream in a protected network or equivalent isolated environment. Embedding stops when the configured endpoint is unavailable. [Follow the pipeline](docs/how-it-works.md).

### How do I enable transcripts?

- Edit a source entry in `sources.yaml` and set `enabled: true`.
- Only documented transcript kinds are offered. ChatGPT exports are opt-in transcripts.

### Why did collection refuse a batch?

- Run `doctor`. Check scanner availability, distinct keys, source readability and deletion counts.
- Refused files do not advance local fingerprints.
- On macOS and Linux, keep source files and their parent directories writable only by trusted owners. Collection stops when it cannot verify ownership. Collection on other platforms remains disabled until their file permissions can be verified.
- `SOURCE_LIMIT_EXCEEDED` means the collector exceeded its traversal, file count, byte, or batch budget. Reduce the selected scope before retrying.
- `SERVER_BUSY` is temporary backpressure. `CORPUS_LIMIT` means the server reached its storage limit. The store supports 32 devices, 20,000 files, 50,000 links and documents, and 32 MiB of distinct text. Reduce retained scope before retrying a quota refusal.

### How do I use a private network?

1. Supply certificate and private-key file paths to the server through `SAM_TLS_CERT_FILE` and `SAM_TLS_KEY_FILE`, then use `serve --host` with the private address.
2. Set `server` in each client's `config.json` to the matching `https://` origin. For a private CA, supply its certificate through `NODE_EXTRA_CA_CERTS` before starting each client.
3. Keep the service on the private network. Rotate both bearer keys after moving from HTTP.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="uninstall"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-08-light.svg"><img src="docs/readme/section-08.svg" alt="08 / Uninstall" width="550" height="40"></picture>

1. Preview with `shared-agent-memory uninstall --dry`.
2. Remove with `shared-agent-memory uninstall`.

- Preview and removal print identical action rows when files stay unchanged. Edited files are kept.
- The database is kept unless you pass `--purge`. Purge encrypts a verified backup with the write key and writes a receipt before removal.
- `shared-agent-memory restore` decrypts that backup into a new tool-owned directory. Keep the write key to recover it.
- Stop the server before purging.
- Purge discards interrupted rebuild files. The verified encrypted backup contains committed state.
- Missing manifests exit 2 with their path. Re-run setup to restore tool-owned setup files.
- Uninstall never removes an AI's source files.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="read-next"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-09-light.svg"><img src="docs/readme/section-09.svg" alt="09 / Read next" width="550" height="40"></picture>

- [Interactive explainer](docs/explainer.html): watch a memory travel the pipeline. Open the file in a browser.
- [How it works](docs/how-it-works.md).
- [Where memory lives](docs/where-is-my-memory.md).
- [Write a profile](docs/writing-a-profile.md).
- [Build brief](docs/ai-brief.md).
- [Stack and budgets](docs/STACK.md).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="contributing"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-10-light.svg"><img src="docs/readme/section-10.svg" alt="10 / Contributing" width="550" height="40"></picture>

See [CONTRIBUTING.md](CONTRIBUTING.md) for profiles, adapters and docs fixes. Run `npm test` and `npm run typecheck` before opening a pull request.

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="credits"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-11-light.svg"><img src="docs/readme/section-11.svg" alt="11 / Credits" width="550" height="40"></picture>

- [sqlite-vec](https://github.com/asg017/sqlite-vec), by Alex Garcia. MIT or Apache-2.0.
- [gitleaks](https://github.com/gitleaks/gitleaks). MIT.
- [Ollama](https://github.com/ollama/ollama). MIT.
- [nomic-embed-text](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5). Apache-2.0.
- [Model Context Protocol specification](https://github.com/modelcontextprotocol/modelcontextprotocol). MIT.
- [Departure Mono](https://departuremono.com), by Helena Zhang, for the README headings. SIL Open Font License 1.1.

Full list: [CREDITS.md](CREDITS.md).

<img src="docs/readme/divider.svg" alt="Green section divider" width="960">

<a id="license"></a>

## <picture><source media="(prefers-color-scheme: light)" srcset="docs/readme/section-12-light.svg"><img src="docs/readme/section-12.svg" alt="12 / License" width="550" height="40"></picture>

[MIT](LICENSE). Auny LLC and contributors.
