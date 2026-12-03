import {sha256} from '../../lib/files.js';import {LIMITS} from '../../lib/constants.js';
/** Deterministic token hashing for tests and explicit offline exercises. */
export function hashEmbedder(){return {id:'hash-v1',available:async()=>true,embed:async text=>{
 const values=Array(LIMITS.dimensions).fill(0);const words=text.toLowerCase().match(/[\p{L}\p{N}_-]+/gu)||[''];
 for(const word of words){const h=sha256(word);values[parseInt(h.slice(0,8),16)%values.length]+=1;}
 return values;
}};}
