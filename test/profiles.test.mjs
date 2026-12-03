import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';
import {loadProfiles,validateSchema} from '../src/profiles/loader.js';import {detect,matchFiles} from '../src/profiles/detect.js';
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
