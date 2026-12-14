import {demand} from '../lib/errors.js';import {LIMITS} from '../lib/constants.js';import {embedQuery} from './27-embed-query.js';import {filter} from './28-filter.js';import {rank} from './29-rank.js';import {frame} from './30-frame.js';
export function validateQuery(input){
 demand(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>['query','scope','k','device','ai'].includes(k)),'INVALID_QUERY');
 const {query,scope='own',k=10,device,ai='codex-cli'}=input;
 demand(typeof query==='string'&&query.trim().length>0&&query.length<=LIMITS.queryChars,'INVALID_QUERY');
 demand(typeof scope==='string'&&/^[a-z0-9-]{1,80}$/.test(scope)&&typeof ai==='string'&&/^[a-z0-9-]{1,80}$/.test(ai),'INVALID_SCOPE');
 demand(Number.isInteger(k)&&k>0&&k<=LIMITS.k,'INVALID_K');
 demand(device===undefined||typeof device==='string'&&/^[a-zA-Z0-9._-]{1,128}$/.test(device),'INVALID_DEVICE');
 return {query,scope,k,device,ai};
}
export async function search(input,{store,embedder,rules},work={signal:undefined,check:()=>{}}){
 const query=validateQuery(input);
 const criteria=filter(query,rules);
 work.check();store.assertSearchable();
 const visible=store.hasVisible(criteria);work.check();
 if(!visible)return frame([]);
 let vector;
 try{vector=await embedQuery(query.query,embedder,work.signal);}catch(e){work.check();throw e;}
 // A collection can change the visible set while the query is embedding.
 work.check();store.assertSearchable();
 const hits=rank(store,criteria,vector,query.k,work.check);work.check();
 return frame(hits);
}
