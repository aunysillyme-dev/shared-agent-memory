# 11. Pack

Pack batches within the byte and chunk caps.

- Group: collector.
- Input: Changed files and full inventory.
- Output: Complete-file batches.
- Rules: Keep each file atomic; every batch carries full inventory; bound total upload bytes.
- Failure: Reject a file or inventory too large for a batch.
- Module: [src/collector/11-pack.js](../src/collector/11-pack.js).
