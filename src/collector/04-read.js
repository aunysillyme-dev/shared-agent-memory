import fs from 'node:fs';
import { matchFiles } from '../profiles/detect.js';
import { noLinks } from '../lib/files.js';
import { LIMITS } from '../lib/constants.js';
import { SamError } from '../lib/errors.js';
export function read(sources) {
  const files=new Map();
  for(const source of sources.filter(s=>s.enabled)) for(const file of matchFiles(source.pattern)) {
    let fd;
    try {
      noLinks(file); fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
      const before=fs.fstatSync(fd);
      if(!before.isFile()||before.size>LIMITS.fileBytes) continue;
      const bytes=Buffer.alloc(before.size+1);const count=fs.readSync(fd,bytes,0,bytes.length,0);
      const after=fs.fstatSync(fd);
      if(count!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs) throw new SamError('SOURCE_CHANGED_DURING_READ');
      const data=bytes.subarray(0,count);
      const bom=data[0]===0xff&&data[1]===0xfe||data[0]===0xfe&&data[1]===0xff;
      if(!bom&&data.includes(0)) continue;
      files.set(`${source.ai}\0${file}`,{ai:source.ai,path:file,bytes:data,adapter:source.adapter});
    } catch(e) { if(e.code==='SYMLINK_REFUSED'||e.code==='ELOOP') throw new SamError('SOURCE_CHANGED_DURING_READ'); throw new SamError(e.code==='SOURCE_CHANGED_DURING_READ'?e.code:'UNREADABLE_SOURCE'); }
    finally {if(fd!==undefined)fs.closeSync(fd);}
  }
  return [...files.values()];
}
