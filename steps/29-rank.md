# 29. Rank

Rank by cosine distance.

- Group: search.
- Input: Visible candidates and query vector.
- Output: Nearest hits.
- Rules: Filter before ranking; bound k and hydrate only final hits.
- Failure: Return an empty result when no candidates are visible.
- Module: [src/search/29-rank.js](../src/search/29-rank.js).
