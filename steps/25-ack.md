# 25. Ack

Reply with acknowledged files.

- Group: server.
- Input: Committed batch.
- Output: Acknowledged AI and path pairs.
- Rules: Acknowledge only after commit.
- Failure: Client retries safely.
- Module: [src/server/25-ack.js](../src/server/25-ack.js).
