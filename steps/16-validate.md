# 16. Validate

Validate the batch schema and limits.

- Group: server.
- Input: JSON body.
- Output: Validated batch.
- Rules: Limit requests before reading bodies. Validate optional modifiedAt in Unix milliseconds. Reject unknown fields, oversized payloads and mismatched inventory.
- Failure: Refuse the whole batch.
- Module: [src/server/16-validate.js](../src/server/16-validate.js).
