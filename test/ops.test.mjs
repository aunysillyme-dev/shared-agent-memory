import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {PassThrough} from 'node:stream';
import {freshness} from '../src/ops/31-freshness.js';import {alert} from '../src/ops/32-alert.js';import {scheduler} from '../src/ops/scheduler.js';
import {doctor} from '../src/ops/doctor.js';
import {setup} from '../src/ops/setup.js';import {loadConfig} from '../src/collector/02-load-config.js';import {home,envFor,configure,cli,socketEndpoint,startServer} from './helpers.mjs';
test('31 freshness is per device and committed timestamp',()=>{assert.deepEqual(freshness([{device:'a',acknowledged:0},{device:'b',acknowledged:36000000}],36000000).map(x=>x.stale),[true,false]);});
test('32 alert reports failed checks, stale and unknown freshness',()=>{assert.ok(!alert({scanner:true},[]).ok);assert.ok(!alert({scanner:false},[{stale:false}]).ok);assert.ok(alert({scanner:true},[{stale:false}]).ok);});
test('33 full rebuild previews counts and replaces only after all batches pass',async t=>{const d=home(t,'rebuild');fs.mkdirSync(d+'/memories');fs.writeFileSync(d+'/memories/a.md','Synthetic old fern');const {server}=await startServer(t,d);configure(d,server,[{ai:'codex-cli',pattern:d+'/memories/*.md',enabled:true}]);assert.equal(cli(d,['collect']).status,0);const dry=cli(d,['rebuild','--dry']);assert.equal(dry.status,0,dry.stderr);assert.equal(JSON.parse(dry.stdout).files,1);assert.equal(cli(d,['rebuild']).status,1);fs.writeFileSync(d+'/memories/a.md','Synthetic new oak');let r=cli(d,['rebuild','--confirm']);assert.equal(r.status,0,r.stderr);fs.writeFileSync(d+'/memories/a.md',['sk','-proj-','q'.repeat(48)].join(''));r=cli(d,['rebuild','--confirm']);assert.equal(r.status,1);r=cli(d,['search','new oak']);assert.equal(r.status,0,r.stderr);assert.match(JSON.parse(r.stdout).hits[0].data,/new oak/);});
test('scheduler entries use platform catch-up and contain no keys',t=>{const d=home(t);const c=loadConfig(envFor(d));for(const platform of ['darwin','linux','win32']){const s=scheduler(c,platform);assert.ok(s.files.every(f=>!f.text.includes(c.writeKey)));if(platform==='darwin')assert.match(s.files[0].text,/StartCalendarInterval/);if(platform==='linux')assert.match(s.files[1].text,/Persistent=true/);if(platform==='win32')assert.match(s.line,/0 \*\/3/);}});
test('doctor checks all dependencies, keys and device freshness',async t=>{const d=home(t,'doctor');fs.mkdirSync(d+'/memories');fs.writeFileSync(d+'/memories/a.md','Synthetic fern');const {server}=await startServer(t,d);configure(d,server,[{ai:'codex-cli',pattern:d+'/memories/*.md',enabled:true}]);assert.equal(cli(d,['collect']).status,0);const r=cli(d,['doctor','--embedder','hash','--scanner','builtin']);assert.equal(r.status,0,r.stderr);const result=JSON.parse(r.stdout);assert.ok(result.summary.ok);assert.ok(Object.values(result.checks).every(Boolean));});
test('serve refuses matching read and write keys before binding',t=>{const d=home(t);const r=cli(d,['serve','--embedder','hash','--scanner','builtin'],{env:{...envFor(d),SAM_READ_KEY:'synthetic-write'}});assert.equal(r.status,1);assert.match(r.stderr,/KEYS_MUST_DIFFER/);});

test('doctor reports remote dependencies separately from local probes',async t=>{
 const d=home(t,'doctor-remote');
 const server=http.createServer((req,res)=>{
  assert.equal(req.url,'/health');
  res.end(JSON.stringify({scanner:false,embedder:false,freshness:[{device:'fixture',ageMs:5,stale:false}]}));
 });
 const {socketPath,url}=socketEndpoint(t,d);
 await new Promise(resolve=>server.listen(socketPath,resolve));
 try{
  const config=loadConfig({SAM_WRITE_KEY:'synthetic-write',SAM_READ_KEY:'synthetic-read'},d);
  config.server=url;
  const result=await doctor(config,{embedder:'hash',scanner:'builtin'});
  assert.equal(result.checks.scanner,true);
  assert.equal(result.checks.embedder,true);
  assert.equal(result.checks.server,true);
  assert.equal(result.checks.serverScanner,false);
  assert.equal(result.checks.serverEmbedder,false);
  assert.equal(result.summary.ok,false);
  assert.equal(result.summary.devices,1);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('interactive setup previews the paths and selections before any writes',async t=>{
 const d=home(t,'setup-preview');
 const selected=path.join(d,'.codex','AGENTS.md');
 fs.mkdirSync(path.dirname(selected));
 fs.writeFileSync(selected,'synthetic project instructions');
 const config={...loadConfig({},d),project:d};
 const lines=[];
 const input=new PassThrough();
 input.isTTY=true;
 const result=setup(config,{noActivate:true,env:{},output:line=>lines.push(line),input,embedder:'hash',scanner:'builtin'});
 input.end('n\n');
 assert.deepEqual(await result,{cancelled:true});
 assert.ok(JSON.parse(lines[1]).some(source=>source.pattern===selected&&source.ai==='codex-cli'&&source.enabled));
 assert.doesNotMatch(lines.join(''),/synthetic project instructions/);
 assert.equal(fs.existsSync(config.configDir),false);
});
