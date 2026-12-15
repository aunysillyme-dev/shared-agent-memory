# 13. Save

Save only acknowledged fingerprints.

- Group: collector.
- Input: Acknowledgments and previous state.
- Output: Atomic state file.
- Rules: Preserve skipped inventories and fingerprints. Retry rejected files next time. Report PARTIAL_COLLECTION after saving successful acknowledgments from a partial scan.
- Failure: Preserve the previous state on write failure.
- Module: [src/collector/13-save.js](../src/collector/13-save.js).
