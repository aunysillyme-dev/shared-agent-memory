# 31. Freshness

Measure freshness for each device.

- Group: ops.
- Input: Device acknowledgment timestamps.
- Output: Ages and stale flags.
- Rules: Use committed acknowledgments only.
- Failure: Report unknown devices as stale.
- Module: [src/ops/31-freshness.js](../src/ops/31-freshness.js).
