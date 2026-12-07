import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';
import {sqliteStore} from '../adapters/stores/sqlite-vec.js';import {adapters} from '../server/serve.js';import {request} from '../collector/12-send.js';import {alert} from './32-alert.js';import {freshness} from './31-freshness.js';import {noLinks} from '../lib/files.js';
export async function doctor(config,options={}){
 const {embedder,scanner}=adapters(config,options);let sqlite=false;let devices=[];let storeIdentity=true;
 try{const probe=sqliteStore(':memory:',embedder.id);sqlite=true;probe.close();}catch{}
 try{
  noLinks(config.database);
  if(fs.existsSync(config.database)){
   const db=new DatabaseSync(config.database,{readOnly:true});
   try{devices=freshness(db.prepare('SELECT device,acknowledged FROM devices').all());storeIdentity=db.prepare('SELECT value FROM meta WHERE key=?').get('embedder')?.value===embedder.id;}finally{db.close();}
  }
 }catch{storeIdentity=false;}
 const [major,minor]=process.versions.node.split('.').map(Number);
 const node=major>23||(major===23&&minor>=5)||(major===22&&minor>=13);
 const checks={node,sqlite,storeIdentity,scanner:scanner.available(),embedder:await embedder.available(),keys:!!config.writeKey&&!!config.readKey&&config.writeKey!==config.readKey};
 checks.server=false;
 checks.serverScanner=false;
 checks.serverEmbedder=false;
 if(config.readKey){
  try{
   const health=await request(config.server,'/health',config.readKey);
   if(Array.isArray(health?.freshness)&&typeof health.scanner==='boolean'&&typeof health.embedder==='boolean'){
    devices=health.freshness;
    checks.server=true;
    checks.serverScanner=health.scanner;
    checks.serverEmbedder=health.embedder;
   }
  }catch{}
 }
 return {checks,freshness:devices,summary:alert(checks,devices)};
}
