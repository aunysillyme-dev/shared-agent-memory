# 13. Save

Save only acknowledged fingerprints.

- Group: collector.
- Input: Acknowledgments and previous state.
- Output: Atomic state file.
- Rules: A rejected file must retry next time.
- Failure: Preserve the previous state on write failure.
- Module: [src/collector/13-save.js](../src/collector/13-save.js).
