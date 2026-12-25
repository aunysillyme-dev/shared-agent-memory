import fs from 'node:fs';
import { sourceMatches } from '../profiles/detect.js';
import { assertSourceMode } from '../lib/source-trust.js';
import { LIMITS } from '../lib/constants.js';
import { demand, SamError, SourceReadError } from '../lib/errors.js';
import { SOURCE_LIMITS, sourceWalkBudget } from './source-limits.js';

function sameIdentity(a, b) {
  return a.dev === b.dev && a.ino === b.ino;
}

function unchanged(a, b) {
  return sameIdentity(a, b) && a.size === b.size && a.mtimeMs === b.mtimeMs;
}

function readSource(file, stat, budget) {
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
    if (!bom && data.includes(0)) return;
    // Use the same open descriptor as the bytes. The walk can predate an edit.
    const modifiedAt = Math.floor(after.mtimeMs);
    return Number.isSafeInteger(modifiedAt) && modifiedAt >= 0 && modifiedAt <= 8640000000000000
      ? { bytes: data, modifiedAt } : { bytes: data };
  } catch (error) {
    if (error instanceof SamError) throw error;
    if (error.code === 'ELOOP' || error.code === 'ENOENT') throw new SamError('SOURCE_CHANGED_DURING_READ');
    throw new SourceReadError(error);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export function read(sources, mapFile = file => file, budget = {walk:sourceWalkBudget(), bytes:0}) {
  const matches = new Map();
  for (const source of sources.filter(s => s.enabled)) {
    for (const { file, stat } of sourceMatches(source.pattern, budget.walk)) {
      matches.set(`${source.ai}\0${file}`, { ai: source.ai, path: file, adapter: source.adapter, stat });
    }
  }
  const files = [];
  for (const { stat, ...file } of matches.values()) {
    const source = readSource(file.path, stat, budget);
    if (source) files.push(mapFile({ ...file, ...source }));
  }
  return files;
}
