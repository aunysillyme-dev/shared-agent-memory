export function filter(candidates,{scope='own',ai,device},rules){
 const allow=new Map(rules.map(r=>[r.tag,r.allow]));
 return candidates.filter(c=>(!device||c.device===device)&&(scope==='all'||c.ai===(scope==='own'?ai:scope))&&c.tags.every(tag=>allow.get(tag)?.includes(ai)));
}
