import fs from 'node:fs';
import { sourceMatches } from '../profiles/detect.js';
import { assertSourceMode } from '../lib/source-trust.js';
import { LIMITS } from '../lib/constants.js';
import { demand, SamError } from '../lib/errors.js';
import { SOURCE_LIMITS, sourceWalkBudget } from './source-limits.js';

function sameIdentity(a, b) {
  return a.dev === b.dev && a.ino === b.ino;
}

function unchanged(a, b) {
  return sameIdentity(a, b) && a.size === b.size && a.mtimeMs === b.mtimeMs;
}

function sourceBytes(file, stat, budget) {
  if (stat.size > LIMITS.fileBytes) return;
  let fd;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const before = fs.fstatSync(fd);
    // The inode's ACL was checked during the walk. Only a trusted owner can change it.
    demand(before.isFile() && before.nlink === 1 && sameIdentity(before, stat), 'SOURCE_CHANGED_DURING_READ');
    assertSourceMode(before);
    if (before.size > LIMITS.fileBytes) return;
    demand(budget.bytes + before.size + 1 <= SOURCE_LIMITS.inputBytes, 'SOURCE_LIMIT_EXCEEDED');
    budget.bytes += before.size + 1;

    const bytes = Buffer.alloc(before.size + 1);
    const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
    const after = fs.fstatSync(fd);
    demand(count === before.size && unchanged(before, after), 'SOURCE_CHANGED_DURING_READ');
    const data = bytes.subarray(0, count);
    const bom = data[0] === 0xff && data[1] === 0xfe || data[0] === 0xfe && data[1] === 0xff;
    if (bom || !data.includes(0)) return data;
  } catch (error) {
    if (error instanceof SamError) throw error;
    if (error.code === 'ELOOP' || error.code === 'ENOENT') throw new SamError('SOURCE_CHANGED_DURING_READ');
    throw new SamError('UNREADABLE_SOURCE');
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export function read(sources, mapFile = file => file) {
  const walkBudget = sourceWalkBudget();
  const matches = new Map();
  for (const source of sources.filter(s => s.enabled)) {
    for (const { file, stat } of sourceMatches(source.pattern, walkBudget)) {
      matches.set(`${source.ai}\0${file}`, { ai: source.ai, path: file, adapter: source.adapter, stat });
    }
  }
  const readBudget = { bytes: 0 };
  const files = [];
  for (const { stat, ...file } of matches.values()) {
    const bytes = sourceBytes(file.path, stat, readBudget);
    if (bytes !== undefined) files.push(mapFile({ ...file, bytes }));
  }
  return files;
}
