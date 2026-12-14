import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { CORPUS_LIMITS, sqliteStore } from '../src/adapters/stores/sqlite-vec.js';
import { mutationQueue, requestSlots, requestWork } from '../src/server/work.js';
import { home } from './helpers.mjs';

test('request work reserves capacity before reading and releases it after errors',async()=>{
 const reserve=requestSlots(1);
 const release=reserve();
 await assert.rejects(()=>requestWork({},new EventEmitter(),reserve,()=>assert.fail('over capacity')),{code:'SERVER_BUSY'});
 release();
 await assert.rejects(()=>requestWork({},new EventEmitter(),reserve,()=>{throw Error('synthetic invalid request');}),/synthetic invalid request/);
 assert.equal(await requestWork({},new EventEmitter(),reserve,()=>42),42);
});

test('disconnecting pending work releases its request slot and discards the callback',async()=>{
 const reserve=requestSlots(1);
 const queue=mutationQueue();
 const first=new AbortController();
 const close=new EventEmitter();
 let finish;
 const running=new Promise(resolve=>{finish=resolve;});
 const current=queue(first.signal,()=>running);
 const detached=requestWork({complete:true},close,reserve,work=>queue(work.signal,()=>assert.fail('disconnected callback')));
 close.emit('close');
 await assert.rejects(detached,{code:'REQUEST_CLOSED'});
 const next=requestWork({complete:true},new EventEmitter(),reserve,work=>queue(work.signal,()=>42));
 finish();
 await current;
 assert.equal(await next,42);
});

test('corpus quota errors roll back both ordinary mutations and rebuild promotion',t=>{
 const root=home(t);
 const path=root+'/memory.db';
 const legacy=new DatabaseSync(path);
 legacy.exec('CREATE TABLE devices(device TEXT PRIMARY KEY,acknowledged INTEGER NOT NULL)');
 const seed=legacy.prepare('INSERT INTO devices VALUES (?,?)');
 for(let i=0;i<CORPUS_LIMITS.devices;i++)seed.run('device-'+i,1);
 legacy.close();
 const store=sqliteStore(path,'hash-v1');t.after(()=>store.close());
 assert.throws(()=>store.transaction(()=>store.touch('new-device')),{code:'CORPUS_LIMIT'});
 const staged=sqliteStore(root+'/staging.db','hash-v1');t.after(()=>staged.close());
 staged.replaceFile('new-device',{ai:'codex-cli',path:'/memory.md',fingerprint:'a'.repeat(64)});
 assert.throws(()=>store.replaceDevice(staged,'new-device',1,()=>{}),{code:'CORPUS_LIMIT'});
 assert.deepEqual(store.files('new-device'),[]);
 assert.equal(store.freshness().length,CORPUS_LIMITS.devices);
 store.transaction(()=>store.touch('device-0'));
 assert.ok(store.status('device-0').known);
});
