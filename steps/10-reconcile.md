# 10. Reconcile

Recover missing files from a drop in the server count.

- Group: collector.
- Input: Saved state and server inventory status.
- Output: Files requiring resend.
- Rules: Resend an AI's files if its server count falls below its acknowledged fingerprint count.
- Failure: Stop if server status cannot be checked.
- Module: [src/collector/10-reconcile.js](../src/collector/10-reconcile.js).
