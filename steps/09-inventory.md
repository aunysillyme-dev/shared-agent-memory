# 9. Inventory

Build the full inventory for every AI.

- Group: collector.
- Input: Readable selected sources.
- Output: Per-AI file paths.
- Rules: Include unchanged files; never infer deletion from a read failure.
- Failure: Refuse an incomplete inventory.
- Module: [src/collector/09-inventory.js](../src/collector/09-inventory.js).
