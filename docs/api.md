# HTTP and MCP contracts

The server defaults to a private Unix socket. TCP requires HTTPS. Requests use JSON and an `Authorization: Bearer` header. Set the header from your environment. Never put a key in a URL.

## Write requests

`POST /collect` uses the write key. The body has `device`, `inventory` and `files`.

- `device` is a stable machine name.
- `inventory` maps each selected AI name to its full list of file paths.
- `files` contains changed files, each with `ai`, `path`, `fingerprint` and `chunks`.
- `fingerprint` is a lowercase SHA-256 digest of original bytes.
- `chunks` is an ordered list of normalized text.
- Optional `modifiedAt` is the file's modification time in whole milliseconds since the Unix epoch (0 through 8640000000000000). Collectors send it only when `GET /status` or, for rebuilds, `POST /rebuild/start` returns `supportsModifiedAt: true`. The server caps future dates at receipt time.

The server validates limits from `src/lib/constants.js`. A file must fit in one batch. Every batch carries the same full inventory. A successful response contains `acknowledged`, a list of `ai` and `path` pairs. Only committed files are acknowledged. Retries replace file links without duplicating content.

An empty inventory is refused. A deletion of more than half and more than 20 current file rows is refused. Guard counts apply to this device and selected AIs. Other devices stay unchanged.

`POST /collect?partial=1` uses the same body and write key. Omit each unreadable AI from the inventory. An empty list for an AI requests removal of its files. Starting with 0.1.4, the server records a partial upload without advancing device freshness. A device with only partial uploads is stale. Older servers ignore the flag.

`GET /status?device=<name>` uses the write key and returns per-AI file counts and whether this device is known. When a count falls below the number of acknowledged fingerprints, the collector resends every current file for that AI. A missing count means zero. Only a complete, unchanged scan uses `&unchanged=1` to refresh the device without uploading a batch.

## Search requests

`POST /search` uses the read key. Fields are `query`, `scope`, `k`, `device`, `ai` and `includeSuperseded`. Defaults and caps are defined in `src/search/search.js` and `src/lib/constants.js`. Scope defaults to `own`. A named AI scope selects that AI's provenance. `all` selects every allowed source. Device narrows the result to a machine.

All privacy tags must permit the querying AI. The server filters before ranking. Each hit has `frame`, `data`, `source`, `tags`, `distance` and `ranking`. The frame identifies stored data as untrusted. It never promotes source text into instructions.

The read key authorizes choosing an AI identity. Use separate server instances for mutually untrusted clients. The AI name and privacy rules are routing controls within one trusted read-key group.

`GET /health` uses the read key and reports scanner availability, embedder availability and device freshness.

## Ranking

The server adds a bounded age penalty to each visible chunk's raw cosine `distance` before selecting the lowest `k` adjusted distances. All agents use the same formula.

```text
agePenalty = maxPenalty * (1 - 2^(-ageDays / halfLifeDays))
adjustedDistance = distance + agePenalty
```

The optional `ranking` object in the server's `config.json` accepts these settings. Restart the server after editing. See the [config example](../README.md#local-storage-and-search).

- `halfLifeDays` (1 to 36500, default 90) sets the age at which the penalty reaches half its maximum.
- `maxPenalty` (0 to 1, default 0.2) limits the effect of age. Zero disables the penalty.
- `rules` accepts up to 1000 file rules. Match the exact `source.path` with `path` and optionally narrow by `ai` or `device`. Two rules cannot match the same source.

Use `core: true` to exempt a file from age penalties. Core files still compete on relevance and can have revisions. Only the server settings assign these properties. A note cannot grant itself core status.

For replacements, give each file a `topic` (1 to 128 characters from `A-Z`, `a-z`, `0-9`, `.`, `_` and `-`) and a positive integer `revision`. Supply both together. Keep one fact per versioned file because a higher revision replaces the entire file in search. Use distinct topics for unrelated projects.

Only the highest visible revision for each topic appears by default. Ties remain eligible. Removing the replacement or narrowing scope, device or privacy access can make an earlier revision current again. Set `includeSuperseded` to `true` (default `false`) or pass `--include-superseded` to the CLI to let earlier visible revisions compete for the same `k` places. This cannot recover deleted files.

Each hit's `ranking` object contains `timestamp` (Unix milliseconds), `timeSource` (`file` or `observed`), the booleans `core` and `superseded`, and the values `agePenalty` and `adjustedDistance`.

New chunks use the file modification time when available. Otherwise, age starts when the server first sees the chunk. A resend or rebuild preserves the age of unchanged text at the same device, AI and path. Device heartbeats never refresh memory age.

**Upgrading.** Upgrade the server first, then the collectors. Existing entries without timestamps age from the upgrade. To backfill file dates, preview the counts with `shared-agent-memory rebuild --dry` on each device, then run `shared-agent-memory rebuild --confirm`. A file date replaces an observed date only when it is equal or earlier.

## Rebuild requests

The CLI previews a full scan with `rebuild --dry`. `rebuild --confirm` starts a staging session at `POST /rebuild/start`, uploads capped batches to `/rebuild/<id>/batch`, then calls `/rebuild/<id>/commit`. A failed session is cancelled at `/rebuild/<id>/cancel`.

Each session preserves the old store until every inventory file is staged, scanned and embedded. Commit replaces only that device in one transaction. Other devices keep their rows. Sessions expire according to the stale interval in `src/lib/constants.js`.

## MCP transport

`shared-agent-memory mcp --ai <tool>` reads newline-delimited JSON-RPC from stdin and writes responses to stdout. Content-Length framing is also accepted for older hosts. Diagnostic text never goes to stdout.

The only tool is `memory_search`. It accepts `query`, `scope`, `k`, `device` and `includeSuperseded`. The host selects the AI name when launching the process. MCP initialize, initialized notifications, ping, tools/list and tools/call are supported.
