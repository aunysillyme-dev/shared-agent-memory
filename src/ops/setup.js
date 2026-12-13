import fs from 'node:fs';import path from 'node:path';import {createInterface} from 'node:readline/promises';
import {discover} from '../collector/03-discover.js';import {atomicWrite,ensureDir,readOptional,sha256,noLinks} from '../lib/files.js';import {scheduler,activate} from './scheduler.js';import {adapters} from '../server/serve.js';import {demand} from '../lib/errors.js';
import {socketUrl} from '../lib/connection.js';
function missingParents(dir){const result=[];let p=dir;while(!fs.existsSync(p)){result.push(p);const next=path.dirname(p);if(next===p)break;p=next;}return result.reverse();}
export async function setup(config,{yes=false,noActivate=false,platform=process.platform,output=console.log,input=process.stdin,env=process.env,embedder:embedderName='ollama',scanner:scannerName='gitleaks'}={}){
 const manifestPath=path.join(config.configDir,'manifest.json');const previous=JSON.parse(readOptional(manifestPath,'null'));
 let sources=discover(config,env).map(({present,...s})=>({...s,enabled:s.enabled&&present}));
 output(JSON.stringify({detected:sources.length,enabled:sources.filter(s=>s.enabled).length}));
 if(!yes){
  demand(input.isTTY,'SETUP_NEEDS_TERMINAL_OR_YES');
  output(JSON.stringify(sources.map(({ai,kind,pattern,adapter,enabled}) => ({ai,kind,pattern,adapter,enabled})),null,2));
  const rl=createInterface({input,output:process.stdout});
  try{
   let answer=await rl.question('Write this setup? [y/e to edit/N] ');
   if(answer.trim().toLowerCase()==='e'){const edited=await rl.question('Enter sources as a JSON array: ');sources=JSON.parse(edited);demand(Array.isArray(sources),'INVALID_SOURCES');output(JSON.stringify({sources:sources.length,enabled:sources.filter(s=>s.enabled).length}));answer=await rl.question('Write this setup? [y/N] ');}
   if(answer.trim().toLowerCase()!=='y')return {cancelled:true};
  }finally{rl.close();}
 }
 // Validate edited selections before writing anything.
 const {detect}=await import('../profiles/detect.js');detect([],{home:config.home,project:config.project,configDir:config.configDir,overrides:{sources}});
 const local=config.server===socketUrl(path.join(config.stateDir,'server.sock'));
 const schedule=scheduler(config,platform);const targets=[
  {path:path.join(config.configDir,'config.json'),text:JSON.stringify({server:local?undefined:config.server,device:config.device,project:config.project},null,2)+'\n'},
  {path:path.join(config.configDir,'sources.yaml'),text:JSON.stringify({sources},null,2)+'\n'},
  {path:path.join(config.configDir,'privacy-tags.yaml'),text:'rules: []\n'},...schedule.files
 ];
 const manifest=previous||{version:1,files:[],directories:[],scheduler:{kind:schedule.kind,files:schedule.files,active:false}};
 for(const target of targets){
  noLinks(target.path);const owned=manifest.files.find(f=>f.path===target.path);
  if(fs.existsSync(target.path)){output('keep existing');continue;}
  manifest.directories.push(...missingParents(path.dirname(target.path)));atomicWrite(target.path,target.text);
  if(owned)owned.sha256=sha256(target.text);else manifest.files.push({path:target.path,sha256:sha256(target.text)});
 }
 for(const dir of [config.stateDir,path.join(config.configDir,'inbox/chatgpt')]){manifest.directories.push(...missingParents(dir));ensureDir(dir);}
 manifest.directories=[...new Set(manifest.directories)];
 // Record a recoverable manifest before activating the scheduler.
 manifest.scheduler={kind:schedule.kind,files:schedule.files.map(f=>({path:f.path})),active:manifest.scheduler?.active||false};
 atomicWrite(manifestPath,JSON.stringify(manifest,null,2)+'\n');
 if(!noActivate&&schedule.kind!=='cron'){
  // Pre-record possible activation, so uninstall can retry after interruption.
  manifest.scheduler.active=true;atomicWrite(manifestPath,JSON.stringify(manifest,null,2)+'\n');activate(schedule,true);
 }
 if(schedule.line)output(schedule.line);
 const {embedder,scanner}=adapters(config,{embedder:embedderName='ollama',scanner:scannerName='gitleaks'});
 if(!scanner.available())output('Install gitleaks: brew install gitleaks. Official source: https://github.com/gitleaks/gitleaks');
 if(embedderName==='ollama'){
  if(!await embedder.available()){
   output(platform==='linux'?'Install Ollama: curl -fsSL https://ollama.com/install.sh | sh':'Install Ollama: open https://ollama.com/download');
   output('Set SAM_OLLAMA_URL to a verified HTTPS origin or a private Unix socket serving the Ollama API.');
  }
  output('Embedding model: ollama pull nomic-embed-text');
 }
 output('Supply the write key and the read key through your environment manager. The scheduler must inherit the write key.');
 output('Setup manifest: '+manifestPath);return {manifest:manifestPath};
}
