import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';
import {spawnSync} from 'node:child_process';
import {home,envFor,configure,socketEndpoint} from './helpers.mjs';
import {LIMITS} from '../src/lib/constants.js';
import {SOURCE_LIMITS} from '../src/collector/source-limits.js';
import {snapshot} from '../src/collector/collect.js';
import {lock} from '../src/collector/01-lock.js';import {loadConfig} from '../src/collector/02-load-config.js';import {discover} from '../src/collector/03-discover.js';import {read} from '../src/collector/04-read.js';import {normalize} from '../src/collector/05-normalize.js';import {chunk} from '../src/collector/06-chunk.js';import {fingerprint} from '../src/collector/07-fingerprint.js';import {diff,fileId} from '../src/collector/08-diff.js';import {inventory} from '../src/collector/09-inventory.js';import {reconcile} from '../src/collector/10-reconcile.js';import {pack} from '../src/collector/11-pack.js';import {send} from '../src/collector/12-send.js';import {save,acknowledgedState} from '../src/collector/13-save.js';import {log} from '../src/collector/14-log.js';
test('01 lock excludes overlap and releases ownership',t=>{const d=home(t);const release=lock(d);assert.throws(()=>lock(d),/COLLECTOR_LOCKED/);release();lock(d)();});
test('02 config respects XDG and keeps keys in memory',t=>{const d=home(t);const env=envFor(d);const config=loadConfig(env);assert.equal(config.stateDir,d+'/.state/shared-agent-memory');assert.equal(config.writeKey,'synthetic-write');assert.throws(()=>loadConfig({...env,SAM_READ_KEY:env.SAM_WRITE_KEY}),/KEYS_MUST_DIFFER/);});
test('03 discover uses explicit overrides',t=>{const d=home(t);configure(d,undefined,[{ai:'synthetic',pattern:d+'/*.md',enabled:true}]);const c=loadConfig(envFor(d));assert.equal(discover(c,envFor(d))[0].ai,'synthetic');});
test('04 read caps, binary and symlink exclusion, sources remain unchanged',t=>{const d=home(t);fs.writeFileSync(d+'/a.md','test');fs.writeFileSync(d+'/b.md',Buffer.from([0,1]));fs.writeFileSync(d+'/big.md','x'.repeat(262145));fs.symlinkSync(d+'/a.md',d+'/link.md');const result=read([{ai:'synthetic',pattern:d+'/*.md',enabled:true}]);assert.equal(result.length,1);assert.equal(fs.readFileSync(d+'/a.md','utf8'),'test');});
test('05 normalize BOM, line endings, frontmatter and exports',()=>{assert.equal(normalize(Buffer.from('\ufeff---\r\ntype: memory\r\n---\r\nText\r\n')),'Text\n');assert.equal(normalize(Buffer.from([255,254,65,0])),'A');assert.throws(()=>normalize(Buffer.from([255])),/INVALID_ENCODING/);const data=[{mapping:{a:{message:{content:{parts:['garden',{ignore:true}]}}}}}];assert.equal(normalize(Buffer.from(JSON.stringify(data)),'chatgpt-export'),'garden');});
test('05 normalize stops at the first closing delimiter, even for empty frontmatter', () => {
  const body = 'First section\n---\nSecond section\n';
  assert.equal(normalize(Buffer.from('---\n---\n' + body)), body);
  assert.equal(normalize(Buffer.from('---\r\n---\r\nText')), 'Text');
  assert.equal(normalize(Buffer.from('---\n---')), '');
  assert.equal(normalize(Buffer.from('---\ntitle: note\n---\n' + body)), body);
  assert.equal(normalize(Buffer.from('---\nNo closing line')), '---\nNo closing line');
});
test('06 chunk preserves text and obeys cap',()=>{const s='# Header\n\n'+('long paragraph\n\n'.repeat(300));const chunks=chunk(s);assert.equal(chunks.join(''),s);assert.ok(chunks.every(s=>s.length<=1500));assert.deepEqual(chunk(''),[]);});
test('07 fingerprint is SHA-256 over original bytes',()=>assert.equal(fingerprint(Buffer.from('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
test('08 diff includes only unacknowledged or changed files',()=>{const f={ai:'test',path:'/a',fingerprint:'v'};assert.deepEqual(diff([f],{[fileId(f)]:'v'}),[]);assert.deepEqual(diff([f],{}),[f]);});
test('09 inventory includes unchanged and empty selected AI',()=>assert.deepEqual({...inventory([{ai:'a',path:'/z'},{ai:'a',path:'/z'}],[{ai:'b',enabled:true}])},{b:[],a:['/z']}));
test('10 reconcile resends a remembered source emptied on the server',()=>{const f={ai:'a',path:'/a'};assert.deepEqual(reconcile([f],[],{'a\0/a':'v'},{a:0}),[f]);});
test('11 pack enforces bytes, chunks and complete files',()=>{const f={ai:'a',path:'/a',chunks:['x']};assert.equal(pack('d',{a:['/a']},[f,f],{batchBytes:1000,batchChunks:1}).length,2);assert.throws(()=>pack('d',{a:['/a']},[{...f,chunks:['x','y']}],{batchBytes:1000,batchChunks:1}),/FILE_TOO_LARGE/);});
test('12 send uses header keys and applies acknowledgments',async t=>{
 const {socketPath,url}=socketEndpoint(t);
 let called=false;const server=http.createServer((req,res)=>{assert.equal(req.headers.authorization,'Bearer synthetic-write');assert.equal(req.url,'/collect');res.end(JSON.stringify({acknowledged:[]}));});await new Promise(r=>server.listen(socketPath,r));t.after(()=>server.close());
 await send(url,'synthetic-write',[{device:'d',inventory:{},files:[]}],()=>called=true);assert.ok(called);
});
test('13 save advances acknowledged files only',t=>{const d=home(t);const a={ai:'a',path:'/a',fingerprint:'x'},b={ai:'a',path:'/b',fingerprint:'y'};const state=acknowledgedState({},[a,b],[a],{a:['/a','/b']});assert.equal(state[fileId(a)],'x');assert.ok(!state[fileId(b)]);save(d+'/state.json',state);assert.deepEqual(JSON.parse(fs.readFileSync(d+'/state.json')),state);assert.throws(()=>acknowledgedState({},[a],[b],{}),/INVALID_ACK/);});
test('14 log contains counts only',()=>assert.equal(log({files:2,chunks:3,batches:1,sent:2,text:'private'}),'{"files":2,"chunks":3,"batches":1,"sent":2}'));
test('09 inventory retains explicitly disabled AIs as empty inventories',()=>assert.deepEqual({...inventory([{ai:'a',path:'/x'}],[{ai:'a',enabled:true},{ai:'b',enabled:false}])},{a:['/x'],b:[]}));
test('04 unreadable input aborts instead of sending an incomplete inventory',t=>{const d=home(t);fs.writeFileSync(d+'/a.md','synthetic');const open=fs.openSync;fs.openSync=function(p,...args){if(p===d+'/a.md'){const e=new Error('synthetic unreadable');e.code='EACCES';throw e;}return open(p,...args);};try{assert.throws(()=>read([{ai:'synthetic',pattern:d+'/*.md',enabled:true}]),/UNREADABLE_SOURCE/);}finally{fs.openSync=open;}});

test('03 overrides avoid default sources and collection skips disabled ones', t => {
  const d = home(t, 'overrides');
  const selected = d + '/selected.md';
  const ignored = d + '/ignored.md';
  const defaultSource = d + '/.claude/CLAUDE.md';
  fs.mkdirSync(d + '/.claude');
  for (const file of [selected, ignored, defaultSource]) fs.writeFileSync(file, 'Synthetic text');
  const overrides = [{ai:'synthetic',pattern:selected,enabled:true}];
  configure(d, undefined, overrides);
  const config = loadConfig({XDG_CONFIG_HOME:d+'/.config',XDG_STATE_HOME:d+'/.state'},d);

  const lstat = fs.lstatSync;
  const denied = new Set([defaultSource, ignored]);
  const mock = t.mock.method(fs, 'lstatSync', (file, ...args) => {
    if (denied.has(file)) throw Object.assign(new Error('synthetic unreadable'), {code:'EACCES'});
    return lstat(file, ...args);
  });
  try {
    assert.deepEqual(discover(config, {}).map(s => s.pattern), [selected]);
    const sources = {sources:[...overrides,{ai:'disabled',pattern:ignored,enabled:false}]};
    const result = snapshot({...config,sources}, {});
    assert.deepEqual(result.files.map(f => f.path), [selected]);
    assert.deepEqual({...result.inventory}, {synthetic:[selected],disabled:[]});
    denied.add(selected);
    assert.throws(() => snapshot({...config,sources}, {}), /UNREADABLE_SOURCE/);
  } finally {
    mock.mock.restore();
  }
});

test('06 chunks preserve a Unicode character at the length boundary', () => {
  const text = 'a'.repeat(1499) + '🍀' + 'b'.repeat(1499) + '𠮷';
  const chunks = chunk(text);
  assert.ok(chunks.every(part => part.length <= 1500 && part.isWellFormed()));
  assert.equal(chunks.map(part => Buffer.from(part).toString('utf8')).join(''), text);
  assert.throws(() => chunk('🍀', 1), /INVALID_CHUNK_LIMIT/);
});

test('04 collection refuses a shared writable ancestor before opening any source', t => {
  const d = home(t, 'ownership');
  const shared = d + '/shared';
  const file = shared + '/private/input.md';
  fs.mkdirSync(shared + '/private', {recursive:true});
  fs.writeFileSync(file, 'Synthetic private input');
  const sources = [{ai:'synthetic',pattern:file,enabled:true}];
  assert.equal(read(sources)[0].bytes.toString(), 'Synthetic private input');

  fs.chmodSync(shared, 0o770);
  const open = fs.openSync;
  const mock = t.mock.method(fs, 'openSync', (candidate, ...args) => {
    assert.notEqual(candidate, file);
    return open(candidate, ...args);
  });
  try {
    assert.throws(() => read(sources), /SOURCE_NOT_TRUSTED/);
    assert.throws(() => read([{...sources[0],pattern:d+'/**/*.md'}]), /SOURCE_NOT_TRUSTED/);
  } finally {
    mock.mock.restore();
  }
});

test('04 the aggregate byte budget applies before allocating the next input buffer', t => {
  const d = home(t, 'read-budget');
  const fits = Math.floor(SOURCE_LIMITS.inputBytes / (LIMITS.fileBytes + 1));
  for (let i = 0; i <= fits; i++) {
    const file = `${d}/${String(i).padStart(4, '0')}.md`;
    fs.writeFileSync(file, '');
    fs.truncateSync(file, LIMITS.fileBytes);
  }
  const readSync = fs.readSync;
  let reads = 0;
  const mock = t.mock.method(fs, 'readSync', (...args) => {
    reads++;
    return readSync(...args);
  });
  try {
    assert.throws(() => read([{ai:'synthetic',pattern:d+'/*.md',enabled:true}]), /SOURCE_LIMIT_EXCEEDED/);
    assert.equal(reads, fits);
  } finally {
    mock.mock.restore();
  }
});

test('04 a writable sticky parent is usable only through a protected subdirectory', t => {
  const d = home(t, 'sticky-parent');
  const shared = d + '/shared';
  fs.mkdirSync(shared + '/private', {recursive:true,mode:0o700});
  fs.writeFileSync(shared + '/direct.md', 'Direct test input');
  fs.writeFileSync(shared + '/private/input.md', 'Private test input');
  fs.chmodSync(shared, 0o1777);
  const sources = pattern => [{ai:'synthetic',pattern,enabled:true}];
  assert.throws(() => read(sources(shared + '/direct.md')), /SOURCE_NOT_TRUSTED/);
  assert.throws(() => read(sources(shared + '/**/*.md')), /SOURCE_NOT_TRUSTED/);
  assert.equal(read(sources(shared + '/private/*.md'))[0].bytes.toString(), 'Private test input');
});

test('04 macOS collects only through trusted ACLs', {skip:process.platform !== 'darwin'}, t => {
  const d = home(t, 'source-acl');
  const directory = d + '/selected';
  const file = directory + '/input.md';
  fs.mkdirSync(directory, {mode:0o700});
  fs.writeFileSync(file, 'Synthetic input');
  const sources = [{ai:'synthetic',pattern:file,enabled:true}];
  assert.equal(read(sources).length, 1);

  const grant = spawnSync('/bin/chmod', ['+a', 'group:everyone allow add_file,delete_child', directory], {encoding:'utf8'});
  assert.equal(grant.status, 0, grant.stderr);
  assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
  assert.throws(() => read(sources), /SOURCE_NOT_TRUSTED/);
});

test('11 packing measures encoded JSON and the separator between files', () => {
  const inventory = {a:['/🍀']};
  const files = [{ai:'a',path:'/🍀',chunks:['quote \"\n']},{ai:'a',path:'/b',chunks:['b']}];
  const expected = {device:'d',inventory,files};
  const bytes = Buffer.byteLength(JSON.stringify(expected));
  assert.deepEqual(pack('d', inventory, files, {batchBytes:bytes,batchChunks:2}), [expected]);
  assert.equal(pack('d', inventory, files, {batchBytes:bytes-1,batchChunks:2}).length, 2);
});
