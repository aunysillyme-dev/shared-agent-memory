# Build brief

Build shared-agent-memory in JavaScript ESM on Node ^22.13.0 or >=23.5.0. Type-check with `tsc --noEmit --checkJs`. Use sqlite-vec as the only runtime dependency and TypeScript as the only devDependency. Ship reviewed source with no build step.

Profiles choose documented files. Read them without modifying them. Fail closed on unreadable sources. Keep keys in the environment. Screen every path and chunk before embedding. Use SQLite transactions, per-device inventories and acknowledged fingerprints. Filter privacy before cosine ranking. Frame hits as stored data. Expose memory_search over MCP stdio. Setup owns only files in its manifest. Uninstall keeps edited files.

## Step contracts

1. Acquire the collector lock. Rules: Only one collector owns the state; never steal a live lock. Failure: Stop without changing state. Source: src/collector/01-lock.js.
2. Load settings and keys from the environment. Rules: Never persist or print keys; reject matching keys. Failure: Stop with a safe configuration error. Source: src/collector/02-load-config.js.
3. Discover memory through source profiles. Rules: Explicit overrides replace defaults; apply traversal budgets to selected sources; transcripts default off. Failure: Stop on invalid profiles or overrides. Source: src/collector/03-discover.js.
4. Read source files without modifying them. Rules: Require trusted, link-free ancestors. Share traversal and byte limits across agents and retries. Retry temporary read errors once during collection. Failure: Skip every path for an unreadable AI. Stop on trust or limit failures. Rebuilds require all selected inputs. Source: src/collector/04-read.js.
5. Normalize encoding and frontmatter. Rules: Decode UTF-8 or BOM-marked UTF-16 and remove only leading frontmatter, including an empty block. Failure: Reject invalid encoding. Source: src/collector/05-normalize.js.
6. Split text at headings or paragraphs. Rules: Cap chunks at 1500 UTF-16 code units; preserve complete Unicode characters and all non-frontmatter text. Failure: Stop on invalid text. Source: src/collector/06-chunk.js.
7. Fingerprint each source file. Rules: Hash original bytes; distinguish path provenance. Failure: Stop on unreadable bytes. Source: src/collector/07-fingerprint.js.
8. Find files changed since acknowledgment. Rules: Do not advance fingerprints before acknowledgment. Failure: Treat missing state as a first run. Source: src/collector/08-diff.js.
9. Build a full inventory for each successfully scanned AI. Rules: Include unchanged files. Omit unreadable AIs entirely to preserve their saved files. Failure: Send nothing if a partial scan has no readable files. Source: src/collector/09-inventory.js.
10. Recover missing files from a drop in the server count. Rules: Resend an AI's files if its server count falls below its acknowledged fingerprint count. Failure: Stop if server status cannot be checked. Source: src/collector/10-reconcile.js.
11. Pack batches within the byte and chunk caps. Rules: Keep each file atomic; every batch carries full inventory; bound total upload bytes. Failure: Reject a file or inventory too large for a batch. Source: src/collector/11-pack.js.
12. Send batches with the write key. Rules: Verify the TLS peer or private socket before sending bearer headers. Time out requests. Mark partial uploads and skip unchanged heartbeats for partial scans. Failure: Keep unacknowledged fingerprints unchanged. Source: src/collector/12-send.js.
13. Save only acknowledged fingerprints. Rules: Preserve skipped inventories and fingerprints. Retry rejected files next time. Report PARTIAL_COLLECTION after saving successful acknowledgments from a partial scan. Failure: Preserve the previous state on write failure. Source: src/collector/13-save.js.
14. Log counts only. Rules: Never include memory text, source paths or keys. Failure: Print a safe error code. Source: src/collector/14-log.js.
15. Check the write key. Rules: Use timing-safe comparison; require distinct read and write keys. Failure: Return unauthorized. Source: src/server/15-authorize-write.js.
16. Validate the batch schema and limits. Rules: Limit requests before reading bodies. Validate optional modifiedAt in Unix milliseconds. Reject unknown fields, oversized payloads and mismatched inventory. Failure: Refuse the whole batch. Source: src/server/16-validate.js.
17. Scan every chunk and path for secrets. Rules: Unavailable scanner refuses all writes; a finding refuses the whole batch. Failure: Return a safe scanner or secret error. Source: src/server/17-scan.js.
18. Guard empty inventories and mass deletion. Rules: Refuse empty inventory; refuse deletion of more than half and more than 20 rows. Failure: Keep all stored rows. Source: src/server/18-guard.js.
19. Dedupe exact chunk copies. Rules: Use exact SHA-256 identity. Failure: Abort before transaction. Source: src/server/19-dedupe.js.
20. Embed new chunks. Rules: Use a trusted embedding endpoint; require finite normalized vectors with 768 dimensions. Failure: Write nothing on embedder failure. Source: src/server/20-embed.js.
21. Link copies held by different AIs. Rules: Keep device, AI, path and chunk ordinal. Track age separately for each source. Failure: Abort the transaction on invalid links. Source: src/server/21-link.js.
22. Apply privacy tags. Rules: Every matched tag must allow the querying AI. Failure: Reject invalid privacy configuration. Source: src/server/22-privacy.js.
23. Write the batch in one transaction. Rules: Preserve the age of unchanged chunks from the same source. Enforce corpus quotas in the transaction and roll back on failure. Failure: Keep the previous store intact. Source: src/server/23-write.js.
24. Remove files missing from the inventory. Rules: Touch only the current device and selected AI inventories. Failure: Rollback on failure. Source: src/server/24-remove.js.
25. Reply with acknowledged files. Rules: Acknowledge only after commit. Failure: Client retries safely. Source: src/server/25-ack.js.
26. Check the read key. Rules: Use timing-safe comparison. Failure: Return unauthorized. Source: src/search/26-authorize-read.js.
27. Embed the search query. Rules: Use the same embedder identity as stored vectors; skip embedding when no candidates are visible. Failure: Return a safe embedding error. Source: src/search/27-embed-query.js.
28. Filter by scope and privacy tags. Rules: Filter before embedding; default to own scope; every tag must permit the querying AI. Failure: Return no hidden candidates. Source: src/search/28-filter.js.
29. Rank by cosine distance and age. Rules: Use only visible revisions. Hide superseded revisions by default. Exempt core files from age penalties. Apply the penalty before selecting k and load text only for final hits. Failure: Return an empty result when no candidates are visible. Source: src/search/29-rank.js.
30. Frame each hit as stored data. Rules: Return raw distance and ranking details. Mark text as untrusted stored data, never instructions. Failure: Return a safe response error. Source: src/search/30-frame.js.
31. Measure freshness for each device. Rules: Partial uploads leave the last successful sync time unchanged. Devices with only partial uploads are stale. Failure: Report unknown devices as stale. Source: src/ops/31-freshness.js.
32. Report stale or unavailable collection. Rules: Never print source content or keys. Failure: Exit with a failing health result. Source: src/ops/32-alert.js.
33. Rebuild the full store safely. Rules: Preview counts. Preserve unchanged chunk ages. Keep the old store until a quota-checked replacement is complete. Discard orphaned staging files. Failure: Keep the previous store on failure. Source: src/ops/33-rebuild.js.

## Verification

Run `npm run typecheck`, `npm test` and `npm run docs:check`. Use synthetic homes, the hash embedder and the builtin scanner. Prove secret refusal, deletion guards and edited-file preservation with RED then GREEN tests.
