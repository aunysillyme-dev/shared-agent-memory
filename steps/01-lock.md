# 1. Lock

Acquire the collector lock.

- Group: collector.
- Input: State directory.
- Output: Exclusive lock handle.
- Rules: Only one collector owns the state; never steal a live lock.
- Failure: Stop without changing state.
- Module: [src/collector/01-lock.js](../src/collector/01-lock.js).
