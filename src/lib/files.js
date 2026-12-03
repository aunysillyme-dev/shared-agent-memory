import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SamError } from './errors.js';
export function sha256(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
export function noLinks(target) {
  const absolute = path.resolve(target);
  let current = path.parse(absolute).root;
  for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try { if (fs.lstatSync(current).isSymbolicLink()) throw new SamError('SYMLINK_REFUSED'); }
    catch (e) { if (e.code === 'ENOENT') return; throw e; }
  }
}
export function ensureDir(dir) { noLinks(dir); fs.mkdirSync(dir, {recursive:true, mode:0o700}); }
export function readOptional(file, fallback = '') {
  noLinks(file);
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return fallback; throw new SamError('UNREADABLE_CONFIG'); }
}
export function atomicWrite(file, value) {
  ensureDir(path.dirname(file)); noLinks(file);
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  const fd=fs.openSync(temp,'wx',0o600);
  try { fs.writeFileSync(fd,value); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  try { noLinks(file); fs.renameSync(temp,file); } finally { if(fs.existsSync(temp)) fs.unlinkSync(temp); }
}
/** Only the glob subset used in profiles: *, **, ? and literal paths. */
export function globRegex(pattern) {
  let out='^';
  for (let i=0;i<pattern.length;i++) {
    const c=pattern[i];
    if(c==='*') { if(pattern[i+1]==='*') { i++; if(pattern[i+1]==='/') { i++;out+='(?:.*/)?'; } else out+='.*'; } else out+='[^/]*'; }
    else if(c==='?') out+='[^/]';
    else out+=c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  }
  return new RegExp(out+'$');
}
export function expandPath(p, home, project) { return p.replace(/^~(?=\/|$)/,home).replaceAll('{project}',project).replaceAll('\\','/'); }
