import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {home,cli} from './helpers.mjs';
test('uninstall preserves an edited setup file',t=>{const d=home(t,'uninstall');let r=cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']);assert.equal(r.status,0,r.stderr);const file=d+'/.config/shared-agent-memory/sources.yaml';fs.appendFileSync(file,'\n# User edit\n');r=cli(d,['uninstall']);assert.equal(r.status,0,r.stderr);assert.ok(fs.existsSync(file));assert.match(r.stdout,/keep edited/);});
import path from 'node:path';import {loadConfig} from '../src/collector/02-load-config.js';import {envFor} from './helpers.mjs';import {setup} from '../src/ops/setup.js';import {uninstall} from '../src/ops/uninstall.js';import {restore} from '../src/ops/restore.js';import {removeMatching} from '../src/ops/removal.js';import {sha256} from '../src/lib/files.js';
test('uninstall dry-run output matches removal and leaves zero setup files',t=>{const d=home(t,'uninstall-clean');let r=cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']);assert.equal(r.status,0,r.stderr);const manifestPath=d+'/.config/shared-agent-memory/manifest.json';const files=JSON.parse(fs.readFileSync(manifestPath)).files;const dry=cli(d,['uninstall','--dry']);assert.equal(dry.status,0,dry.stderr);assert.ok(files.every(f=>fs.existsSync(f.path)));const real=cli(d,['uninstall']);assert.equal(real.status,0,real.stderr);assert.equal(real.stdout,dry.stdout);assert.ok(files.every(f=>!fs.existsSync(f.path)));assert.ok(!fs.existsSync(manifestPath));});
test('uninstall missing manifest exits 2 and names its path',t=>{const d=home(t);const r=cli(d,['uninstall']);assert.equal(r.status,2);assert.match(r.stderr,/MISSING_MANIFEST:/);assert.ok(r.stderr.includes(d+'/.config/shared-agent-memory/manifest.json'));});
test('uninstall keeps the database by default',t=>{const d=home(t);assert.equal(cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']).status,0);const database=d+'/.state/shared-agent-memory/memory.db';fs.writeFileSync(database,'synthetic database');assert.equal(cli(d,['uninstall']).status,0);assert.equal(fs.readFileSync(database,'utf8'),'synthetic database');});
test('uninstall purge encrypts and proves a backup before removing database',t=>{const d=home(t);assert.equal(cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']).status,0);const state=d+'/.state/shared-agent-memory';fs.writeFileSync(state+'/memory.db','synthetic database');const r=cli(d,['uninstall','--purge']);assert.equal(r.status,0,r.stderr);assert.ok(!fs.existsSync(state+'/memory.db'));assert.ok(fs.existsSync(state+'/purge-backup.enc'));assert.ok(!fs.readFileSync(state+'/purge-backup.enc','utf8').includes('synthetic database'));const restored=cli(d,['restore']);assert.equal(restored.status,0,restored.stderr);const location=JSON.parse(restored.stdout).directory;assert.equal(fs.readFileSync(location+'/memory.db','utf8'),'synthetic database');});
test('removal keeps a swapped file and acts within a pinned parent',t=>{const d=home(t,'swap');const dir=d+'/owned';fs.mkdirSync(dir);const file=dir+'/file';fs.writeFileSync(file,'original');let result=removeMatching(file,sha256('original'),{beforeRemove:()=>{fs.renameSync('file','saved');fs.symlinkSync('saved','file');}});assert.equal(result,'edited');assert.equal(fs.readFileSync(dir+'/saved','utf8'),'original');fs.unlinkSync(file);fs.renameSync(dir+'/saved',file);
 const other=d+'/other';fs.mkdirSync(other);fs.writeFileSync(other+'/file','other');result=removeMatching(file,sha256('original'),{beforeRemove:()=>{fs.renameSync(dir,d+'/moved');fs.symlinkSync(other,dir);}});assert.equal(result,'removed');assert.equal(fs.readFileSync(other+'/file','utf8'),'other');assert.ok(!fs.existsSync(d+'/moved/file'));
});
test('uninstall can remove files when edited source config is invalid',t=>{const d=home(t);assert.equal(cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']).status,0);const config=d+'/.config/shared-agent-memory/config.json';fs.writeFileSync(config,'invalid JSON user edit');const r=cli(d,['uninstall']);assert.equal(r.status,0,r.stderr);assert.equal(fs.readFileSync(config,'utf8'),'invalid JSON user edit');});
test('purge refuses an active writer without deleting stored data',async t=>{const d=home(t);assert.equal(cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']).status,0);const state=d+'/.state/shared-agent-memory';fs.writeFileSync(state+'/memory.db','synthetic');fs.writeFileSync(state+'/server.lock','synthetic process');const r=cli(d,['uninstall','--purge']);assert.equal(r.status,1);assert.match(r.stderr,/SERVER_LOCKED/);assert.equal(fs.readFileSync(state+'/memory.db','utf8'),'synthetic');assert.ok(!fs.existsSync(state+'/collector.lock'));});
test('uninstall refuses a manifest naming an unrelated file',t=>{const d=home(t);assert.equal(cli(d,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']).status,0);const conf=d+'/.config/shared-agent-memory';fs.writeFileSync(conf+'/unrelated.txt','synthetic user file');const p=conf+'/manifest.json';const m=JSON.parse(fs.readFileSync(p));m.files.push({path:conf+'/unrelated.txt',sha256:sha256('synthetic user file')});fs.writeFileSync(p,JSON.stringify(m));const r=cli(d,['uninstall']);assert.equal(r.status,1);assert.match(r.stderr,/INVALID_MANIFEST_PATH/);assert.equal(fs.readFileSync(conf+'/unrelated.txt','utf8'),'synthetic user file');});

const setupFixture={yes:true,noActivate:true,platform:'darwin',env:{},output:()=>{},embedder:'hash',scanner:'builtin'};
const uninstallFixture={platform:'darwin',output:()=>{}};

test('uninstall removes owned files after the state directory is already gone',async t=>{
 const d=home(t,'uninstall-without-state');
 const config={...loadConfig(envFor(d),d),project:d};
 const {manifest}=await setup(config,setupFixture);
 const files=JSON.parse(fs.readFileSync(manifest,'utf8')).files;
 fs.rmdirSync(config.stateDir);

 const preview=await uninstall(config,{...uninstallFixture,dry:true});
 const result=await uninstall(config,uninstallFixture);
 assert.deepEqual(result,preview);
 assert.ok(files.every(({path:file})=>!fs.existsSync(file)));
 assert.equal(fs.existsSync(manifest),false);
 assert.equal(fs.existsSync(config.stateDir),false);
});

test('retrying an interrupted purge retains the original verified backup',async t=>{
 const d=home(t,'purge-retry');
 const config={...loadConfig(envFor(d),d),project:d};
 await setup(config,setupFixture);
 const fingerprints=path.join(config.stateDir,'fingerprints.json');
 const backup=path.join(config.stateDir,'purge-backup.enc');
 fs.writeFileSync(config.database,'synthetic original database');
 fs.writeFileSync(fingerprints,'synthetic fingerprints');

 const unlinkSync=fs.unlinkSync;
 fs.unlinkSync=(file,...args)=>{
  if(process.cwd()===config.stateDir&&file==='fingerprints.json')throw new Error('synthetic interrupted removal');
  return unlinkSync(file,...args);
 };
 const options={...uninstallFixture,purge:true};
 try{await assert.rejects(uninstall(config,options),/synthetic interrupted removal/);}
 finally{fs.unlinkSync=unlinkSync;}
 assert.equal(fs.existsSync(config.database),false);
 assert.equal(fs.existsSync(fingerprints),true);
 const originalBackup=fs.readFileSync(backup);

 fs.writeFileSync(fingerprints,'synthetic changes after interruption');
 await assert.rejects(uninstall(config,options),/PURGE_BACKUP_MISMATCH/);
 assert.deepEqual(fs.readFileSync(backup),originalBackup);
 assert.equal(fs.readFileSync(fingerprints,'utf8'),'synthetic changes after interruption');

 fs.writeFileSync(fingerprints,'synthetic fingerprints');
 await uninstall(config,options);
 assert.deepEqual(fs.readFileSync(backup),originalBackup);
 const recovered=restore(config);
 assert.equal(fs.readFileSync(path.join(recovered.directory,'memory.db'),'utf8'),'synthetic original database');
 assert.equal(fs.readFileSync(path.join(recovered.directory,'fingerprints.json'),'utf8'),'synthetic fingerprints');
});
