export function rank(store,candidates,vector,k){
 const ids=[...new Set(candidates.map(c=>c.document))];
 const nearest=store.nearest(ids,vector,k);const distances=new Map(nearest.map(r=>[r.rowid,r.distance]));
 return candidates.filter(c=>distances.has(c.document)).map(c=>({...c,distance:distances.get(c.document)})).sort((a,b)=>a.distance-b.distance||a.path.localeCompare(b.path)||a.ordinal-b.ordinal).slice(0,k);
}
