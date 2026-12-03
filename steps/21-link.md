# 21. Link

Link copies held by different AIs.

- Group: server.
- Input: Content hashes and file provenance.
- Output: Provenance links.
- Rules: Keep device, AI, path and chunk ordinal.
- Failure: Abort the transaction on invalid links.
- Module: [src/server/21-link.js](../src/server/21-link.js).
