export function filter({scope='own',ai,device},rules){
 const source=scope==='all'?null:scope==='own'?ai:scope;
 const tags=JSON.stringify(rules.filter(rule=>rule.allow.includes(ai)).map(rule=>rule.tag));
 return {device,source,tags};
}
