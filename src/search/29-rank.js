function compare(a,b){return a.distance-b.distance||a.path.localeCompare(b.path)||a.ordinal-b.ordinal||a.linkId-b.linkId;}

export function rank(store,criteria,vector,k,check=()=>{}){
 const ids=store.visibleDocumentIds(criteria);
 const nearest=store.nearest(ids,vector,k,check);
 const distances=new Map(nearest.map(r=>[r.rowid,r.distance]));
 if(!distances.size)return [];
 const hits=[];
 for(const row of store.visibleLinks(criteria,[...distances.keys()])){
  check();
  const hit={...row,distance:distances.get(row.document)};
  if(hits.length===k&&compare(hits[k-1],hit)<=0)continue;
  let low=0,high=hits.length;
  while(low<high){
   const middle=Math.floor((low+high)/2);
   if(compare(hits[middle],hit)<=0)low=middle+1;else high=middle;
  }
  hits.splice(low,0,hit);
  if(hits.length>k)hits.pop();
 }
 return hits.map(hit=>({...hit,text:store.documentText(hit.document)}));
}
