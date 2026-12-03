# 17. Scan

Scan every chunk and path for secrets.

- Group: server.
- Input: Validated batch and scanner.
- Output: Clean batch.
- Rules: Unavailable scanner refuses all writes; a finding refuses the whole batch.
- Failure: Return a safe scanner or secret error.
- Module: [src/server/17-scan.js](../src/server/17-scan.js).
