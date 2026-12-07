# 28. Filter

Filter by scope and privacy tags.

- Group: search.
- Input: Provenance, AI, device and scope.
- Output: Visible candidates.
- Rules: Filter before embedding; default to own scope; every tag must permit the querying AI.
- Failure: Return no hidden candidates.
- Module: [src/search/28-filter.js](../src/search/28-filter.js).
