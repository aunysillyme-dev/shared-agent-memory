# 23. Write

Write the batch in one transaction.

- Group: server.
- Input: Vectors, links and deletion plan.
- Output: Committed rows.
- Rules: Preserve the age of unchanged chunks from the same source. Enforce corpus quotas in the transaction and roll back on failure.
- Failure: Keep the previous store intact.
- Module: [src/server/23-write.js](../src/server/23-write.js).
