import path from 'node:path';
import { lock } from './01-lock.js';
import { discover } from './03-discover.js';
import { diff } from './08-diff.js';
import { reconcile } from './10-reconcile.js';
import { pack } from './11-pack.js';
import { send,request } from './12-send.js';
import { acknowledgedState,save } from './13-save.js';
import { log } from './14-log.js';
import { readOptional } from '../lib/files.js';
import { demand } from '../lib/errors.js';
import { collectScan,completeScan } from './scan.js';

export function snapshot(config,env=process.env) {
 return completeScan(config.device,discover(config,env,{checkPresence:false}));
}
// Older servers validate an exact set of fields on each file.
export function filesForServer(files,capabilities) {
 return capabilities.supportsModifiedAt===true?files:files.map(({modifiedAt,...file})=>file);
}
export async function collect(config,{env=process.env,force=false}={}) {
 const release=lock(config.stateDir);
 try {
  demand(config.writeKey,'MISSING_WRITE_KEY');
  const stateFile=path.join(config.stateDir,'fingerprints.json');
  const state=JSON.parse(readOptional(stateFile,'{"fingerprints":{},"inventory":{}}'));
  demand(state.fingerprints&&state.inventory,'INVALID_STATE');
  const current=await collectScan(config.device,discover(config,env,{checkPresence:false}),state.inventory);
  const partial=current.blocked.size>0;
  demand(!partial||current.files.length>0,'PARTIAL_COLLECTION');
  // An absent key leaves that agent alone. An empty list requests removal.
  for(const ai of Object.keys(state.inventory)){
    if(!current.blocked.has(ai)&&!Object.hasOwn(current.inventory,ai))current.inventory[ai]=[];
  }
  const savedInventory=partial?{...state.inventory,...current.inventory}:current.inventory;
  const status=await request(config.server,`/status?device=${encodeURIComponent(config.device)}`,config.writeKey);
  const changed=force?current.files:reconcile(current.files,diff(current.files,state.fingerprints),state.fingerprints,status.sources);
  if(!changed.length&&JSON.stringify(savedInventory)===JSON.stringify(state.inventory)&&status.known){
    demand(!partial,'PARTIAL_COLLECTION');
    await request(config.server,`/status?device=${encodeURIComponent(config.device)}&unchanged=1`,config.writeKey);
    return log({files:current.files.length});
  }
  const batches=pack(config.device,current.inventory,filesForServer(changed,status));let fingerprints=state.fingerprints;
  await send(config.server,config.writeKey,batches,(acks,batch)=>{
    fingerprints=acknowledgedState(fingerprints,batch.files,acks,current.inventory);
    save(stateFile,{fingerprints,inventory:savedInventory});
  },partial);
  demand(!partial,'PARTIAL_COLLECTION');
  return log({files:current.files.length,chunks:changed.reduce((n,f)=>n+f.chunks.length,0),batches:batches.length,sent:changed.length});
 } finally {release();}
}
