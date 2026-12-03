#!/usr/bin/env node
import {VERSION} from '../src/lib/constants.js';
const args=process.argv.slice(2);
const command=args[0]||'setup';
const help=`shared-agent-memory ${VERSION}\nUsage: shared-agent-memory [command] [options]\nCommands: setup, detect, collect, serve, search, mcp, doctor, rebuild, uninstall, restore\nOptions: --help, --version, --host <address>, --port <port>, --ai <name>, --scope <own|name|all>, --k <count>, --device <name>, --embedder <ollama|hash>, --scanner <gitleaks|builtin>, --yes, --no-activate, --dry, --purge, --confirm\nKeys: SAM_WRITE_KEY and SAM_READ_KEY, supplied through the environment.\n`;
function flag(name){return args.includes('--'+name);}
function value(name){const index=args.indexOf('--'+name);if(index<0)return undefined;const v=args[index+1];if(!v||v.startsWith('--'))throw new Error('INVALID_OPTION');return v;}
try{
 if(flag('help')||command==='help'){process.stdout.write(help);}
 else if(flag('version'))console.log(VERSION);
 else{
  const {loadConfig}=await import('../src/collector/02-load-config.js');const config=loadConfig(process.env,undefined,{readFiles:!['uninstall','restore'].includes(command)});
  const options={host:value('host'),port:value('port'),embedder:value('embedder'),scanner:value('scanner')};
  switch(command){
   case 'setup':{const {setup}=await import('../src/ops/setup.js');await setup(config,{yes:flag('yes'),noActivate:flag('no-activate'),...options});break;}
   case 'detect':{const {discover}=await import('../src/collector/03-discover.js');console.log(JSON.stringify({sources:discover(config)},null,2));break;}
   case 'collect':{const {collect}=await import('../src/collector/collect.js');console.log(await collect(config));break;}
   case 'serve':{const {serve}=await import('../src/server/serve.js');const server=await serve(config,options);console.log(JSON.stringify({port:server.address().port}));for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close());break;}
   case 'search':{const {request}=await import('../src/collector/12-send.js');const {validateQuery}=await import('../src/search/search.js');const query=validateQuery({query:args[1],ai:value('ai')||'codex-cli',scope:value('scope')||'own',k:Number(value('k')||10),...(value('device')?{device:value('device')}:{})});console.log(JSON.stringify(await request(config.server,'/search',config.readKey,query)));break;}
   case 'mcp':{const {mcp}=await import('../src/mcp.js');mcp(config,{ai:value('ai')||'codex-cli'});break;}
   case 'doctor':{const {doctor}=await import('../src/ops/doctor.js');const result=await doctor(config,options);console.log(JSON.stringify(result));if(!result.summary.ok)process.exitCode=1;break;}
   case 'rebuild':{const {rebuild}=await import('../src/ops/33-rebuild.js');console.log(JSON.stringify(await rebuild(config,{dry:flag('dry'),confirm:flag('confirm')})));break;}
   case 'restore':{const {restore}=await import('../src/ops/restore.js');console.log(JSON.stringify(restore(config)));break;}
   case 'uninstall':{const {uninstall}=await import('../src/ops/uninstall.js');await uninstall(config,{dry:flag('dry'),purge:flag('purge')});break;}
   default:throw new Error('UNKNOWN_COMMAND');
  }
 }
}catch(e){
 const safe=typeof e.code==='string'&&/^[A-Z_]+$/.test(e.code)?e.code:/^[A-Z_]+$/.test(e.message)?e.message:'COMMAND_FAILED';
 console.error(e.code==='MISSING_MANIFEST'?`MISSING_MANIFEST: ${e.manifestPath}`:safe);
 process.exitCode=e.code==='MISSING_MANIFEST'?2:1;
}
