# 4. Read

Read source files without modifying them.

- Group: collector.
- Input: Selected paths.
- Output: Capped text file records with file modification times when available.
- Rules: Require trusted, link-free ancestors. Share traversal and byte limits across agents and retries. Retry temporary read errors once during collection.
- Failure: Skip every path for an unreadable AI. Stop on trust or limit failures. Rebuilds require all selected inputs.
- Module: [src/collector/04-read.js](../src/collector/04-read.js).
