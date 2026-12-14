import fs from 'node:fs';
import { demand } from '../lib/errors.js';
import { trustedPath } from '../lib/source-trust.js';
import { inDirectory } from './removal.js';

const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const suffixes = ['', '-wal', '-shm', '-journal'];

function isRebuildArtifact(name) {
  const match = /^rebuild-(.+)\.db(-[a-z]+)?$/.exec(name);
  return match !== null && idPattern.test(match[1]) && suffixes.includes(match[2] ?? '');
}

function inspectArtifact(name, owner) {
  let stat;
  try {
    stat = fs.lstatSync(name);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  demand(stat.isFile() && stat.uid === owner && stat.nlink === 1, 'UNSAFE_REBUILD_ARTIFACT');
  return { name, size: stat.size, dev: stat.dev, ino: stat.ino };
}

function artifacts(owner, id) {
  const names = id === undefined
    ? fs.readdirSync('.').filter(isRebuildArtifact).sort()
    : suffixes.map(suffix => `rebuild-${id}.db${suffix}`);
  return names.map(name => inspectArtifact(name, owner)).filter(artifact => artifact !== null);
}

function withinStateDirectory(stateDir, operation) {
  const verified = trustedPath(stateDir);
  if (verified === null) return null;
  return inDirectory(stateDir, () => {
    const directory = fs.statSync('.');
    const owner = process.geteuid();
    demand(directory.dev === verified.dev && directory.ino === verified.ino, 'REBUILD_DIRECTORY_CHANGED');
    demand(directory.uid === owner && (directory.mode & 0o022) === 0, 'UNSAFE_REBUILD_DIRECTORY');
    return operation(owner);
  });
}

export function listRebuildArtifacts(stateDir) {
  return withinStateDirectory(stateDir, owner => artifacts(owner, undefined)) ?? [];
}

function sameArtifact(first, second) {
  return second !== null && second !== undefined
    && first.name === second.name && first.dev === second.dev && first.ino === second.ino && first.size === second.size;
}

/** The caller holds the server lock and has closed any affected staging database. */
export function discardRebuildArtifacts(stateDir, { id = undefined, expected = undefined } = {}) {
  demand(id === undefined || (typeof id === 'string' && idPattern.test(id)), 'INVALID_REBUILD_ID');
  const discarded = withinStateDirectory(stateDir, owner => {
    const found = artifacts(owner, id);
    if (expected !== undefined) {
      demand(expected.length === found.length && expected.every((file, i) => sameArtifact(file, found[i])), 'REBUILD_ARTIFACT_CHANGED');
    }
    for (const file of found) {
      demand(sameArtifact(file, inspectArtifact(file.name, owner)), 'REBUILD_ARTIFACT_CHANGED');
      fs.unlinkSync(file.name);
    }
    demand(artifacts(owner, id).length === 0, 'REBUILD_ARTIFACT_REMAINS');
    return found.length;
  });
  demand(discarded !== null || !expected?.length, 'REBUILD_ARTIFACT_CHANGED');
  return discarded ?? 0;
}
