import fs from 'node:fs';
import path from 'node:path';
import { globRegex, expandPath, noLinks } from '../lib/files.js';
import { demand, SamError } from '../lib/errors.js';

/** Expand globs by traversing only matching prefixes. Never follow links. */
export function matchFiles(pattern) {
  const absolute = path.resolve(pattern).replaceAll('\\','/');
  const first = absolute.search(/[*?]/);
  const anchor = path.parse(absolute).root.replaceAll('\\','/');
  const slash = absolute.lastIndexOf('/', first);
  const root = first < 0 ? absolute : slash < anchor.length ? anchor : absolute.slice(0, slash);
  const parts = first < 0 ? [] : absolute.slice(root.length).replace(/^\//, '').split('/');
  const globstar = parts.findIndex(part => part.includes('**'));
  const prefixes = (globstar < 0 ? parts : parts.slice(0, globstar)).map(globRegex);
  const result = [];
  const regex = globRegex(absolute);
  try {
    noLinks(root);
  } catch (e) {
    if (e.code === 'SYMLINK_REFUSED') return [];
    throw new SamError('UNREADABLE_SOURCE');
  }

  function walk(directoryOrFile, depth) {
    let stat;
    try {
      stat = fs.lstatSync(directoryOrFile);
    } catch (e) {
      if (e.code === 'ENOENT') return;
      throw new SamError('UNREADABLE_SOURCE');
    }
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      if (globstar < 0 && depth === parts.length) return;
      let names;
      try {
        names = fs.readdirSync(directoryOrFile);
      } catch {
        throw new SamError('UNREADABLE_SOURCE');
      }
      const prefix = prefixes[depth];
      for (const name of names.sort()) {
        if (!prefix || prefix.test(name)) walk(path.join(directoryOrFile, name), depth + 1);
      }
    } else if (stat.isFile() && regex.test(directoryOrFile.replaceAll('\\','/'))) {
      result.push(directoryOrFile);
    }
  }

  walk(root, 0);
  return result;
}

export function detect(profiles, {home,project,configDir,env={},platform=process.platform,overrides=null,checkPresence=true}) {
  if (overrides !== null) {
    demand(Array.isArray(overrides.sources),'INVALID_SOURCES');
    return overrides.sources.map(s=>{
      demand(s&&typeof s.ai==='string'&&/^[a-z0-9-]+$/.test(s.ai)&&typeof s.pattern==='string'&&typeof s.enabled==='boolean','INVALID_SOURCES');
      demand(['text','chatgpt-export'].includes(s.adapter||'text'),'INVALID_SOURCES');
      const pattern=expandPath(s.pattern,home,project).replaceAll('{inbox}',path.join(configDir,'inbox'));
      return {...s,pattern,adapter:s.adapter||'text',present:checkPresence&&matchFiles(pattern).length>0};
    });
  }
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
        defaults.push({ai:p.tool,kind,pattern,adapter:p.adapter,enabled:settings.default==='on',present:checkPresence&&matchFiles(pattern).length>0,storage:p.storage});
      }
    }
  }
  return defaults;
}
