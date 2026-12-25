# 29. Rank

Rank by cosine distance and age.

- Group: search.
- Input: Visible candidates, query vector and server ranking rules.
- Output: Top k hits by adjusted distance.
- Rules: Use only visible revisions. Hide superseded revisions by default. Exempt core files from age penalties. Apply the penalty before selecting k and load text only for final hits.
- Failure: Return an empty result when no candidates are visible.
- Module: [src/search/29-rank.js](../src/search/29-rank.js).
