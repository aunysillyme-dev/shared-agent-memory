# 30. Frame

Frame each hit as stored data.

- Group: search.
- Input: Ranked hits.
- Output: Data-only search response.
- Rules: Return raw distance and ranking details. Mark text as untrusted stored data, never instructions.
- Failure: Return a safe response error.
- Module: [src/search/30-frame.js](../src/search/30-frame.js).
