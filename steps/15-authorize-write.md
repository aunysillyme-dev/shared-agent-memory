# 15. Authorize write

Check the write key.

- Group: server.
- Input: Bearer header and configured key.
- Output: Authorized write request.
- Rules: Use timing-safe comparison; require distinct read and write keys.
- Failure: Return unauthorized.
- Module: [src/server/15-authorize-write.js](../src/server/15-authorize-write.js).
