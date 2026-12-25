import { read } from './04-read.js';
import { normalize } from './05-normalize.js';
import { chunk } from './06-chunk.js';
import { fingerprint } from './07-fingerprint.js';
import { inventory } from './09-inventory.js';
import { demand, SourceReadError } from '../lib/errors.js';
import { LIMITS } from '../lib/constants.js';
import { SOURCE_LIMITS, sourceWalkBudget } from './source-limits.js';

// Share limits across agents and retries. A failed attempt still consumed work.
function reader() {
  const budget = {walk:sourceWalkBudget(), bytes:0};
  let textBytes = 0;
  let chunkCount = 0;
  return sources => read(sources, file => {
    const text = normalize(file.bytes, file.adapter);
    textBytes += Buffer.byteLength(text);
    demand(textBytes <= SOURCE_LIMITS.normalizedBytes, 'SOURCE_LIMIT_EXCEEDED');
    const chunks = chunk(text);
    chunkCount += chunks.length;
    demand(chunkCount <= SOURCE_LIMITS.chunks, 'SOURCE_LIMIT_EXCEEDED');
    const entry = { ai:file.ai, path:file.path, fingerprint:fingerprint(file.bytes), chunks };
    if (file.modifiedAt !== undefined) entry.modifiedAt = file.modifiedAt;
    return entry;
  }, budget);
}

function result(device, files, sources) {
  const paths = inventory(files, sources);
  const bytes = Buffer.byteLength(JSON.stringify({device, inventory:paths, files:[]}));
  demand(bytes <= LIMITS.batchBytes, 'INVENTORY_TOO_LARGE');
  return {files, inventory:paths};
}

export function completeScan(device, sources) {
  return result(device, reader()(sources), sources);
}

export async function collectScan(device, sources, previous) {
  const scan = reader();
  const groups = new Map();
  for (const source of sources) {
    if (!groups.has(source.ai)) groups.set(source.ai, []);
    groups.get(source.ai).push(source);
  }
  const blocked = new Set();
  const retry = new Map();
  const files = [];
  function attempt(ai, group, first) {
    try {
      const scanned = scan(group);
      if (!first) {
        // A file can disappear while we wait. Confirm removals on a clean run.
        const paths = new Set(scanned.map(file => file.path));
        const saved = Object.hasOwn(previous, ai) ? previous[ai] : [];
        if (!paths.size || saved.some(path => !paths.has(path))) {
          blocked.add(ai);
          return;
        }
      }
      files.push(...scanned);
    } catch (error) {
      if (!(error instanceof SourceReadError)) throw error;
      if (first && error.retryable) retry.set(ai, group);
      else blocked.add(ai);
    }
  }
  for (const [ai, group] of groups) attempt(ai, group, true);
  if (retry.size) {
    await new Promise(resolve => setTimeout(resolve, 200));
    for (const [ai, group] of retry) attempt(ai, group, false);
  }

  const complete = sources.filter(s => !blocked.has(s.ai));
  demand(!blocked.size || complete.some(s => s.enabled), 'UNREADABLE_SOURCE');
  return {...result(device, files, complete), blocked};
}
