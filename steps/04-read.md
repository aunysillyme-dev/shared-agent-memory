# 4. Read

Read source files without modifying them.

- Group: collector.
- Input: Selected paths.
- Output: Capped text file records.
- Rules: Require trusted, link-free ancestors; bound traversal and read bytes; abort on untrusted or unreadable inputs.
- Failure: Preserve state and do not send an inventory.
- Module: [src/collector/04-read.js](../src/collector/04-read.js).
