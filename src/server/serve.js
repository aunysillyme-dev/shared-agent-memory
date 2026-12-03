import {lock} from '../collector/01-lock.js';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {sqliteStore} from '../adapters/stores/sqlite-vec.js';import {hashEmbedder} from '../adapters/embedders/hash.js';import {ollamaEmbedder} from '../adapters/embedders/ollama.js';import {builtinScanner} from '../adapters/scanners/builtin.js';import {gitleaksScanner} from '../adapters/scanners/gitleaks.js';
import {authorizeWrite} from './15-authorize-write.js';import {authorizeRead} from '../search/26-authorize-read.js';import {privacyRules} from './22-privacy.js';import {ingest} from './pipeline.js';import {validate} from './16-validate.js';import {search} from '../search/search.js';import {freshness} from '../ops/31-freshness.js';import {LIMITS} from '../lib/constants.js';import {demand,SamError} from '../lib/errors.js';
export function adapters(config,options={}){
 demand(!options.embedder||['hash','ollama'].includes(options.embedder),'INVALID_EMBEDDER');demand(!options.scanner||['builtin','gitleaks'].includes(options.scanner),'INVALID_SCANNER');
 return {embedder:options.embedder==='hash'?hashEmbedder():ollamaEmbedder(),scanner:options.scanner==='builtin'?builtinScanner():gitleaksScanner(config.stateDir)};
}
async function body(req){let size=0;const chunks=[];for await(const part of req){size+=part.length;if(size>LIMITS.batchBytes)throw new SamError('BATCH_TOO_LARGE',413);chunks.push(part);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new SamError('INVALID_JSON');}}
export async function serve(config,options={}){
 demand(config.writeKey&&config.readKey,'MISSING_KEYS');demand(config.writeKey!==config.readKey,'KEYS_MUST_DIFFER');
 const {embedder,scanner}=adapters(config,options);const rules=privacyRules(config.privacy);const release=lock(config.stateDir,'server.lock');let store;
 try{store=sqliteStore(config.database,embedder.id);store.retag(rules);}catch(e){if(store)store.close();release();throw e;}
 const context={store,embedder,scanner,rules};let queue=Promise.resolve();const sessions=new Map();
 function serialized(fn){const result=queue.then(fn);queue=result.catch(()=>{});return result;}
 function finishSession(id){const s=sessions.get(id);if(!s)return;s.store.close();for(const suffix of ['','-wal','-shm']){const f=s.file+suffix;if(fs.existsSync(f))fs.unlinkSync(f);}sessions.delete(id);}
 const server=http.createServer(async(req,res)=>{
  res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');
  try{
   const url=new URL(req.url,'http://127.0.0.1');let result;
   if(req.method==='GET'&&url.pathname==='/health'){
    authorizeRead(req.headers.authorization,config.readKey);result={scanner:scanner.available(),embedder:await embedder.available(),freshness:freshness(store.freshness())};
   }else if(req.method==='GET'&&url.pathname==='/status'){
    authorizeWrite(req.headers.authorization,config.writeKey);const device=url.searchParams.get('device');demand(device&&/^[a-zA-Z0-9._-]{1,128}$/.test(device),'INVALID_DEVICE');result=store.status(device);
    // Only an unchanged completed scan advances the heartbeat without a batch.
    if(result.known&&url.searchParams.get('unchanged')==='1')store.touch(device);
   }else if(req.method==='POST'&&url.pathname==='/collect'){
    authorizeWrite(req.headers.authorization,config.writeKey);const batch=await body(req);result=await serialized(()=>ingest(batch,context));
   }else if(req.method==='POST'&&url.pathname==='/search'){
    authorizeRead(req.headers.authorization,config.readKey);result=await search(await body(req),context);
   }else if(req.method==='POST'&&url.pathname==='/rebuild/start'){
    authorizeWrite(req.headers.authorization,config.writeKey);const input=await body(req);validate({...input,files:[]});demand(Object.values(input.inventory).some(p=>p.length),'EMPTY_INVENTORY',409);
    result=await serialized(()=>{demand(sessions.size===0,'REBUILD_IN_PROGRESS',409);const id=crypto.randomUUID();const file=path.join(config.stateDir,`rebuild-${id}.db`);sessions.set(id,{store:sqliteStore(file,embedder.id),file,device:input.device,inventory:input.inventory,created:Date.now()});return {id};});
   }else if(req.method==='POST'&&/^\/rebuild\/[a-f0-9-]+\/(batch|commit|cancel)$/.test(url.pathname)){
    authorizeWrite(req.headers.authorization,config.writeKey);const [, ,id,action]=url.pathname.split('/');const input=await body(req);
    result=await serialized(async()=>{
     const session=sessions.get(id);demand(session,'UNKNOWN_REBUILD',404);
     if(action==='cancel'){finishSession(id);return {cancelled:true};}
     if(action==='batch'){demand(input.device===session.device&&JSON.stringify(input.inventory)===JSON.stringify(session.inventory),'REBUILD_INVENTORY_CHANGED');return ingest(input,{...context,store:session.store});}
     const staged=session.store.files(session.device);const expected=Object.values(session.inventory).reduce((n,p)=>n+p.length,0);demand(staged.length===expected,'REBUILD_INCOMPLETE',409);
     store.transaction(()=>{
      store.db.prepare('DELETE FROM files WHERE device=?').run(session.device);
      const docs=new Map();for(const r of session.store.db.prepare('SELECT d.hash,d.text,v.embedding FROM documents d JOIN vectors v ON v.rowid=d.id').all())if(!store.has(r.hash))docs.set(r.hash,{text:r.text,vector:[...new Float32Array(r.embedding.buffer,r.embedding.byteOffset,r.embedding.byteLength/4)]});store.insertDocuments(docs);
      const files=session.store.db.prepare('SELECT ai,path,fingerprint FROM files WHERE device=?').all(session.device);for(const f of files)store.replaceFile(session.device,f);
      const links=session.store.db.prepare('SELECT l.ai,l.path,l.ordinal,l.tags,d.hash FROM links l JOIN documents d ON d.id=l.document').all().map(l=>({...l,tags:JSON.parse(l.tags)}));store.insertLinks(session.device,links);store.prune();store.touch(session.device);
     });finishSession(id);return {rebuilt:expected};
    });
   }else throw new SamError('NOT_FOUND',404);
   res.end(JSON.stringify(result));
  }catch(e){res.statusCode=e instanceof SamError?e.status:500;res.end(JSON.stringify({error:e instanceof SamError?e.code:'INTERNAL_ERROR'}));}
 });
 server.requestTimeout=LIMITS.requestMs;server.headersTimeout=LIMITS.requestMs;
 const timer=setInterval(()=>{for(const [id,s] of sessions)if(Date.now()-s.created>LIMITS.staleHours*3600000)serialized(()=>finishSession(id));},60000);timer.unref();
 server.on('close',()=>{clearInterval(timer);for(const id of sessions.keys())finishSession(id);store.close();release();});
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(Number(options.port??32123),options.host||'127.0.0.1',resolve);});}catch(e){server.close();throw e;}
 return server;
}
