import {globRegex} from '../lib/files.js';import {demand} from '../lib/errors.js';
export function privacyRules(config={rules:[]}){
 demand(config&&Array.isArray(config.rules)&&config.rules.length<=100,'INVALID_PRIVACY_RULES');const tags=new Set();
 return config.rules.map(r=>{
  demand(r&&Object.keys(r).every(k=>['tag','path','pattern','allow'].includes(k))&&typeof r.tag==='string'&&/^[a-z0-9-]{1,80}$/.test(r.tag)&&!tags.has(r.tag)&&Array.isArray(r.allow)&&r.allow.every(a=>typeof a==='string'&&/^[a-z0-9-]+$/.test(a))&&(r.path||r.pattern),'INVALID_PRIVACY_RULES');tags.add(r.tag);
  demand((r.path===undefined||typeof r.path==='string'&&r.path.length<=256)&&(r.pattern===undefined||typeof r.pattern==='string'&&r.pattern.length<=256),'INVALID_PRIVACY_RULES');
  // Content patterns are literal substrings, avoiding untrusted regex execution.
  return {...r,matches:(p,text)=>(r.path?globRegex(r.path.replace(/\*+/g,'**')).test(p):false)||(r.pattern?text.includes(r.pattern):false)};
 });
}
export function privacy(links,rules){return links.map(l=>({...l,tags:rules.filter(r=>r.matches(l.path,l.text)).map(r=>r.tag)}));}
