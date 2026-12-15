import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { demand, SamError, SourceReadError } from './errors.js';

export function sourceStat(target, allowMissing = false) {
  try {
    return fs.lstatSync(target);
  } catch (error) {
    if (allowMissing && error.code === 'ENOENT') return null;
    throw new SourceReadError(error);
  }
}

export function assertSourceMode(stat) {
  demand(['linux', 'darwin'].includes(process.platform) && typeof process.geteuid === 'function', 'SOURCE_TRUST_UNAVAILABLE');
  const trustedOwner = stat.uid === 0 || stat.uid === process.geteuid();
  // In a sticky directory, other users cannot replace a trusted owner's entry.
  const protectedChildren = stat.isDirectory() && (stat.mode & 0o1000) !== 0;
  demand(trustedOwner && ((stat.mode & 0o022) === 0 || protectedChildren), 'SOURCE_NOT_TRUSTED');
}

function assertDarwinAcl(paths) {
  const result = spawnSync('/bin/ls', ['-ldneb', '--', ...paths], {
    encoding: 'utf8', env: { LC_ALL: 'C' }, timeout: 5000, maxBuffer: 1024 * 1024,
  });
  demand(result.status === 0 && !result.error, 'SOURCE_TRUST_UNAVAILABLE');
  // ls escapes nonprinting filename characters. ACL records have their own indented lines.
  const lines = result.stdout.trimEnd().split('\n');
  const acl = lines.filter(line => /^\s/.test(line));
  demand(lines.length - acl.length === paths.length, 'SOURCE_TRUST_UNAVAILABLE');
  for (const entry of acl) {
    demand(/^\s+\d+: /.test(entry), 'SOURCE_TRUST_UNAVAILABLE');
    demand(/\bdeny\b/.test(entry) && !/\ballow\b/.test(entry), 'SOURCE_NOT_TRUSTED');
  }
}

export function assertSourceAcl(paths) {
  if (process.platform !== 'darwin') return;
  let group = [];
  let bytes = 0;
  for (const target of paths) {
    const size = Buffer.byteLength(target) + 1;
    if (bytes + size > 32 * 1024 && group.length) {
      assertDarwinAcl(group);
      group = [];
      bytes = 0;
    }
    group.push(target);
    bytes += size;
  }
  if (group.length) assertDarwinAcl(group);
}

/** Validate the whole chain before opening a directory, file or socket. */
export function trustedPath(target) {
  const absolute = path.resolve(target);
  const parent = path.dirname(absolute);
  const root = path.parse(absolute).root;
  const parts = absolute.slice(root.length).split(path.sep).filter(Boolean);
  let current = root;
  const chain = [];
  let stat = null;
  let parentMode = 0;
  let symlink = false;
  for (const part of ['', ...parts]) {
    current = path.join(current, part);
    stat = sourceStat(current, true);
    if (!stat) break;
    symlink = stat.isSymbolicLink();
    if (symlink) break;
    assertSourceMode(stat);
    if (current === parent) parentMode = stat.mode;
    if (process.platform === 'darwin') chain.push({ path: current, stat });
  }
  if (chain.length) {
    // ACL inspection is out of process. Recheck identity before allowing path use.
    assertSourceAcl(chain.map(component => component.path));
    for (const component of chain) {
      const checked = sourceStat(component.path);
      demand(!checked.isSymbolicLink() && checked.dev === component.stat.dev && checked.ino === component.stat.ino, 'SOURCE_NOT_TRUSTED');
      assertSourceMode(checked);
      if (component.path === parent) parentMode = checked.mode;
      if (stat && !symlink) stat = checked;
    }
  }
  demand(!symlink, 'SYMLINK_REFUSED');
  demand(!stat?.isFile() || (parentMode & 0o022) === 0, 'SOURCE_NOT_TRUSTED');
  return stat;
}
