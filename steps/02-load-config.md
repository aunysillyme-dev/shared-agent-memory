# 2. Load config

Load settings and keys from the environment.

- Group: collector.
- Input: Environment and config files.
- Output: Validated settings and in-memory keys.
- Rules: Never persist or print keys; reject matching keys.
- Failure: Stop with a safe configuration error.
- Module: [src/collector/02-load-config.js](../src/collector/02-load-config.js).
