import {chunkTimes} from './chunk-times.js';
import {DatabaseSync} from 'node:sqlite';import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';
import {ensureDir,noLinks} from '../../lib/files.js';import {LIMITS} from '../../lib/constants.js';import {demand,SamError} from '../../lib/errors.js';
const require=createRequire(import.meta.url);
export const CORPUS_LIMITS=Object.freeze({devices:32,files:20000,links:50000,documents:50000,textBytes:32*1024*1024});
const databaseBytes=256*1024*1024;
const queryPageSize=500;

function* pagedRows(statement,...params){
 let after=0;
 while(true){
  const rows=statement.all(...params,after,queryPageSize);
  if(!rows.length)return;
  yield* rows;
  after=rows.at(-1).cursor;
 }
}

function initializeUsage(db){
 db.exec(`CREATE TABLE IF NOT EXISTS corpus_usage(
  id INTEGER PRIMARY KEY CHECK(id=1), devices INTEGER NOT NULL, files INTEGER NOT NULL,
  links INTEGER NOT NULL, documents INTEGER NOT NULL, textBytes INTEGER NOT NULL
 );
 INSERT OR IGNORE INTO corpus_usage
 SELECT 1,(SELECT count(*) FROM devices),(SELECT count(*) FROM files),(SELECT count(*) FROM links),
  (SELECT count(*) FROM documents),(SELECT coalesce(sum(octet_length(text)),0) FROM documents)
 WHERE NOT EXISTS (SELECT 1 FROM corpus_usage WHERE id=1);`);
 for(const table of ['devices','files','links','documents']){
  const document=table==='documents';
  db.exec(`CREATE TRIGGER IF NOT EXISTS corpus_${table}_insert AFTER INSERT ON ${table} BEGIN
   UPDATE corpus_usage SET ${table}=${table}+1${document?',textBytes=textBytes+octet_length(new.text)':''} WHERE id=1;
  END;
  CREATE TRIGGER IF NOT EXISTS corpus_${table}_delete AFTER DELETE ON ${table} BEGIN
   UPDATE corpus_usage SET ${table}=${table}-1${document?',textBytes=textBytes-octet_length(old.text)':''} WHERE id=1;
  END;`);
 }
 db.exec(`CREATE TRIGGER IF NOT EXISTS corpus_documents_text AFTER UPDATE OF text ON documents BEGIN
  UPDATE corpus_usage SET textBytes=textBytes+octet_length(new.text)-octet_length(old.text) WHERE id=1;
 END;
 PRAGMA max_page_count=${Math.floor(databaseBytes/db.prepare('PRAGMA page_size').get().page_size)};
 PRAGMA journal_size_limit=${8*1024*1024};`);
}

