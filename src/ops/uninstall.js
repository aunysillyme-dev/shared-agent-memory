import {lock} from '../collector/01-lock.js';
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {spawnSync} from 'node:child_process';
import {inspect,removeMatching,removeEmpty} from './removal.js';import {atomicWrite,noLinks,sha256} from '../lib/files.js';import {scheduler,activate} from './scheduler.js';import {demand,SamError} from '../lib/errors.js';
function allowed(file,config){const p=path.resolve(file);return ['config.json','sources.yaml','privacy-tags.yaml'].some(name=>path.join(config.configDir,name)===p)||scheduler(config,'darwin').files.some(f=>f.path===p)||scheduler(config,'linux').files.some(f=>f.path===p);}
export async function uninstall(config,options={}){
 if(inspect(path.join(config.configDir,'manifest.json')).kind==='missing')return uninstallOwned(config,options);
 if(!options.purge)return uninstallOwned(config,options);
 if(options.dry){for(const name of ['collector.lock','server.lock'])demand(!fs.existsSync(path.join(config.stateDir,name)),'PURGE_WRITER_RUNNING');return uninstallOwned(config,options);}
 const releases=[];try{releases.push(lock(config.stateDir));releases.push(lock(config.stateDir,'server.lock'));return await uninstallOwned(config,options);}finally{for(const release of releases.reverse())release();}
}
async function uninstallOwned(config,{dry=false,purge=false,output=console.log,platform=process.platform}={}){
 const manifestPath=path.join(config.configDir,'manifest.json');const initial=inspect(manifestPath);
 if(initial.kind==='missing'){const e=new SamError('MISSING_MANIFEST',2);e.manifestPath=manifestPath;throw e;}
 demand(initial.kind==='file','INVALID_MANIFEST');const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 demand(manifest.version===1&&Array.isArray(manifest.files)&&Array.isArray(manifest.directories),'INVALID_MANIFEST');
 demand(manifest.files.every(f=>allowed(f.path,config)&&/^[a-f0-9]{64}$/.test(f.sha256)),'INVALID_MANIFEST_PATH');
 demand(manifest.directories.every(d=>[config.home,path.dirname(config.configDir),path.dirname(config.stateDir)].some(root=>path.resolve(d).startsWith(path.resolve(root)+path.sep))),'INVALID_MANIFEST_PATH');
 const actions=[];
 for(const f of manifest.files){const state=inspect(f.path);actions.push({file:f.path,hash:f.sha256,action:state.kind==='missing'?'missing':state.kind==='file'&&state.hash===f.sha256?'remove':'keep edited',size:state.size});}
 const purgeFiles=[];
 if(purge){
  for(const name of ['memory.db','memory.db-wal','memory.db-shm','fingerprints.json']){
   const file=path.join(config.stateDir,name);const state=inspect(file);
   if(state.kind==='missing')continue;demand(state.kind==='file','PURGE_UNSAFE_FILE');purgeFiles.push({file,hash:state.hash,size:state.size});
  }
  // Validate encryption capability before planning deletion of potentially sensitive data.
  demand(config.writeKey,'PURGE_REQUIRES_WRITE_KEY');
 }
 const eligible=actions.filter(a=>a.action==='remove');
 const summary={eligible:eligible.length+purgeFiles.length,bytes:eligible.reduce((n,f)=>n+f.size,0)+purgeFiles.reduce((n,f)=>n+f.size,0)};
 output(JSON.stringify(summary));for(const a of actions)output(`${a.action}: ${a.file}`);for(const f of purgeFiles)output(`purge: ${f.file}`);
 if(dry){output('terminal: complete');return summary;}
 // All unreadable inputs have been rejected. Record intent and filesystem capacity first.
 const receiptPath=path.join(config.stateDir,'uninstall-receipt.json');
 const df=spawnSync('df',['-k',config.stateDir],{encoding:'utf8',timeout:5000,stdio:'pipe'});
 demand(!df.error&&df.status===0,'DF_UNAVAILABLE');
 const receipt={eligible:summary.eligible,bytes:summary.bytes,df:df.stdout,rows:[],backup:null};
 if(purgeFiles.length){
  const plain=Buffer.from(JSON.stringify(purgeFiles.map(f=>{const state=inspect(f.file);demand(state.kind==='file'&&state.hash===f.hash,'PURGE_SOURCE_CHANGED');return {name:path.basename(f.file),data:fs.readFileSync(f.file).toString('base64')};})));
  const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12);const key=crypto.scryptSync(config.writeKey,salt,32);const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);const tag=cipher.getAuthTag();
  const backupPath=path.join(config.stateDir,'purge-backup.enc');
  const packed=JSON.stringify({salt:salt.toString('hex'),iv:iv.toString('hex'),tag:tag.toString('hex'),data:encrypted.toString('base64')});atomicWrite(backupPath,packed);
  // Prove that this written backup decrypts and matches before removing any source.
  const backup=JSON.parse(fs.readFileSync(backupPath,'utf8'));const decipher=crypto.createDecipheriv('aes-256-gcm',crypto.scryptSync(config.writeKey,Buffer.from(backup.salt,'hex'),32),Buffer.from(backup.iv,'hex'));decipher.setAuthTag(Buffer.from(backup.tag,'hex'));const restored=Buffer.concat([decipher.update(Buffer.from(backup.data,'base64')),decipher.final()]);demand(sha256(restored)===sha256(plain),'RESTORE_PROOF_FAILED');plain.fill(0);restored.fill(0);key.fill(0);receipt.backup=backupPath;
 }
 atomicWrite(receiptPath,JSON.stringify(receipt,null,2)+'\n');
 if(manifest.scheduler?.active){
  const expected=scheduler(config,platform);demand(manifest.scheduler.kind===expected.kind&&manifest.scheduler.files.every(f=>expected.files.some(e=>e.path===f.path)),'INVALID_SCHEDULER_MANIFEST');
  // Disable the fixed tool label. Preserve any edited scheduler file.
  activate(expected,false);
 }
 for(const action of actions){if(action.action==='remove'){const status=removeMatching(action.file,action.hash);receipt.rows.push({action:status});}else receipt.rows.push({action:action.action});atomicWrite(receiptPath,JSON.stringify(receipt,null,2)+'\n');}
 for(const f of purgeFiles){const status=removeMatching(f.file,f.hash);demand(status==='removed','PURGE_SOURCE_CHANGED');receipt.rows.push({action:'purged'});atomicWrite(receiptPath,JSON.stringify(receipt,null,2)+'\n');}
 receipt.rows.push({action:'terminal',status:'complete'});atomicWrite(receiptPath,JSON.stringify(receipt,null,2)+'\n');
 // Keep the receipt for interrupted runs. On success its terminal row is printed,
 // then the receipt is removed; encrypted purge backups deliberately remain.
 output('terminal: complete');removeMatching(receiptPath,sha256(fs.readFileSync(receiptPath)));
 for(const dir of [...manifest.directories].sort((a,b)=>b.length-a.length))if(dir!==config.configDir)removeEmpty(dir);
 const status=removeMatching(manifestPath,initial.hash);demand(status==='removed','MANIFEST_CHANGED');
 removeEmpty(config.configDir);for(const dir of [...manifest.directories].sort((a,b)=>b.length-a.length))removeEmpty(dir);return summary;
}
