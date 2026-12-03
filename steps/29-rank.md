# 29. Rank

Rank by cosine distance.

- Group: search.
- Input: Visible candidates and query vector.
- Output: Nearest hits.
- Rules: Filter before ranking; bound k.
- Failure: Return an empty result for an empty store.
- Module: [src/search/29-rank.js](../src/search/29-rank.js).
