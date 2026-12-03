import {LIMITS} from '../../lib/constants.js';import {SamError} from '../../lib/errors.js';
export function ollamaEmbedder(){
 const embed=async text=>{let r;try{r=await fetch('http://127.0.0.1:11434/api/embed',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:'nomic-embed-text',input:text}),signal:AbortSignal.timeout(LIMITS.requestMs),redirect:'error'});}catch{throw new SamError('EMBEDDER_UNAVAILABLE',503);}if(!r.ok)throw new SamError('EMBEDDER_UNAVAILABLE',503);return (await r.json()).embeddings?.[0];};
 return {id:'ollama:nomic-embed-text:768',embed,available:async()=>{try{return (await embed('health check')).length===LIMITS.dimensions;}catch{return false;}}};
}
