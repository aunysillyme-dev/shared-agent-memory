# 33. Rebuild

Rebuild the full store safely.

- Group: ops.
- Input: Confirmed full collection and store.
- Output: Replaced index.
- Rules: Preview counts; preserve the old store until the replacement is complete; invalidate local fingerprints before commit; retain both inventories until acknowledgment.
- Failure: Keep the previous store on failure.
- Module: [src/ops/33-rebuild.js](../src/ops/33-rebuild.js).
