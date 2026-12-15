# 9. Inventory

Build a full inventory for each successfully scanned AI.

- Group: collector.
- Input: Readable selected sources.
- Output: Per-AI file paths.
- Rules: Include unchanged files. Omit unreadable AIs entirely to preserve their saved files.
- Failure: Send nothing if a partial scan has no readable files.
- Module: [src/collector/09-inventory.js](../src/collector/09-inventory.js).
