# 19. Dedupe

Dedupe exact chunk copies.

- Group: server.
- Input: Clean chunks.
- Output: Content hashes and unique texts.
- Rules: Use exact SHA-256 identity.
- Failure: Abort before transaction.
- Module: [src/server/19-dedupe.js](../src/server/19-dedupe.js).
