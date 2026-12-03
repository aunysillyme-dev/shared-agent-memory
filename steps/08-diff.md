# 8. Diff

Find files changed since acknowledgment.

- Group: collector.
- Input: Current and saved fingerprints.
- Output: Changed files.
- Rules: Do not advance fingerprints before acknowledgment.
- Failure: Treat missing state as a first run.
- Module: [src/collector/08-diff.js](../src/collector/08-diff.js).
