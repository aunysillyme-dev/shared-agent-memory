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
export async function search(input,{store,embedder,rules}){const q=validateQuery(input);const vector=await embedQuery(q.query,embedder);return frame(rank(store,filter(store.candidates(),q,rules),vector,q.k));}
