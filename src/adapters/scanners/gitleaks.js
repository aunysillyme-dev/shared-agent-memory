import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {ensureDir} from '../../lib/files.js';
export function gitleaksScanner(stateDir){
 const available=()=>{const r=spawnSync('gitleaks',['version'],{encoding:'utf8',timeout:5000,stdio:'pipe'});return !r.error&&r.status===0;};
 return {name:'gitleaks',available,scan:async inputs=>{
  const root=path.join(stateDir,'scanner');ensureDir(root);const temp=fs.mkdtempSync(path.join(root,'run-'));
  try{
   // stdin avoids writing source text or possible credentials to temporary files.
   const r=spawnSync('gitleaks',['stdin','--redact','--no-banner','--exit-code','7'],{cwd:temp,input:inputs.join('\n'),encoding:'utf8',timeout:30000,maxBuffer:1024*1024,stdio:'pipe'});
   return r.error?'unavailable':r.status===0?'clean':r.status===7?'secret':'unavailable';
  }finally{fs.rmdirSync(temp);}
 }};
}
