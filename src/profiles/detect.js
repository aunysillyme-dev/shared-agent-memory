import fs from 'node:fs';
import path from 'node:path';
import { globRegex, expandPath } from '../lib/files.js';
import { demand, SamError, SourceReadError } from '../lib/errors.js';
import { LIMITS } from '../lib/constants.js';
import { assertSourceAcl, assertSourceMode, sourceStat, trustedPath } from '../lib/source-trust.js';
import { SOURCE_LIMITS, sourceWalkBudget } from '../collector/source-limits.js';

function readChildren(directory, prefix, budget) {
  demand(++budget.directories <= SOURCE_LIMITS.directories, 'SOURCE_LIMIT_EXCEEDED');
  const names = [];
  let stream;
  try {
    stream = fs.opendirSync(directory);
    let entry;
    while ((entry = stream.readSync()) !== null) {
      demand(++budget.entries <= SOURCE_LIMITS.directoryEntries, 'SOURCE_LIMIT_EXCEEDED');
      if (!prefix || prefix.test(entry.name)) names.push(entry.name);
    }
  } catch (error) {
    if (error instanceof SamError) throw error;
    throw new SourceReadError(error);
  } finally {
    stream?.closeSync();
  }
  return names.sort();
}

/** Expand globs by traversing only matching prefixes. Check directories before opening them. */
export function* sourceMatches(pattern, budget = sourceWalkBudget()) {
  const absolute = path.resolve(pattern).replaceAll('\\','/');
  const first = absolute.search(/[*?]/);
  const anchor = path.parse(absolute).root.replaceAll('\\','/');
  const slash = absolute.lastIndexOf('/', first);
  const root = first < 0 ? absolute : slash < anchor.length ? anchor : absolute.slice(0, slash);
  const parts = first < 0 ? [] : absolute.slice(root.length).replace(/^\//, '').split('/');
  const globstar = parts.findIndex(part => part.includes('**'));
  const prefixes = (globstar < 0 ? parts : parts.slice(0, globstar)).map(globRegex);
  const regex = globRegex(absolute);
  let rootStat;
  try {
    rootStat = trustedPath(root);
  } catch (error) {
    if (error.code === 'SYMLINK_REFUSED') return;
    throw error;
  }
  if (!rootStat) return;

  function* walk(directoryOrFile, stat, depth) {
    demand(depth <= SOURCE_LIMITS.depth, 'SOURCE_LIMIT_EXCEEDED');
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      if (globstar < 0 && depth === parts.length) return;
      // A sticky parent can protect an existing private directory even when other users can add entries.
      demand((stat.mode & 0o022) === 0, 'SOURCE_NOT_TRUSTED');
      if (depth !== 0) {
        assertSourceMode(stat);
        assertSourceAcl([directoryOrFile]);
      }
      for (const name of readChildren(directoryOrFile, prefixes[depth], budget)) {
        const child = path.join(directoryOrFile, name);
        yield* walk(child, sourceStat(child), depth + 1);
      }
    } else if (stat.isFile() && regex.test(directoryOrFile.replaceAll('\\','/'))) {
      assertSourceMode(stat);
      demand(stat.nlink === 1, 'SOURCE_NOT_TRUSTED');
      demand(++budget.matches <= LIMITS.inventoryFiles, 'SOURCE_LIMIT_EXCEEDED');
      budget.pathBytes += Buffer.byteLength(JSON.stringify(directoryOrFile));
      demand(budget.pathBytes <= LIMITS.batchBytes, 'SOURCE_LIMIT_EXCEEDED');
      yield { file: directoryOrFile, stat };
    }
  }

  let pending = [];
  for (const match of walk(root, rootStat, 0)) {
    if (match.stat === rootStat) {
      yield match;
      continue;
    }
    pending.push(match);
    if (pending.length === 128) {
      assertSourceAcl(pending.map(m => m.file));
      yield* pending;
      pending = [];
    }
  }
  assertSourceAcl(pending.map(m => m.file));
  yield* pending;
}

export function matchFiles(pattern, budget = sourceWalkBudget()) {
  return Array.from(sourceMatches(pattern, budget), match => match.file);
}

export function detect(profiles, {home,project,configDir,env={},platform=process.platform,overrides=null,checkPresence=true}) {
  const budget = sourceWalkBudget();
  if (overrides !== null) {
    demand(Array.isArray(overrides.sources),'INVALID_SOURCES');
    demand(overrides.sources.length <= SOURCE_LIMITS.patterns, 'SOURCE_LIMIT_EXCEEDED');
    return overrides.sources.map(s=>{
      demand(s&&typeof s.ai==='string'&&/^[a-z0-9-]+$/.test(s.ai)&&typeof s.pattern==='string'&&typeof s.enabled==='boolean','INVALID_SOURCES');
      demand(['text','chatgpt-export'].includes(s.adapter||'text'),'INVALID_SOURCES');
      const pattern=expandPath(s.pattern,home,project).replaceAll('{inbox}',path.join(configDir,'inbox'));
      return {...s,pattern,adapter:s.adapter||'text',present:checkPresence&&matchFiles(pattern,budget).length>0};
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
        defaults.push({ai:p.tool,kind,pattern,adapter:p.adapter,enabled:settings.default==='on',present:checkPresence&&matchFiles(pattern,budget).length>0,storage:p.storage});
      }
    }
  }
  return defaults;
}
