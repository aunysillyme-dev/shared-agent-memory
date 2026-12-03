# 10. Reconcile

Rebuild a source missing from the store.

- Group: collector.
- Input: Saved state and server inventory status.
- Output: Files requiring resend.
- Rules: Resend all files for a remembered source whose store is empty.
- Failure: Stop if server status cannot be checked.
- Module: [src/collector/10-reconcile.js](../src/collector/10-reconcile.js).
