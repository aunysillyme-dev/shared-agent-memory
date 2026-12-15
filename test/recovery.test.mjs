import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { home, envFor, configure, startServer, ipcFetch } from './helpers.mjs';
import { collect, snapshot } from '../src/collector/collect.js';
import { loadConfig } from '../src/collector/02-load-config.js';
import { reconcile } from '../src/collector/10-reconcile.js';
import { fileId } from '../src/collector/08-diff.js';
import { rebuild } from '../src/ops/33-rebuild.js';

test('reconcile restores partial loss without resending other agents', () => {
  const files = ['a','a','b'].map((ai,i) => ({ai,path:'/f'+i}));
  const saved = Object.fromEntries(files.map(f => [fileId(f),'v']));
  assert.deepEqual(reconcile(files, [], saved, {a:1,b:1}), files.slice(0,2));
  assert.deepEqual(reconcile(files, [files[0]], saved, {a:1,b:1}), files.slice(0,2));
  assert.deepEqual(reconcile(files, [], saved, {a:2,b:1}), []);
});

async function fixture(t) {
  const d = home(t, 'recovery');
  const {server} = await startServer(t,d);
  const env = envFor(d);
  const files = ['one','two','three'].map(n => d+'/'+n+'.md');
  files.forEach((file,i) => fs.writeFileSync(file, 'Synthetic entry '+i));
  configure(d,server,files.map((pattern,i) => ({ai:i<2?'alpha':'beta',pattern,enabled:true})));
  const config = loadConfig(env);
  const state = () => JSON.parse(fs.readFileSync(config.stateDir+'/fingerprints.json','utf8'));
  const run = async () => JSON.parse(await collect(config,{env}));
  return {files,config,env,state,run};
}

function failRead(t, target, code, times=Infinity, method='openSync') {
  const original = fs[method];
  let attempts = 0;
  const mock = t.mock.method(fs,method,(file,...args) => {
    if (file===target && ++attempts<=times) throw Object.assign(new Error('synthetic failure'),{code});
    return original(file,...args);
  });
  return {attempts:()=>attempts,restore:()=>mock.mock.restore()};
}

test('one transient read failure retries only the affected agent', async t => {
  const {files,run} = await fixture(t);
  const busy = failRead(t,files[1],'EBUSY',1);
  const healthy = failRead(t,files[2],'EBUSY',0);
  assert.equal((await run()).sent,3);
  assert.equal(busy.attempts(),2);
  assert.equal(healthy.attempts(),1);
  assert.equal((await run()).batches,0);
});

test('partial scan preserves every file of the failed agent and commits the healthy one', async t => {
  const {files,config,env,run,state} = await fixture(t);
  await run();
  const old = state();
  fs.writeFileSync(files[0],'Updated alpha');
  fs.writeFileSync(files[2],'Updated beta');
  const busy = failRead(t,files[1],'EAGAIN');
  await assert.rejects(run,/PARTIAL_COLLECTION/);
  assert.equal(busy.attempts(),2);
  const partial = state();
  assert.deepEqual(partial.inventory,old.inventory);
  for (const path of files.slice(0,2)) {
    const key = fileId({ai:'alpha',path});
    assert.equal(partial.fingerprints[key],old.fingerprints[key]);
  }
  const beta = fileId({ai:'beta',path:files[2]});
  assert.notEqual(partial.fingerprints[beta],old.fingerprints[beta]);
  const status = await ipcFetch(config.server,'/status?device='+config.device,
    {headers:{authorization:'Bearer '+config.writeKey}});
  assert.deepEqual((await status.json()).sources,{alpha:2,beta:1});
  await assert.rejects(run,/PARTIAL_COLLECTION/);
  assert.deepEqual(state(),partial);
  for (const options of [{dry:true},{confirm:true}])
    await assert.rejects(rebuild(config,{env,...options}),/UNREADABLE_SOURCE/);
  assert.deepEqual(state(),partial);
  busy.restore();
  assert.equal((await run()).sent,1);
  assert.equal((await run()).sent,0);
});

