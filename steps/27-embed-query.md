# 27. Embed query

Embed the search query.

- Group: search.
- Input: Validated query and embedder.
- Output: Query vector.
- Rules: Use the same embedder identity as stored vectors; skip embedding when no candidates are visible.
- Failure: Return a safe embedding error.
- Module: [src/search/27-embed-query.js](../src/search/27-embed-query.js).
