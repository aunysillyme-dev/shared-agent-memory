import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, noLinks } from '../lib/files.js';
import { SamError } from '../lib/errors.js';
export function lock(dir,name='collector.lock') {
  ensureDir(dir); const file=path.join(dir,name); noLinks(file);
  let fd;
  try { fd=fs.openSync(file,'wx',0o600); } catch { throw new SamError(name==='server.lock'?'SERVER_LOCKED':'COLLECTOR_LOCKED'); }
  fs.writeFileSync(fd,String(process.pid));
  const identity=fs.fstatSync(fd);
  return () => { try { const s=fs.lstatSync(file); if(s.ino===identity.ino&&s.dev===identity.dev) fs.unlinkSync(file); } catch(e) {if(e.code!=='ENOENT')throw e;} finally { fs.closeSync(fd); } };
}
