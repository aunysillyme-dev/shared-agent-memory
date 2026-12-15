import {validate} from './16-validate.js';import {scan} from './17-scan.js';import {guard} from './18-guard.js';import {dedupe} from './19-dedupe.js';import {embed} from './20-embed.js';import {link} from './21-link.js';import {privacy} from './22-privacy.js';import {write} from './23-write.js';import {remove} from './24-remove.js';import {ack} from './25-ack.js';
/** Callers serialize mutations so the guard and transaction see the same state. */
export async function ingest(batch,{store,scanner,embedder,rules},work={signal:undefined,check:()=>{}},partial=false){
 validate(batch);work.check();await scan(batch,scanner);work.check();
 const removed=guard(batch.inventory,store.scopedFiles(batch.device,Object.keys(batch.inventory)));
 const docs=await embed(dedupe(batch.files),hash=>store.has(hash),embedder,work);
 const links=privacy(link(batch.files),rules);
 work.check();
 return write(store,()=>{
  store.insertDocuments(docs);
  for(const f of batch.files)store.replaceFile(batch.device,f);
  store.insertLinks(batch.device,links);remove(store,batch.device,removed);store.touch(batch.device,partial);
  return ack(batch.files);
 });
}
