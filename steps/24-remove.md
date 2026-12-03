# 24. Remove

Remove files missing from the inventory.

- Group: server.
- Input: Guarded inventory and device identity.
- Output: Removed stale file links.
- Rules: Touch only the current device and selected AI inventories.
- Failure: Rollback on failure.
- Module: [src/server/24-remove.js](../src/server/24-remove.js).
