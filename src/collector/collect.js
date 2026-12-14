import path from 'node:path';
import { lock } from './01-lock.js';import { discover } from './03-discover.js';import { read } from './04-read.js';import { normalize } from './05-normalize.js';import { chunk } from './06-chunk.js';import { fingerprint } from './07-fingerprint.js';import { diff } from './08-diff.js';import { inventory } from './09-inventory.js';import { reconcile } from './10-reconcile.js';import { pack } from './11-pack.js';import { send,request } from './12-send.js';import { acknowledgedState,save } from './13-save.js';import { log } from './14-log.js';
import { readOptional } from '../lib/files.js';import { demand } from '../lib/errors.js';
import { LIMITS } from '../lib/constants.js';
import { SOURCE_LIMITS } from './source-limits.js';
export function snapshot(config,env=process.env) {
 const sources=discover(config,env,{checkPresence:false});
 let textBytes = 0;
 let chunkCount = 0;
 const files = read(sources, file => {
   const text = normalize(file.bytes, file.adapter);
   textBytes += Buffer.byteLength(text);
   demand(textBytes <= SOURCE_LIMITS.normalizedBytes, 'SOURCE_LIMIT_EXCEEDED');
   const chunks = chunk(text);
   chunkCount += chunks.length;
   demand(chunkCount <= SOURCE_LIMITS.chunks, 'SOURCE_LIMIT_EXCEEDED');
   return { ai: file.ai, path: file.path, fingerprint: fingerprint(file.bytes), chunks };
 });
 const currentInventory = inventory(files, sources);
 demand(Buffer.byteLength(JSON.stringify({ device: config.device, inventory: currentInventory, files: [] })) <= LIMITS.batchBytes, 'INVENTORY_TOO_LARGE');
 return { files, inventory: currentInventory };
}
export async function collect(config,{env=process.env,force=false}={}) {
 const release=lock(config.stateDir);
 try {
  demand(config.writeKey,'MISSING_WRITE_KEY');
  const stateFile=path.join(config.stateDir,'fingerprints.json');
  const state=JSON.parse(readOptional(stateFile,'{"fingerprints":{},"inventory":{}}'));
  demand(state.fingerprints&&state.inventory,'INVALID_STATE');
  const current=snapshot(config,env);
  for(const ai of Object.keys(state.inventory))if(!Object.hasOwn(current.inventory,ai))current.inventory[ai]=[];
  const status=await request(config.server,`/status?device=${encodeURIComponent(config.device)}`,config.writeKey);
  const changed=force?current.files:reconcile(current.files,diff(current.files,state.fingerprints),state.fingerprints,status.sources);
  if(!changed.length&&JSON.stringify(current.inventory)===JSON.stringify(state.inventory)&&status.known){
    await request(config.server,`/status?device=${encodeURIComponent(config.device)}&unchanged=1`,config.writeKey);
    return log({files:current.files.length});
  }
  const batches=pack(config.device,current.inventory,changed);let fingerprints=state.fingerprints;
  await send(config.server,config.writeKey,batches,(acks,batch)=>{
    fingerprints=acknowledgedState(fingerprints,batch.files,acks,current.inventory);
    save(stateFile,{fingerprints,inventory:current.inventory});
  });
  return log({files:current.files.length,chunks:changed.reduce((n,f)=>n+f.chunks.length,0),batches:batches.length,sent:changed.length});
 } finally {release();}
}
