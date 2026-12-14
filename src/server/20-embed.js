import {LIMITS} from '../lib/constants.js';import {demand,SamError} from '../lib/errors.js';
export function vector(values){demand(Array.isArray(values)&&values.length===LIMITS.dimensions&&values.every(v=>typeof v==='number'&&Number.isFinite(v)),'INVALID_VECTOR',503);const norm=Math.sqrt(values.reduce((n,v)=>n+v*v,0));demand(norm>0&&Number.isFinite(norm),'INVALID_VECTOR',503);return values.map(v=>v/norm);}
export async function embed(unique,existing,embedder,work={signal:undefined,check:()=>{}}){
 const result=new Map();
 for(const [hash,text] of unique){
  work.check();
  if(existing(hash))continue;
  let raw;
  try{raw=await embedder.embed(text,work.signal);}catch{work.check();throw new SamError('EMBEDDER_UNAVAILABLE',503);}
  work.check();result.set(hash,{text,vector:vector(raw)});
 }
 return result;
}
