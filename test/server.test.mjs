import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import http from 'node:http';import {beforeHomeCleanup,home,ipcFetch,socketEndpoint} from './helpers.mjs';import {sqliteStore} from '../src/adapters/stores/sqlite-vec.js';import {hashEmbedder} from '../src/adapters/embedders/hash.js';import {builtinScanner} from '../src/adapters/scanners/builtin.js';import {gitleaksScanner} from '../src/adapters/scanners/gitleaks.js';
import {authorizeWrite} from '../src/server/15-authorize-write.js';import {validate} from '../src/server/16-validate.js';import {scan} from '../src/server/17-scan.js';import {dedupe} from '../src/server/19-dedupe.js';import {embed,vector} from '../src/server/20-embed.js';import {link} from '../src/server/21-link.js';import {privacy,privacyRules} from '../src/server/22-privacy.js';import {write} from '../src/server/23-write.js';import {remove} from '../src/server/24-remove.js';import {ack} from '../src/server/25-ack.js';import {ingest} from '../src/server/pipeline.js';
import {serve} from '../src/server/serve.js';
import {collect} from '../src/collector/collect.js';
import {rebuild} from '../src/ops/33-rebuild.js';
const f={ai:'codex-cli',path:'/garden.md',fingerprint:'a'.repeat(64),chunks:['fern']};const batch=()=>({device:'synthetic',inventory:{'codex-cli':['/garden.md']},files:[structuredClone(f)]});
function context(t){const d=home(t);const store=sqliteStore(d+'/memory.db','hash-v1');t.after(()=>store.close());return {store,embedder:hashEmbedder(),scanner:builtinScanner(),rules:[]};}
test('15 write authorization accepts only the write key',()=>{assert.ok(authorizeWrite('Bearer write','write'));assert.throws(()=>authorizeWrite('Bearer read','write'),/UNAUTHORIZED/);});
test('16 schema rejects extra fields, control paths and oversized chunks',()=>{assert.ok(validate(batch()));for(const change of [b=>b.extra=true,b=>b.files[0].chunks=['x'.repeat(1501)],b=>b.inventory['codex-cli']=['bad\0path'],b=>b.files.push(b.files[0])]){const b=batch();change(b);assert.throws(()=>validate(b));}});
test('17 scan fails closed and checks inventory paths',async()=>{await assert.rejects(()=>scan(batch(),{available:()=>false}),/SCANNER_UNAVAILABLE/);const b=batch();b.inventory['codex-cli'].push('/.env');await assert.rejects(()=>scan(b,builtinScanner()),/SECRET_DETECTED/);await assert.rejects(()=>scan(b,{available:()=>true,scan:()=>{throw Error('private input');}}),/SCANNER_UNAVAILABLE/);});
test('19 exact chunk dedupe preserves distinct text',()=>assert.equal(dedupe([{chunks:['fern','fern','oak']}]).size,2));
test('20 embed skips existing chunks and validates dimensions',async()=>{let calls=0;const embedded=await embed(new Map([['a','fern'],['b','oak']]),h=>h==='a',{embed:async()=>{calls++;return Array(768).fill(1);}});assert.equal(calls,1);assert.equal(embedded.size,1);assert.throws(()=>vector([1]),/INVALID_VECTOR/);assert.throws(()=>vector(Array(768).fill(NaN)),/INVALID_VECTOR/);});
test('21 links preserve provenance and chunk ordinal',()=>{const links=link([f,{...f,ai:'claude-code'}]);assert.equal(links.length,2);assert.equal(links[0].hash,links[1].hash);assert.equal(links[0].ordinal,0);assert.notEqual(links[0].ai,links[1].ai);});
test('22 privacy matches path or literal content and validates policy',()=>{const rules=privacyRules({rules:[{tag:'private',path:'*garden*',allow:['codex-cli']}]});assert.deepEqual(privacy(link([f]),rules)[0].tags,['private']);assert.throws(()=>privacyRules({rules:[{tag:'x',allow:[]}]}),/INVALID_PRIVACY_RULES/);});
test('23 transaction rolls back every statement on failure',t=>{const c=context(t);assert.throws(()=>write(c.store,()=>{c.store.touch('bad');throw Error('rollback');}));assert.deepEqual(c.store.freshness(),[]);});
test('24 removal prunes orphan vectors and touches only named files',async t=>{const c=context(t);await ingest(batch(),c);write(c.store,()=>remove(c.store,'another',[f]));assert.equal(c.store.files('synthetic').length,1);write(c.store,()=>remove(c.store,'synthetic',[f]));assert.equal(c.store.candidates().length,0);assert.equal(c.store.db.prepare('SELECT COUNT(*) AS n FROM vectors').get().n,0);});
test('25 acknowledgment follows committed writes',async t=>{const c=context(t);const result=await ingest(batch(),c);assert.deepEqual(result,ack([f]));assert.equal(c.store.files('synthetic').length,1);const bad=batch();bad.files[0].chunks=[['sk','-proj-','q'.repeat(48)].join('')];await assert.rejects(()=>ingest(bad,c),/SECRET_DETECTED/);assert.equal(c.store.candidates()[0].text,'fern');});
test('embed failure leaves no files or documents',async t=>{const c=context(t);c.embedder={embed:async()=>{throw Error('offline');}};await assert.rejects(()=>ingest(batch(),c),/EMBEDDER_UNAVAILABLE/);assert.deepEqual(c.store.files('synthetic'),[]);});
test('17 scan catches a token split across chunk boundaries',async()=>{const b=batch();const token=['sk','-proj-','x'.repeat(48)].join('');b.files[0].chunks=[token.slice(0,12),token.slice(12)];await assert.rejects(()=>scan(b,builtinScanner()),/SECRET_DETECTED/);});
test('17 scan catches a token in an unchanged inventory path',async()=>{const b=batch();b.files=[];b.inventory['codex-cli'].push('/'+['sk','-proj-','x'.repeat(48)].join('')+'.md');await assert.rejects(()=>scan(b,builtinScanner()),/SECRET_DETECTED/);});