function visibleWhere({device,source,tags}){
 const conditions=[`NOT EXISTS (
  SELECT 1 FROM json_each(l.tags) AS tag
  WHERE tag.type<>'text' OR tag.value NOT IN (SELECT value FROM json_each(?))
 )`];
 const values=[tags];
 if(device){conditions.push('l.device=?');values.push(device);}
 if(source!==null){conditions.push('l.ai=?');values.push(source);}
 return {where:conditions.join(' AND '),values};
}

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
 let times;
 try{initializeUsage(db);times=chunkTimes(db);}catch(e){db.close();throw e;}
 const usageRow=db.prepare('SELECT devices,files,links,documents,textBytes FROM corpus_usage WHERE id=1');
 const store={
  db,close:()=>db.close(),
  transaction(operation){
   db.exec('BEGIN IMMEDIATE');
   try{
    const before=usageRow.get();
    const result=operation();
    const after=usageRow.get();
    // Existing data above a new quota remains intact; only growth above it is refused.
    for(const [field,limit] of Object.entries(CORPUS_LIMITS))demand(after[field]<=Math.max(limit,before[field]),'CORPUS_LIMIT',507);
    db.exec('COMMIT');return result;
   }catch(e){
    // SQLITE_FULL can already have rolled back the transaction.
    try{db.exec('ROLLBACK');}catch{}
    if(e.errcode===13)throw new SamError('CORPUS_LIMIT',507);
    throw e;
   }
  },
  has:hash=>!!db.prepare('SELECT id FROM documents WHERE hash=?').get(hash),
  files:device=>db.prepare('SELECT ai,path FROM files WHERE device=?').all(device),
  scopedFiles(device,sources){
   const rows=db.prepare('SELECT ai,path FROM files WHERE device=? AND ai IN (SELECT value FROM json_each(?)) LIMIT ?')
    .all(device,JSON.stringify(sources),CORPUS_LIMITS.files+1);
   demand(rows.length<=CORPUS_LIMITS.files,'CORPUS_LIMIT',507);return rows;
  },
  status(device){
   const rows=db.prepare('SELECT ai,COUNT(*) AS count FROM files WHERE device=? GROUP BY ai LIMIT ?').all(device,CORPUS_LIMITS.files+1);
   demand(rows.length<=CORPUS_LIMITS.files,'CORPUS_LIMIT',507);
   const sources=Object.fromEntries(rows.map(row=>[row.ai,row.count]));
   return {supportsModifiedAt:true,sources,known:!!db.prepare('SELECT device FROM devices WHERE device=?').get(device)};
  },
  freshness(){
   demand(usageRow.get().devices<=CORPUS_LIMITS.devices,'CORPUS_LIMIT',507);
   return db.prepare('SELECT device,acknowledged FROM devices').all();
  },
  touch(device,partial=false){
   // Count new devices against the quota, but only full scans advance freshness.
   if(partial)return db.prepare('INSERT OR IGNORE INTO devices VALUES (?,0)').run(device);
   return db.prepare('INSERT INTO devices VALUES (?,?) ON CONFLICT(device) DO UPDATE SET acknowledged=excluded.acknowledged').run(device,Date.now());
  },
  insertDocuments(docs){for(const [hash,entry] of docs){const r=db.prepare('INSERT INTO documents(hash,text) VALUES (?,?)').run(hash,entry.text);db.prepare('INSERT INTO vectors(rowid,embedding) VALUES (?,?)').run(BigInt(r.lastInsertRowid),Buffer.from(new Float32Array(entry.vector).buffer));}},
  replaceFile(device,f){db.prepare('DELETE FROM files WHERE device=? AND ai=? AND path=?').run(device,f.ai,f.path);db.prepare('INSERT INTO files VALUES (?,?,?,?)').run(device,f.ai,f.path,f.fingerprint);},
  insertLinks(device,links){
   const lookup=db.prepare('SELECT id FROM documents WHERE hash=?');
   const insert=db.prepare('INSERT INTO links VALUES (?,?,?,?,?,?)');
   const now=Date.now();
   for(const link of links){
    const doc=lookup.get(link.hash);
    insert.run(device,link.ai,link.path,link.ordinal,doc.id,JSON.stringify(link.tags));
    times.remember(device,link,doc.id,now);
   }
  },
  removeFile:(device,ai,p)=>db.prepare('DELETE FROM files WHERE device=? AND ai=? AND path=?').run(device,ai,p),
  prune(){times.prune();db.exec('DELETE FROM vectors WHERE rowid IN (SELECT id FROM documents d WHERE NOT EXISTS (SELECT 1 FROM links WHERE document=d.id)); DELETE FROM documents WHERE NOT EXISTS (SELECT 1 FROM links WHERE document=documents.id)');},
  candidates:()=>db.prepare('SELECT l.device,l.ai,l.path,l.ordinal,l.document,l.tags,d.text FROM links l JOIN documents d ON d.id=l.document').all().map(r=>({...r,tags:JSON.parse(r.tags)})),
  retag(rules){
   const page=db.prepare('SELECT l.rowid AS linkId,l.path,d.text FROM links l JOIN documents d ON d.id=l.document WHERE l.rowid>? ORDER BY l.rowid LIMIT 100');
   const set=db.prepare('UPDATE links SET tags=? WHERE rowid=? AND tags<>?');
   store.transaction(()=>{
    let after=0;
    for(let rows=page.all(after);rows.length;rows=page.all(after)){
     for(const row of rows){
      const tags=JSON.stringify(rules.filter(rule=>rule.matches(row.path,row.text)).map(rule=>rule.tag));
      set.run(tags,row.linkId,tags);after=row.linkId;
     }
    }
   });
  },
  assertSearchable(){
   const usage=usageRow.get();
   for(const [field,limit] of Object.entries(CORPUS_LIMITS))demand(usage[field]<=limit,'CORPUS_LIMIT',507);
  },
  hasVisible(criteria){
   const {where,values}=visibleWhere(criteria);
   return !!db.prepare(`SELECT 1 FROM links l WHERE ${where} LIMIT 1`).get(...values);
  },
  *visibleFiles(criteria){
   const {where,values}=visibleWhere(criteria);
   const statement=db.prepare(`SELECT l.rowid AS cursor,l.device,l.ai,l.path FROM links l
    WHERE ${where} AND l.rowid>? ORDER BY l.rowid LIMIT ?`);
   yield* pagedRows(statement,...values);
  },
  *visibleDocumentIds(criteria){
   const {where,values}=visibleWhere(criteria);
   const statement=db.prepare(`SELECT DISTINCT l.document AS cursor FROM links l
    WHERE ${where} AND l.document>? ORDER BY l.document LIMIT ?`);
   for(const row of pagedRows(statement,...values))yield row.cursor;
  },
  *visibleLinks(criteria,ids){
   const {where,values}=visibleWhere(criteria);
   const statement=db.prepare(`SELECT l.rowid AS cursor,l.device,l.ai,l.path,l.ordinal,l.document,l.tags,
    t.timestamp,t.timeSource FROM links l JOIN chunk_times t USING(device,ai,path,document)
    WHERE ${where} AND l.document IN (SELECT CAST(value AS INTEGER) FROM json_each(?))
    AND l.rowid>? ORDER BY l.rowid LIMIT ?`);
   for(const {cursor,...row} of pagedRows(statement,...values,JSON.stringify(ids))){
    yield {...row,linkId:cursor,tags:JSON.parse(row.tags)};
   }
  },
  documentText:id=>db.prepare('SELECT text FROM documents WHERE id=?').get(id).text,
  nearest(ids,vector,k,check=()=>{}){
   const results=[],group=[];
   // json_each keeps singleton filters from being optimized into a post-KNN equality.
   const sql=db.prepare('SELECT rowid,distance FROM vectors WHERE embedding MATCH ? AND k=? AND rowid IN (SELECT CAST(value AS INTEGER) FROM json_each(?))');
   const embedding=Buffer.from(new Float32Array(vector).buffer);
   function flush(){
    if(!group.length)return;
    check();
    results.push(...sql.all(embedding,BigInt(Math.min(k,group.length)),JSON.stringify(group)));
    results.sort((a,b)=>a.distance-b.distance||a.rowid-b.rowid);if(results.length>k)results.length=k;
    group.length=0;
   }
   for(const id of ids){group.push(id);if(group.length===queryPageSize)flush();}
   flush();return results;
  },
  replaceDevice(staging,device,expected,check){
   demand(staging.db.prepare('SELECT count(*) AS total FROM files WHERE device=?').get(device).total===expected,'REBUILD_INCOMPLETE',409);
   store.transaction(()=>{
    db.prepare('DELETE FROM files WHERE device=?').run(device);
    const documents=staging.db.prepare(`SELECT d.id AS cursor,d.hash,d.text,v.embedding FROM documents d
     JOIN vectors v ON v.rowid=d.id WHERE d.id>? ORDER BY d.id LIMIT ?`);
    store.insertDocuments((function*(){
     for(const row of pagedRows(documents)){
      check();
      if(!store.has(row.hash))yield [row.hash,{text:row.text,vector:new Float32Array(row.embedding.buffer,row.embedding.byteOffset,row.embedding.byteLength/4)}];
     }
    })());
    const files=staging.db.prepare('SELECT rowid AS cursor,ai,path,fingerprint FROM files WHERE device=? AND rowid>? ORDER BY rowid LIMIT ?');
    for(const row of pagedRows(files,device)){
     check();store.replaceFile(device,row);
    }
    const links=staging.db.prepare(`SELECT l.rowid AS cursor,l.ai,l.path,l.ordinal,l.tags,d.hash,t.timestamp,t.timeSource
     FROM links l JOIN documents d ON d.id=l.document JOIN chunk_times t USING(device,ai,path,document) WHERE l.rowid>? ORDER BY l.rowid LIMIT ?`);
    store.insertLinks(device,(function*(){
     for(const row of pagedRows(links)){check();yield {...row,tags:JSON.parse(row.tags)};}
    })());
    store.prune();store.touch(device);check();
   });
  },
  clear(){db.exec('DELETE FROM links; DELETE FROM files; DELETE FROM vectors; DELETE FROM documents; DELETE FROM devices;');}
 };
 return store;
}
