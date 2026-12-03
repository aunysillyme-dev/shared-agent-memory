import { LIMITS } from '../lib/constants.js';
import { demand } from '../lib/errors.js';
export function pack(device,inventory,files,limits=LIMITS) {
  const batches=[];let batch={device,inventory,files:[]};
  function fits(b) {return Buffer.byteLength(JSON.stringify(b))<=limits.batchBytes&&b.files.reduce((n,f)=>n+f.chunks.length,0)<=limits.batchChunks;}
  demand(fits(batch),'INVENTORY_TOO_LARGE');
  for(const file of files) {
    if(!fits({...batch,files:[...batch.files,file]})) {if(batch.files.length)batches.push(batch);batch={device,inventory,files:[]};}
    batch.files.push(file);demand(fits(batch),'FILE_TOO_LARGE_FOR_BATCH');
  }
  if(batch.files.length||!batches.length)batches.push(batch);return batches;
}