test('rebuild keeps later collections in sync after success and after a lost commit reply',async t=>{
 const dir=home(t,'rebuild-fingerprints');
 const source=dir+'/memory.md';
 const config={
  home:dir,configDir:dir,stateDir:dir,project:dir,database:dir+'/memory.db',device:'fixture-device',
  readKey:'synthetic-read',writeKey:'synthetic-write',
  sources:{sources:[{ai:'codex-cli',pattern:source,enabled:true}]}
 };
 const {socketPath,url}=socketEndpoint(t,dir);
 config.localSocket=socketPath;
 const server=await serve(config,{embedder:'hash',scanner:'builtin'});
 beforeHomeCleanup(t,()=>new Promise(resolve=>server.close(resolve)));
 config.server=url;
 const sync=async()=>JSON.parse(await collect(config,{env:{}})).sent;
 async function indexed(scope='own'){
  const response=await ipcFetch(config.server,'/search',{
   method:'POST',headers:{authorization:'Bearer synthetic-read','content-type':'application/json'},
   body:JSON.stringify({query:'memory',scope})
  });
  assert.equal(response.status,200);
  return (await response.json()).hits.map(hit=>hit.data);
 }
 fs.writeFileSync(source,'Synthetic memory fern.');
 assert.equal(await sync(),1);
 fs.writeFileSync(source,'Synthetic memory oak.');
 assert.deepEqual(await rebuild(config,{confirm:true,env:{}}),{files:1,chunks:1});
 assert.deepEqual(await indexed(),['Synthetic memory oak.']);
 fs.writeFileSync(source,'Synthetic memory fern.');
 assert.equal(await sync(),1);
 assert.deepEqual(await indexed(),['Synthetic memory fern.']);

 const request=http.request;
 t.mock.method(http,'request',(options,listener)=>{
  if(!options.path.endsWith('/commit'))return request(options,listener);
  const stream=request(options,response=>{
   assert.equal(response.statusCode,200);
   response.once('end',()=>stream.emit('error',Error('Synthetic lost reply after commit')));
   response.resume();
  });
  return stream;
 });
 fs.writeFileSync(source,'Synthetic memory ash.');
 const extra=dir+'/second.md';
 fs.writeFileSync(extra,'Synthetic memory birch.');
 config.sources.sources.push({ai:'claude-code',pattern:extra,enabled:true});
 await assert.rejects(()=>rebuild(config,{confirm:true,env:{}}),/SERVER_UNAVAILABLE/);
 assert.deepEqual((await indexed('all')).sort(),['Synthetic memory ash.','Synthetic memory birch.']);
 config.sources.sources.pop();
 fs.writeFileSync(source,'Synthetic memory fern.');
 assert.equal(await sync(),1);
 assert.deepEqual(await indexed('all'),['Synthetic memory fern.']);
});
