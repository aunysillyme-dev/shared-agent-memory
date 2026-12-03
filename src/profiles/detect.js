import fs from 'node:fs';
import path from 'node:path';
import { globRegex, expandPath, noLinks } from '../lib/files.js';
import { demand, SamError } from '../lib/errors.js';
/** Expand globs by traversing only their static prefix. Never follow links. */
export function matchFiles(pattern) {
  const absolute=path.resolve(pattern).replaceAll('\\','/');
  const first=absolute.search(/[*?]/);
  const root=first<0?absolute:absolute.slice(0,absolute.lastIndexOf('/',first));
  const result=[];const regex=globRegex(absolute);
  try { noLinks(root); } catch(e) { if(e.code==='SYMLINK_REFUSED') return []; throw e; }
  function walk(p) {
    let s;
    try { s=fs.lstatSync(p); } catch(e) { if(e.code==='ENOENT') return; throw new SamError('UNREADABLE_SOURCE'); }
    if(s.isSymbolicLink()) return;
    if(s.isDirectory()) {
      let names;try{names=fs.readdirSync(p);}catch{throw new SamError('UNREADABLE_SOURCE');}
      for(const name of names.sort()) walk(path.join(p,name));
    } else if(s.isFile()&&regex.test(p.replaceAll('\\','/'))) result.push(p);
  }
  walk(root);return result;
}
export function detect(profiles, {home,project,configDir,env={},platform=process.platform,overrides=null}) {
  const defaults=[];
  for(const p of profiles) {
    if(p.storage==='cloud-none') continue;
    for(const [kind,settings] of Object.entries(p.kinds)) {
      for(let pattern of settings.paths[platform]||[]) {
        if(p.path_env&&env[p.path_env]) {
          const base=pattern.match(/^~\/\.[^/]+/);
          if(base) pattern=p.path_env==='GEMINI_CLI_HOME' ? env[p.path_env]+pattern.slice(1) : env[p.path_env]+pattern.slice(base[0].length);
        }
        pattern=expandPath(pattern,home,project).replaceAll('{inbox}',path.join(configDir,'inbox'));
        defaults.push({ai:p.tool,kind,pattern,adapter:p.adapter,enabled:settings.default==='on',present:matchFiles(pattern).length>0,storage:p.storage});
      }
    }
  }
  if(overrides!==null) {
    demand(Array.isArray(overrides.sources),'INVALID_SOURCES');
    return overrides.sources.map(s=>{
      demand(s&&typeof s.ai==='string'&&/^[a-z0-9-]+$/.test(s.ai)&&typeof s.pattern==='string'&&typeof s.enabled==='boolean','INVALID_SOURCES');
      demand(['text','chatgpt-export'].includes(s.adapter||'text'),'INVALID_SOURCES');
      const pattern=expandPath(s.pattern,home,project).replaceAll('{inbox}',path.join(configDir,'inbox'));
      return {...s,pattern,adapter:s.adapter||'text',present:matchFiles(pattern).length>0};
    });
  }
  return defaults;
}
