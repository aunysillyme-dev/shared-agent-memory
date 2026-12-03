# 26. Authorize read

Check the read key.

- Group: search.
- Input: Bearer header and configured read key.
- Output: Authorized read request.
- Rules: Use timing-safe comparison.
- Failure: Return unauthorized.
- Module: [src/search/26-authorize-read.js](../src/search/26-authorize-read.js).