test('a completely unavailable scan cannot submit an empty inventory or change state',async t=>{
  const {files,config,env,run,state} = await fixture(t);
  await run();
  const old=state();
  const denied=failRead(t,files[0],'EACCES');
  const unavailable=failRead(t,files[2],'ETIMEDOUT',Infinity,'lstatSync');
  await assert.rejects(run,/UNREADABLE_SOURCE/);
  assert.equal(denied.attempts(),1);
  assert.equal(unavailable.attempts(),2);
  assert.throws(()=>snapshot(config,env),/UNREADABLE_SOURCE/);
  assert.deepEqual(state(),old);
});

test('a server missing one file recovers that agent on the next ordinary run', async t => {
  const {files,config,run} = await fixture(t);
  await run();
  const {server,device,writeKey} = config;
  const headers = {authorization:'Bearer '+writeKey};
  const counts = async () => (await (await ipcFetch(server,'/status?device='+device,{headers})).json()).sources;
  const loss = await ipcFetch(server,'/collect',{
    method:'POST', headers,
    body:JSON.stringify({device,inventory:{alpha:[files[0]]},files:[]}),
  });
  assert.equal(loss.status,200);
  assert.deepEqual(await counts(),{alpha:1,beta:1});
  assert.equal((await run()).sent,2);
  assert.deepEqual(await counts(),{alpha:2,beta:1});
  assert.equal((await run()).batches,0);
});

test('partial uploads and unchanged partial scans never mark a new device fresh', async t => {
  const {files,config,run,state} = await fixture(t);
  const stale = async () => {
    const response = await ipcFetch(config.server,'/health',{headers:{authorization:'Bearer '+config.readKey}});
    return (await response.json()).freshness[0].stale;
  };
  const denied = failRead(t,files[1],'EACCES');
  await assert.rejects(run,/PARTIAL_COLLECTION/);
  assert.deepEqual(state().inventory,{beta:[files[2]]});
  assert.equal(await stale(),true);
  await assert.rejects(run,/PARTIAL_COLLECTION/);
  assert.equal(await stale(),true);
  denied.restore();
  assert.equal((await run()).sent,2);
  assert.equal(await stale(),false);
});

test('a partial scan with only removals leaves the store and fingerprints alone', async t => {
  const {files,run,state} = await fixture(t);
  await run();
  const old = state();
  fs.unlinkSync(files[2]);
  failRead(t,files[1],'EACCES');
  await assert.rejects(run,/PARTIAL_COLLECTION/);
  assert.deepEqual(state(),old);
});

test('an untrusted file still stops collection before any agent uploads', async t => {
  const {files,run,state} = await fixture(t);
  await run();
  const old = state();
  fs.writeFileSync(files[0],'Changed alpha');
  fs.chmodSync(files[2],0o666);
  await assert.rejects(run,/SOURCE_NOT_TRUSTED/);
  assert.deepEqual(state(),old);
});

test('a file that vanishes during a retry cannot trigger an accidental deletion', async t => {
  const {files,config,run,state} = await fixture(t);
  await run();
  const old = state();
  fs.writeFileSync(files[2],'New beta entry');
  const open = fs.openSync;
  t.mock.method(fs,'openSync',(file,...args) => {
    if (file === files[1]) {
      fs.unlinkSync(file);
      throw Object.assign(new Error('synthetic busy file'),{code:'EBUSY'});
    }
    return open(file,...args);
  });
  await assert.rejects(run,/PARTIAL_COLLECTION/);
  const counts = async () => {
    const status = await ipcFetch(config.server,'/status?device='+config.device,
      {headers:{authorization:'Bearer '+config.writeKey}});
    return (await status.json()).sources;
  };
  assert.deepEqual(await counts(),{alpha:2,beta:1});
  assert.deepEqual(state().inventory,old.inventory);
  const key = fileId({ai:'beta',path:files[2]});
  assert.notEqual(state().fingerprints[key],old.fingerprints[key]);
  assert.equal((await run()).sent,0);
  assert.deepEqual(await counts(),{alpha:1,beta:1});
});

test('a temporary directory read error is retried before the inventory is sent', async t => {
  const {config,env,run} = await fixture(t);
  config.sources.sources = [{ai:'alpha',pattern:env.HOME+'/*.md',enabled:true}];
  const busy = failRead(t,env.HOME,'ESTALE',1,'opendirSync');
  assert.equal((await run()).sent,3);
  assert.equal(busy.attempts(),2);
});
