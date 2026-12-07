import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {noLinks,ensureDir,atomicWrite,sha256} from '../lib/files.js';import {demand,SamError} from '../lib/errors.js';
const backupFiles=['memory.db','memory.db-wal','memory.db-shm','fingerprints.json'];
export function readPurgeBackup(config,backup){
 noLinks(backup);
 let files;
 try{
  const packed=JSON.parse(fs.readFileSync(backup,'utf8'));
  const key=crypto.scryptSync(config.writeKey,Buffer.from(packed.salt,'hex'),32);
  try{
   const decipher=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(packed.iv,'hex'));
   decipher.setAuthTag(Buffer.from(packed.tag,'hex'));
   const plain=Buffer.concat([decipher.update(Buffer.from(packed.data,'base64')),decipher.final()]);
   try{files=JSON.parse(plain.toString('utf8'));}finally{plain.fill(0);}
  }finally{key.fill(0);}
 }catch{throw new SamError('RESTORE_DECRYPT_FAILED');}
 demand(Array.isArray(files)&&files.length<=backupFiles.length&&files.every(f=>backupFiles.includes(f?.name)&&typeof f.data==='string')&&new Set(files.map(f=>f.name)).size===files.length,'INVALID_BACKUP');
 return files;
}
/** Restore into a new tool-owned directory. Never overwrite live database files. */
export function restore(config){
 demand(config.writeKey,'RESTORE_REQUIRES_WRITE_KEY');
 const files=readPurgeBackup(config,path.join(config.stateDir,'purge-backup.enc'));
 const dir=path.join(config.stateDir,`restored-${crypto.randomUUID()}`);ensureDir(dir);
 for(const file of files){const data=Buffer.from(file.data,'base64');const target=path.join(dir,file.name);atomicWrite(target,data);demand(sha256(fs.readFileSync(target))===sha256(data),'RESTORE_VERIFY_FAILED');data.fill(0);}
 return {directory:dir,files:files.length};
}
