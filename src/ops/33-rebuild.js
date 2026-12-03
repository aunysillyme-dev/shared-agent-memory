import {snapshot} from '../collector/collect.js';import {pack} from '../collector/11-pack.js';import {request} from '../collector/12-send.js';import {lock} from '../collector/01-lock.js';import {demand} from '../lib/errors.js';
export async function rebuild(config,{dry=false,confirm=false,env=process.env}={}){
 const release=lock(config.stateDir);
 try{
  const current=snapshot(config,env);const counts={files:current.files.length,chunks:current.files.reduce((n,f)=>n+f.chunks.length,0)};
  if(dry)return counts;demand(confirm,'REBUILD_CONFIRM_REQUIRED');demand(counts.files>0,'EMPTY_INVENTORY',409);
  const begin=await request(config.server,'/rebuild/start',config.writeKey,{device:config.device,inventory:current.inventory});
  try{for(const batch of pack(config.device,current.inventory,current.files))await request(config.server,`/rebuild/${begin.id}/batch`,config.writeKey,batch);await request(config.server,`/rebuild/${begin.id}/commit`,config.writeKey,{});}catch(e){await request(config.server,`/rebuild/${begin.id}/cancel`,config.writeKey,{}).catch(()=>{});throw e;}
  return counts;
 }finally{release();}
}
