import path from 'node:path';
import {filesForServer,snapshot} from '../collector/collect.js';
import {lock} from '../collector/01-lock.js';
import {fileId} from '../collector/08-diff.js';
import {pack} from '../collector/11-pack.js';
import {request} from '../collector/12-send.js';
import {save} from '../collector/13-save.js';
import {readOptional} from '../lib/files.js';
import {demand} from '../lib/errors.js';

export async function rebuild(config,{dry=false,confirm=false,env=process.env}={}){
 const release=lock(config.stateDir);
 try{
  const current=snapshot(config,env);
  const counts={files:current.files.length,chunks:current.files.reduce((n,f)=>n+f.chunks.length,0)};
  if(dry)return counts;
  demand(confirm,'REBUILD_CONFIRM_REQUIRED');
  demand(counts.files>0,'EMPTY_INVENTORY',409);
  // Preflight the required fields. Only pack optional dates for peers that
  // accept them, so they never cost older servers a batch or a size limit.
  const legacy=pack(config.device,current.inventory,filesForServer(current.files,{}));
  const stateFile=path.join(config.stateDir,'fingerprints.json');
  const begin=await request(config.server,'/rebuild/start',config.writeKey,{device:config.device,inventory:current.inventory});
  const route='/rebuild/'+begin.id;
  try{
   const batches=begin.supportsModifiedAt===true?pack(config.device,current.inventory,current.files):legacy;
   for(const batch of batches)
    await request(config.server,route+'/batch',config.writeKey,batch);

   // Track both inventories because either snapshot might be on the server.
   let previousInventory={};
   try{
    const inventory=JSON.parse(readOptional(stateFile,'{}'))?.inventory;
    if(inventory&&typeof inventory==='object'&&!Array.isArray(inventory))previousInventory=inventory;
   }catch(error){if(!(error instanceof SyntaxError))throw error;}

   // A successful remote commit can lose its reply or outlive a local write failure.
   save(stateFile,{
    fingerprints:{},
    inventory:{...previousInventory,...current.inventory},
   });
   const reply=await request(config.server,route+'/commit',config.writeKey,{});
   demand(reply?.rebuilt===counts.files,'INVALID_ACK');
  }catch(error){
   await request(config.server,route+'/cancel',config.writeKey,{}).catch(()=>{});
   throw error;
  }
  const fingerprints=Object.fromEntries(current.files.map(file=>[fileId(file),file.fingerprint]));
  save(stateFile,{fingerprints,inventory:current.inventory});
  return counts;
 }finally{release();}
}
