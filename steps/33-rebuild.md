# 33. Rebuild

Rebuild the full store safely.

- Group: ops.
- Input: Confirmed full collection and store.
- Output: Replaced index.
- Rules: Preview counts; preserve the old store until a quota-checked replacement is complete; discard orphaned staging files.
- Failure: Keep the previous store on failure.
- Module: [src/ops/33-rebuild.js](../src/ops/33-rebuild.js).
