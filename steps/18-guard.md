# 18. Guard

Guard empty inventories and mass deletion.

- Group: server.
- Input: Full inventory and stored file rows.
- Output: Safe replacement plan.
- Rules: Refuse empty inventory; refuse deletion of more than half and more than 20 rows.
- Failure: Keep all stored rows.
- Module: [src/server/18-guard.js](../src/server/18-guard.js).
