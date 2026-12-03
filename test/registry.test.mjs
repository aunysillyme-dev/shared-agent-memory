import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseYaml } from '../src/lib/yaml.js';
test('registry contains all 33 ordered step contracts',()=>{
 const steps=parseYaml(fs.readFileSync('steps/steps.yaml','utf8')).steps;
 assert.equal(steps.length,33);
 steps.forEach((s,i)=>{assert.equal(s.id,i+1); for(const k of ['group','title','what','input','output','rules','failure','module']) assert.ok(s[k],k);});
 assert.deepEqual([...new Set(steps.map(s=>s.group))],['collector','server','search','ops']);
});
test('YAML subset rejects aliases, duplicates and invalid indentation',()=>{
 assert.deepEqual(parseYaml('a:\n  b: ["x"]\n'),{a:{b:['x']}});
 for(const s of ['a: 1\na: 2','a: &x','a:\n\tb: 1','__proto__: 1']) assert.throws(()=>parseYaml(s));
});
test('generated files match registry and profiles',()=>{
 const r=spawnSync(process.execPath,['scripts/gen-docs.mjs','--check'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
});
