import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';
import {home} from './helpers.mjs';
import {loadProfiles,validateSchema} from '../src/profiles/loader.js';import {detect,matchFiles} from '../src/profiles/detect.js';
import {SOURCE_LIMITS,sourceWalkBudget} from '../src/collector/source-limits.js';
const profiles=loadProfiles();
test('profiles validate and fixtures follow documented layouts',()=>{
 assert.equal(profiles.length,4);
 for(const p of profiles){const home=path.resolve('profiles/fixtures',p.tool,'home');const results=detect([p],{home,project:home+'/project',configDir:home,platform:'linux'});assert.ok(results.some(s=>s.present),p.tool);assert.ok(results.filter(s=>s.kind==='transcripts').every(s=>!s.enabled));}
});
test('profile schema rejects bad kinds and transcript defaults',()=>{
 const p=structuredClone(profiles[0]);p.kinds.transcripts={default:'on',paths:{linux:['~/fake']}};
 const schema=JSON.parse((awaitImportSchema()));assert.throws(()=>validateSchema(p,schema));
});
import fs from 'node:fs';function awaitImportSchema(){return fs.readFileSync('schemas/profile.schema.json','utf8');}
test('folder environment and user overrides win',()=>{
 const home=path.resolve('profiles/fixtures/codex-cli/home');
 const options={home,project:home+'/project',configDir:home,platform:'linux',env:{CODEX_HOME:home+'/.codex'}};
 assert.ok(detect(profiles.filter(p=>p.tool==='codex-cli'),options).some(s=>s.pattern===home+'/.codex/AGENTS.md'&&s.present));
 assert.deepEqual(detect(profiles,{...options,overrides:{sources:[]}}),[]);
 assert.equal(matchFiles(home+'/.codex/*.md').length,1);
});

test('source globs descend only where the pattern can match', t => {
  const d = home(t, 'glob');
  const shallow = d + '/simple';
  const nested = d + '/projects';
  fs.mkdirSync(shallow + '/folder.md', {recursive:true});
  fs.mkdirSync(nested + '/sample/ignored', {recursive:true});
  fs.mkdirSync(nested + '/sample/memory/deeper', {recursive:true});
  fs.writeFileSync(shallow + '/top.md', 'Synthetic top-level fixture');
  fs.writeFileSync(nested + '/sample/memory/direct.md', 'Synthetic direct fixture');
  fs.writeFileSync(nested + '/sample/memory/deeper/child.md', 'Synthetic nested fixture');
  fs.writeFileSync(nested + '/sample/not-memory.md', 'Synthetic outside fixture');

  const opendir = fs.opendirSync;
  const mock = t.mock.method(fs, 'opendirSync', (dir, ...args) => {
    if (dir === shallow + '/folder.md' || dir === nested + '/sample/ignored') {
      throw Object.assign(new Error('synthetic unreadable directory'), {code:'EACCES'});
    }
    return opendir(dir, ...args);
  });
  try {
    assert.deepEqual(matchFiles(shallow + '/*.md'), [shallow + '/top.md']);
    assert.deepEqual(matchFiles(nested + '/*/memory/**/*.md'), [
      nested + '/sample/memory/deeper/child.md',
      nested + '/sample/memory/direct.md',
    ]);
    assert.deepEqual(matchFiles(shallow + '/folder.md'), []);
  } finally {
    mock.mock.restore();
  }
});

test('recursive source traversal caps depth and counts even unmatched entries', t => {
  const d = home(t, 'walk-budget');
  fs.mkdirSync(d + '/' + 'a/'.repeat(SOURCE_LIMITS.depth + 1), {recursive:true});
  assert.throws(() => matchFiles(d + '/**/*.md'), /SOURCE_LIMIT_EXCEEDED/);

  fs.writeFileSync(d + '/ignored.txt', 'Synthetic ignored input');
  const budget = sourceWalkBudget();
  budget.entries = SOURCE_LIMITS.directoryEntries - 1;
  assert.throws(() => matchFiles(d + '/*.md', budget), /SOURCE_LIMIT_EXCEEDED/);
});
