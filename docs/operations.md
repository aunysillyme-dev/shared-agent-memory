# Operations and troubleshooting

Reference notes for lock recovery, partial collections, storage limits, socket paths, and private-network TLS.

## Locks and interrupted processes

- A lock prevents overlapping collectors or servers (`COLLECTOR_LOCKED` or `SERVER_LOCKED`).
- Pause scheduled collection and stop any running `shared-agent-memory` process using that state directory.
- Inspect `collector.lock` or `server.lock` in the state directory for the owner PID. Remove the lock only after verifying no live process owns it, then restart.

## Partial collections and retries

- Collection retries temporary file or directory read errors once after 200 ms.
- If a file remains unreadable or a saved path goes missing on retry, the collector skips that agent, preserves its saved files, and syncs the other agents.
- A partial run exits with `PARTIAL_COLLECTION`. If every selected agent is unreadable, collection exits with `UNREADABLE_SOURCE`.
- Upgrade the server first. Starting with 0.1.4, a partial scan leaves the device's last successful sync time unchanged.
- If the server reports fewer files for an agent than the collector previously confirmed, the next collection resends that agent's files.
- Fingerprints advance only for acknowledged files. An empty inventory is refused (`EMPTY_INVENTORY`), and removing more than half and more than 20 stored file rows is refused (`MASS_DELETE_REFUSED`).

## Rebuilding the store

- Preview with `shared-agent-memory rebuild --dry` and execute with `shared-agent-memory rebuild --confirm`.
- Rebuild runs every source through the same scanner and embedding pipeline and preserves the previous store if any batch fails.
- Rebuilds require every selected source to be readable.

## Quotas and source trust

- On macOS and Linux, keep source files and their parent directories writable only by trusted owners (`chmod -R go-w` if you see `SOURCE_NOT_TRUSTED`).
- `SOURCE_LIMIT_EXCEEDED`: the collector exceeded its traversal depth, file count, byte, or batch budget. Narrow the selected scope in `sources.yaml` before retrying.
- `SERVER_BUSY`: temporary backpressure. Retry after a short wait.
- `CORPUS_LIMIT`: the store supports up to 32 devices, 20,000 files, 50,000 links and documents, and 32 MiB of distinct text.

## Unix sockets and private-network TLS

- The local server listens on `server.sock` in its private state directory (earlier loopback addresses migrate automatically).
- If the path exceeds the Unix socket length limit (103 bytes), set `SAM_SOCKET_PATH` to a shorter path inside a `0700` directory you own and set `server` in each client's `config.json` to the matching `unix:///absolute/path.sock` URL.
- For a private network over TCP (TLS is required):
  1. Supply certificate and private-key paths via `SAM_TLS_CERT_FILE` and `SAM_TLS_KEY_FILE`, then run `shared-agent-memory serve --host <private-ip>`.
  2. Set `server` in each client's `config.json` to the matching `https://` origin. For a private CA, pass its certificate through `NODE_EXTRA_CA_CERTS`.
  3. Keep the service on the private network and rotate both bearer keys after migrating from a local socket.
