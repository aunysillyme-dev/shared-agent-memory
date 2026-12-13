import fs from 'node:fs';import path from 'node:path';import {spawn,spawnSync} from 'node:child_process';
import os from 'node:os';
import http from 'node:http';
import {pathToFileURL,fileURLToPath} from 'node:url';
const cleanups=new WeakMap();
export function beforeHomeCleanup(t,cleanup){cleanups.get(t).push(cleanup);}
export function home(t,label='home') {
 const root=path.resolve('check/homes');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,label+'-'));
 cleanups.set(t,[]);t.after(async()=>{for(const cleanup of cleanups.get(t).reverse())await cleanup();fs.rmSync(dir,{recursive:true,force:true});});return dir;
}
export function envFor(dir) { return {...process.env,HOME:dir,USERPROFILE:dir,XDG_CONFIG_HOME:dir+'/.config',XDG_STATE_HOME:dir+'/.state',TMPDIR:dir,SAM_WRITE_KEY:'synthetic-write',SAM_READ_KEY:'synthetic-read',NODE_NO_WARNINGS:'1',CLAUDE_CONFIG_DIR:'',CODEX_HOME:'',GEMINI_CLI_HOME:''}; }
export function cli(dir,args,options={}) {return spawnSync(process.execPath,[path.resolve('bin/shared-agent-memory.js'),...args],{encoding:'utf8',env:envFor(dir),cwd:dir,timeout:30000,...options});}
export function configure(dir,server,sources) {
 const conf=dir+'/.config/shared-agent-memory';fs.mkdirSync(conf,{recursive:true});
 fs.writeFileSync(conf+'/config.json',JSON.stringify({device:'fixture-device',project:dir,server}));
 fs.writeFileSync(conf+'/sources.yaml',JSON.stringify({sources}));return conf;
}
export function socketEndpoint(t, dir) {
 const socketDir=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'sam-'));
 const cleanup=()=>fs.rmSync(socketDir,{recursive:true,force:true});
 if(dir)beforeHomeCleanup(t,cleanup);else t.after(cleanup);
 const socketPath=path.join(socketDir,'sam.sock');
 return {socketPath,url:pathToFileURL(socketPath).href.replace(/^file:/,'unix:')};
}
export function ipcFetch(server,route,{method='GET',headers={},body}={}) {
 const socketPath=fileURLToPath(server.replace(/^unix:/,'file:'));
 return new Promise((resolve,reject)=>{
  const req=http.request({socketPath,path:route,method,headers,agent:false},async res=>{
   try{const chunks=[];for await(const part of res)chunks.push(part);resolve(new Response(Buffer.concat(chunks),{status:res.statusCode}));}
   catch(error){reject(error);}
  });
  req.on('error',reject);req.end(body);
 });
}
export async function startServer(t,dir,extra=[]) {
 const {socketPath,url}=socketEndpoint(t,dir);
 const child=spawn(process.execPath,[path.resolve('bin/shared-agent-memory.js'),'serve','--embedder','hash','--scanner','builtin',...extra],{env:{...envFor(dir),SAM_SOCKET_PATH:socketPath},cwd:dir,stdio:['ignore','pipe','pipe']});
 let stderr='';child.stderr.on('data',b=>stderr+=b);
 beforeHomeCleanup(t,async()=>{if(child.exitCode!==null||child.signalCode!==null)return;const done=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await done;});
 const server=await new Promise((resolve,reject)=>{
  let data='';const timer=setTimeout(()=>{child.kill();reject(new Error('server start timed out '+stderr));},10000);
  child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('exit',code=>{clearTimeout(timer);reject(new Error('server exited '+code+' '+stderr));});
  child.stdout.on('data',b=>{data+=b;const line=data.split('\n').find(l=>l.startsWith('{'));if(line){try{const msg=JSON.parse(line);if(msg.socketPath===socketPath){clearTimeout(timer);resolve(url);}}catch{}}});
 });return {child,server};
}
