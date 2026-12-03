import {DatabaseSync} from 'node:sqlite';import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';
import {ensureDir,noLinks} from '../../lib/files.js';import {LIMITS} from '../../lib/constants.js';import {demand} from '../../lib/errors.js';
const require=createRequire(import.meta.url);
export function sqliteStore(file,embedderId){
 ensureDir(path.dirname(file));noLinks(file);
 const db=new DatabaseSync(file,{allowExtension:true});
 try{db.loadExtension(require('sqlite-vec').getLoadablePath());db.enableLoadExtension(false);}catch(e){db.close();throw e;}
 if(file!==':memory:')fs.chmodSync(file,0o600);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY,hash TEXT NOT NULL UNIQUE,text TEXT NOT NULL);
 CREATE VIRTUAL TABLE IF NOT EXISTS vectors USING vec0(embedding float[${LIMITS.dimensions}] distance_metric=cosine);
 CREATE TABLE IF NOT EXISTS files(device TEXT,ai TEXT,path TEXT,fingerprint TEXT,PRIMARY KEY(device,ai,path));
 CREATE TABLE IF NOT EXISTS links(device TEXT,ai TEXT,path TEXT,ordinal INTEGER,document INTEGER REFERENCES documents(id),tags TEXT NOT NULL,PRIMARY KEY(device,ai,path,ordinal),FOREIGN KEY(device,ai,path) REFERENCES files(device,ai,path) ON DELETE CASCADE);
 CREATE INDEX IF NOT EXISTS links_document ON links(document);
 CREATE TABLE IF NOT EXISTS devices(device TEXT PRIMARY KEY,acknowledged INTEGER NOT NULL);`);
 const identity=db.prepare('SELECT value FROM meta WHERE key=?').get('embedder');
 if(identity&&identity.value!==embedderId){db.close();demand(false,'EMBEDDER_MISMATCH');}
 db.prepare('INSERT OR IGNORE INTO meta VALUES (?,?)').run('embedder',embedderId);
 const store={
  db,close:()=>db.close(),
  transaction(operation){db.exec('BEGIN IMMEDIATE');try{const result=operation();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}},
  has:hash=>!!db.prepare('SELECT id FROM documents WHERE hash=?').get(hash),
  files:device=>db.prepare('SELECT ai,path FROM files WHERE device=?').all(device),
  status(device){const sources=Object.fromEntries(db.prepare('SELECT ai,COUNT(*) AS count FROM files WHERE device=? GROUP BY ai').all(device).map(r=>[r.ai,r.count]));return {sources,known:!!db.prepare('SELECT device FROM devices WHERE device=?').get(device)};},
  freshness:()=>db.prepare('SELECT device,acknowledged FROM devices').all(),
  touch:device=>db.prepare('INSERT INTO devices VALUES (?,?) ON CONFLICT(device) DO UPDATE SET acknowledged=excluded.acknowledged').run(device,Date.now()),
  insertDocuments(docs){for(const [hash,entry] of docs){const r=db.prepare('INSERT INTO documents(hash,text) VALUES (?,?)').run(hash,entry.text);db.prepare('INSERT INTO vectors(rowid,embedding) VALUES (?,?)').run(BigInt(r.lastInsertRowid),Buffer.from(new Float32Array(entry.vector).buffer));}},
  replaceFile(device,f){db.prepare('DELETE FROM files WHERE device=? AND ai=? AND path=?').run(device,f.ai,f.path);db.prepare('INSERT INTO files VALUES (?,?,?,?)').run(device,f.ai,f.path,f.fingerprint);},
  insertLinks(device,links){for(const l of links){const doc=db.prepare('SELECT id FROM documents WHERE hash=?').get(l.hash);db.prepare('INSERT INTO links VALUES (?,?,?,?,?,?)').run(device,l.ai,l.path,l.ordinal,doc.id,JSON.stringify(l.tags));}},
  removeFile:(device,ai,p)=>db.prepare('DELETE FROM files WHERE device=? AND ai=? AND path=?').run(device,ai,p),
  prune(){db.exec('DELETE FROM vectors WHERE rowid IN (SELECT id FROM documents WHERE id NOT IN (SELECT document FROM links)); DELETE FROM documents WHERE id NOT IN (SELECT document FROM links)');},
  candidates:()=>db.prepare('SELECT l.device,l.ai,l.path,l.ordinal,l.document,l.tags,d.text FROM links l JOIN documents d ON d.id=l.document').all().map(r=>({...r,tags:JSON.parse(r.tags)})),
  retag(rules){store.transaction(()=>{for(const r of store.candidates()){const tags=rules.filter(rule=>rule.matches(r.path,r.text)).map(rule=>rule.tag);db.prepare('UPDATE links SET tags=? WHERE device=? AND ai=? AND path=? AND ordinal=?').run(JSON.stringify(tags),r.device,r.ai,r.path,r.ordinal);}});},
  nearest(ids,vector,k){
   const results=[];
   for(let i=0;i<ids.length;i+=500){const group=ids.slice(i,i+500);
    // json_each keeps singleton filters from being optimized into a post-KNN equality.
    const sql=`SELECT rowid,distance FROM vectors WHERE embedding MATCH ? AND k=? AND rowid IN (SELECT CAST(value AS INTEGER) FROM json_each(?))`;
    results.push(...db.prepare(sql).all(Buffer.from(new Float32Array(vector).buffer),BigInt(Math.min(k,group.length)),JSON.stringify(group)));}
   return results.sort((a,b)=>a.distance-b.distance||a.rowid-b.rowid).slice(0,k);
  },
  clear(){db.exec('DELETE FROM links; DELETE FROM files; DELETE FROM vectors; DELETE FROM documents; DELETE FROM devices;');}
 };
 return store;
}
