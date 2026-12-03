import fs from 'node:fs';import path from 'node:path';import {noLinks,sha256} from '../lib/files.js';import {demand,SamError} from '../lib/errors.js';
/** Pin the parent by descriptor, then verify cwd identity before relative actions.
 * Synchronous use only: cwd must not change while an asynchronous task is active.
 */
export function inDirectory(dir,operation){
 noLinks(dir);const fd=fs.openSync(dir,fs.constants.O_RDONLY|(fs.constants.O_DIRECTORY||0)|(fs.constants.O_NOFOLLOW||0));const cwd=process.cwd();
 try{const pinned=fs.fstatSync(fd);process.chdir(dir);const here=fs.statSync('.');demand(here.ino===pinned.ino&&here.dev===pinned.dev,'DIRECTORY_CHANGED');return operation();}finally{process.chdir(cwd);fs.closeSync(fd);}
}
export function inspect(file){
 noLinks(path.dirname(file));
 try{
  return inDirectory(path.dirname(file),()=>{
   const name=path.basename(file);const s=fs.lstatSync(name);if(s.isSymbolicLink()||!s.isFile())return {kind:'edited',size:s.size};
   const fd=fs.openSync(name,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
   try{const current=fs.fstatSync(fd);demand(current.ino===s.ino&&current.dev===s.dev,'FILE_CHANGED');return {kind:'file',hash:sha256(fs.readFileSync(fd)),size:current.size,ino:current.ino,dev:current.dev};}finally{fs.closeSync(fd);}
  });
 }catch(e){if(e.code==='ENOENT')return {kind:'missing',size:0};if(e.code==='EACCES'||e.code==='EPERM')throw new SamError('UNREADABLE_UNINSTALL_INPUT');throw e;}
}
export function removeMatching(file,expected,{beforeRemove=()=>{}}={}){
 const first=inspect(file);if(first.kind==='missing')return 'missing';if(first.kind!=='file'||first.hash!==expected)return 'edited';
 return inDirectory(path.dirname(file),()=>{
  const name=path.basename(file);beforeRemove();const fresh=fs.lstatSync(name);
  if(!fresh.isFile()||fresh.isSymbolicLink()||fresh.ino!==first.ino||fresh.dev!==first.dev)return 'edited';
  const fd=fs.openSync(name,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{const stat=fs.fstatSync(fd);if(stat.ino!==first.ino||stat.dev!==first.dev||sha256(fs.readFileSync(fd))!==expected)return 'edited';const last=fs.lstatSync(name);if(last.ino!==stat.ino||last.dev!==stat.dev||last.isSymbolicLink())return 'edited';fs.unlinkSync(name);return 'removed';}finally{fs.closeSync(fd);}
 });
}
export function removeEmpty(dir){
 try{return inDirectory(path.dirname(dir),()=>{const name=path.basename(dir);const s=fs.lstatSync(name);if(!s.isDirectory()||s.isSymbolicLink())return false;fs.rmdirSync(name);return true;});}catch(e){if(['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))return false;throw e;}
}
