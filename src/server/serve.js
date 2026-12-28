import {rankingPolicy} from '../search/ranking-policy.js';
import {lock} from '../collector/01-lock.js';
import path from 'node:path';import crypto from 'node:crypto';
import { listener } from './listener.js';
import { startOllamaBridge } from './ollama-bridge.js';
import { discardRebuildArtifacts } from '../ops/rebuild-artifacts.js';
import {sqliteStore} from '../adapters/stores/sqlite-vec.js';import {hashEmbedder} from '../adapters/embedders/hash.js';import {ollamaEmbedder} from '../adapters/embedders/ollama.js';import {builtinScanner} from '../adapters/scanners/builtin.js';import {gitleaksScanner} from '../adapters/scanners/gitleaks.js';
import {authorizeWrite} from './15-authorize-write.js';import {authorizeRead} from '../search/26-authorize-read.js';import {privacyRules} from './22-privacy.js';import {ingest} from './pipeline.js';import {validate} from './16-validate.js';import {search} from '../search/search.js';import {freshness} from '../ops/31-freshness.js';import {LIMITS} from '../lib/constants.js';import {demand,SamError} from '../lib/errors.js';
import {mutationQueue,requestSlots,requestWork,SERVER_LIMITS} from './work.js';
export function adapters(config,options={}){
 demand(!options.embedder||['hash','ollama'].includes(options.embedder),'INVALID_EMBEDDER');demand(!options.scanner||['builtin','gitleaks'].includes(options.scanner),'INVALID_SCANNER');
 return {embedder:options.embedder==='hash'?hashEmbedder():ollamaEmbedder(config.ollamaAddress),scanner:options.scanner==='builtin'?builtinScanner():gitleaksScanner(config.stateDir)};
}
async function body(req,check){
 demand(Number(req.headers['content-length']||0)<=LIMITS.batchBytes,'BATCH_TOO_LARGE',413);
 let size=0;const chunks=[];
 for await(const part of req.iterator({destroyOnReturn:false})){
  check();size+=part.length;demand(size<=LIMITS.batchBytes,'BATCH_TOO_LARGE',413);chunks.push(part);
 }
 check();
 try{return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));}catch{throw new SamError('INVALID_JSON');}
}
export async function serve(config,options={}){
 demand(config.writeKey&&config.readKey,'MISSING_KEYS');demand(config.writeKey!==config.readKey,'KEYS_MUST_DIFFER');
 const ranking=rankingPolicy(config.ranking);
 let bridge=null;
 let activeConfig=config;
 if(options.bridgeOllama&&options.embedder!=='hash'&&!config.ollamaAddress){
  bridge=await startOllamaBridge(config.stateDir);
  activeConfig={...config,ollamaAddress:bridge.url};
 }
 let release;
 let store;
 let embedder,scanner,rules;
 try{
  ({embedder,scanner}=adapters(activeConfig,options));rules=privacyRules(activeConfig.privacy);release=lock(activeConfig.stateDir,'server.lock');
  discardRebuildArtifacts(activeConfig.stateDir);store=sqliteStore(activeConfig.database,embedder.id);store.retag(rules);
 }catch(e){
  if(store)store.close();
  if(release)release();
  if(bridge)await bridge.close();
  throw e;
 }
 const context={store,embedder,scanner,rules,ranking};const sessions=new Map();
 const mutate=mutationQueue();
 const reserveWrite=requestSlots(SERVER_LIMITS.mutations),reserveRead=requestSlots(SERVER_LIMITS.reads);
 function writeRequest(req,res,prepare){
  return requestWork(req,res,reserveWrite,async work=>{
   const execute=prepare(await body(req,work.check),work);
   return mutate(work.signal,()=>{work.check();return execute();});
  });
 }
 function finishSession(id){const s=sessions.get(id);if(!s)return;s.store.close();sessions.delete(id);discardRebuildArtifacts(config.stateDir,{id});}
 async function respond(req,res){
  res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');
  try{
   const url=new URL(req.url,'http://127.0.0.1');let result;
   if(req.method==='GET'&&url.pathname==='/health'){
    authorizeRead(req.headers.authorization,config.readKey);
    result=await requestWork(req,res,reserveRead,async work=>{
     const scannerAvailable=scanner.available();work.check();
     const embedderAvailable=await embedder.available(work.signal);work.check();
     return {scanner:scannerAvailable,embedder:embedderAvailable,freshness:freshness(store.freshness())};
    });
   }else if(req.method==='GET'&&url.pathname==='/status'){
    authorizeWrite(req.headers.authorization,config.writeKey);const device=url.searchParams.get('device');demand(device&&/^[a-zA-Z0-9._-]{1,128}$/.test(device),'INVALID_DEVICE');result=store.status(device);
    // Only an unchanged completed scan advances the heartbeat without a batch.
    if(result.known&&url.searchParams.get('unchanged')==='1')store.touch(device);
   }else if(req.method==='POST'&&url.pathname==='/collect'){
    authorizeWrite(req.headers.authorization,config.writeKey);
    const partial = url.searchParams.get('partial') === '1';
    result=await writeRequest(req,res,(batch,work)=>{validate(batch);return ()=>ingest(batch,context,work,partial);});
   }else if(req.method==='POST'&&url.pathname==='/search'){
    authorizeRead(req.headers.authorization,config.readKey);
    result=await requestWork(req,res,reserveRead,async work=>search(await body(req,work.check),context,work));
   }else if(req.method==='POST'&&url.pathname==='/rebuild/start'){
    authorizeWrite(req.headers.authorization,config.writeKey);
    result=await writeRequest(req,res,input=>{
     validate({...input,files:[]});demand(Object.values(input.inventory).some(p=>p.length),'EMPTY_INVENTORY',409);
     return ()=>{
      demand(sessions.size===0,'REBUILD_IN_PROGRESS',409);
      const id=crypto.randomUUID(),file=path.join(config.stateDir,`rebuild-${id}.db`);
      sessions.set(id,{store:sqliteStore(file,embedder.id),file,device:input.device,inventory:input.inventory,created:Date.now()});
      return {id,supportsModifiedAt:true};
     };
    });
   }else if(req.method==='POST'&&/^\/rebuild\/[a-f0-9-]+\/(batch|commit|cancel)$/.test(url.pathname)){
    authorizeWrite(req.headers.authorization,config.writeKey);const [, ,id,action]=url.pathname.split('/');
    result=await writeRequest(req,res,(input,work)=>{
     if(action==='batch')validate(input);
     return async()=>{
      const session=sessions.get(id);demand(session,'UNKNOWN_REBUILD',404);
      if(action==='cancel'){finishSession(id);return {cancelled:true};}
      if(action==='batch'){
       demand(input.device===session.device&&JSON.stringify(input.inventory)===JSON.stringify(session.inventory),'REBUILD_INVENTORY_CHANGED');
       return ingest(input,{...context,store:session.store},work);
      }
      const expected=Object.values(session.inventory).reduce((n,p)=>n+p.length,0);
      store.replaceDevice(session.store,session.device,expected,work.check);
      finishSession(id);return {rebuilt:expected};
     };
    });
   }else throw new SamError('NOT_FOUND',404);
   res.end(JSON.stringify(result));
  }catch(e){
   if(res.destroyed)return;
   if(!req.complete)res.setHeader('connection','close');
   res.statusCode=e instanceof SamError?e.status:500;res.end(JSON.stringify({error:e instanceof SamError?e.code:'INTERNAL_ERROR'}));
  }
 }
 let connection;
 try{connection=listener(config,options,respond);}catch(error){try{store.close();}finally{release();}throw error;}
 const {server,listen}=connection;
 server.requestTimeout=LIMITS.requestMs;server.headersTimeout=LIMITS.requestMs;
 server.maxConnections=SERVER_LIMITS.sockets;
 server.maxRequestsPerSocket=100;
 server.setTimeout(LIMITS.requestMs);
 let cleanupPending=false;
 const timer=setInterval(()=>{
  if(cleanupPending||![...sessions.values()].some(s=>Date.now()-s.created>LIMITS.staleHours*3600000))return;
  cleanupPending=true;
  mutate(AbortSignal.timeout(LIMITS.requestMs),()=>{
   for(const [id,s] of sessions)if(Date.now()-s.created>LIMITS.staleHours*3600000)finishSession(id);
  }).catch(()=>{}).finally(()=>{cleanupPending=false;});
 },60000);timer.unref();
 server.on('close',()=>{clearInterval(timer);try{for(const id of sessions.keys())finishSession(id);}finally{try{store.close();}finally{release();if(bridge)bridge.close().catch(()=>{});}}});
 try{await new Promise((resolve,reject)=>{server.once('error',reject);listen(resolve);});}catch(e){server.close();throw e;}
 return server;
}
