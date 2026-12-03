# 4. Read

Read source files without modifying them.

- Group: collector.
- Input: Selected paths.
- Output: Capped text file records.
- Rules: Skip binaries and symlinks; abort on unreadable inputs.
- Failure: Preserve state and do not send an inventory.
- Module: [src/collector/04-read.js](../src/collector/04-read.js).
