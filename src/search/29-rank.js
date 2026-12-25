import { rankingPolicy, scorer } from './ranking-policy.js';

function compare(a, b) {
  return a.ranking.adjustedDistance - b.ranking.adjustedDistance ||
    a.distance - b.distance || a.path.localeCompare(b.path) ||
    a.ordinal - b.ordinal || a.linkId - b.linkId;
}

// A raw cosine top-k can miss every winner after aging or supersession.
// Score all visible documents in bounded pages, retaining only k links.
export function rank(store, criteria, vector, k, check = () => {}, policy = rankingPolicy(), includeSuperseded = false) {
  const score = scorer(policy, store, criteria, check);
  const hits = [];
  const page = [];
  function flush() {
    if (!page.length) return;
    check();
    const nearest = store.nearest(page, vector, page.length, check);
    const distances = new Map(nearest.map(row => [row.rowid, row.distance]));
    if (distances.size) {
      for (const row of store.visibleLinks(criteria, [...distances.keys()])) {
        check();
        const distance = distances.get(row.document);
        const ranking = score(row, distance);
        if (ranking.superseded && !includeSuperseded) continue;
        const hit = {...row, distance, ranking};
        if (hits.length === k && compare(hits[k-1], hit) <= 0) continue;
        let low = 0, high = hits.length;
        while (low < high) {
          const middle = Math.floor((low + high) / 2);
          if (compare(hits[middle], hit) <= 0) low = middle + 1;
          else high = middle;
        }
        hits.splice(low, 0, hit);
        if (hits.length > k) hits.pop();
      }
    }
    page.length = 0;
  }
  for (const id of store.visibleDocumentIds(criteria)) {
    page.push(id);
    if (page.length === 500) flush();
  }
  flush();
  return hits.map(hit => ({...hit, text:store.documentText(hit.document)}));
}
