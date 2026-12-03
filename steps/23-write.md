# 23. Write

Write the batch in one transaction.

- Group: server.
- Input: Vectors, links and deletion plan.
- Output: Committed rows.
- Rules: Rollback every write if any statement fails.
- Failure: Keep the previous store intact.
- Module: [src/server/23-write.js](../src/server/23-write.js).
