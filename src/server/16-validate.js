import {LIMITS} from '../lib/constants.js';import {demand} from '../lib/errors.js';
function object(v){return v&&typeof v==='object'&&!Array.isArray(v);}
function fields(v,keys,optional=[]){demand(object(v)&&Object.keys(v).every(k=>keys.includes(k)||optional.includes(k))&&keys.every(k=>Object.hasOwn(v,k)),'INVALID_BATCH');}
export function validate(batch){
 fields(batch,['device','inventory','files']);
 demand(typeof batch.device==='string'&&/^[a-zA-Z0-9._-]{1,128}$/.test(batch.device),'INVALID_DEVICE');
 demand(object(batch.inventory)&&Object.keys(batch.inventory).length<=100,'INVALID_INVENTORY');
 let count=0;const included=new Map();
 for(const [ai,paths] of Object.entries(batch.inventory)){
  demand(/^[a-z0-9-]{1,80}$/.test(ai)&&Array.isArray(paths),'INVALID_INVENTORY');
  count+=paths.length;demand(count<=LIMITS.inventoryFiles,'INVENTORY_TOO_LARGE');
  for(const p of paths)demand(typeof p==='string'&&p.length>0&&p.length<=4096&&!/[\u0000-\u001f]/.test(p),'INVALID_PATH');
  const unique=new Set(paths);demand(unique.size===paths.length,'DUPLICATE_PATH');included.set(ai,unique);
 }
 demand(Array.isArray(batch.files),'INVALID_FILES');let chunks=0;const ids=new Set();
 for(const f of batch.files){
  fields(f,['ai','path','fingerprint','chunks'],['modifiedAt']);
  if(Object.hasOwn(f,'modifiedAt'))demand(Number.isSafeInteger(f.modifiedAt)&&f.modifiedAt>=0&&f.modifiedAt<=8640000000000000,'INVALID_MODIFIED_AT');
  demand(typeof f.ai==='string'&&included.get(f.ai)?.has(f.path),'FILE_OUTSIDE_INVENTORY');
  demand(/^[a-f0-9]{64}$/.test(f.fingerprint),'INVALID_FINGERPRINT');
  demand(Array.isArray(f.chunks),'INVALID_CHUNKS');chunks+=f.chunks.length;
  demand(chunks<=LIMITS.batchChunks,'BATCH_TOO_LARGE',413);
  demand(f.chunks.every(c=>typeof c==='string'&&c.length>0&&c.length<=LIMITS.chunkChars),'INVALID_CHUNKS');
  const id=`${f.ai}\0${f.path}`;demand(!ids.has(id),'DUPLICATE_FILE');ids.add(id);
 }
 demand(Buffer.byteLength(JSON.stringify(batch))<=LIMITS.batchBytes,'BATCH_TOO_LARGE',413);return batch;
}
