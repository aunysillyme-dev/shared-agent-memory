import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';import {LIMITS} from '../lib/constants.js';import {demand} from '../lib/errors.js';
const bin=fileURLToPath(new URL('../../bin/shared-agent-memory.js',import.meta.url));
function xml(s){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');}
function systemd(s){return '"'+s.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('%','%%')+'"';}
export function scheduler(config,platform=process.platform){
 const node=process.execPath;const env={HOME:config.home,XDG_CONFIG_HOME:path.dirname(config.configDir),XDG_STATE_HOME:path.dirname(config.stateDir)};
 if(platform==='darwin'){
  const file=path.join(config.home,'Library/LaunchAgents/shared-agent-memory.plist');
  return {kind:'launchd',files:[{path:file,text:`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>shared-agent-memory</string><key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(bin)}</string><string>collect</string></array><key>EnvironmentVariables</key><dict>${Object.entries(env).map(([k,v])=>`<key>${k}</key><string>${xml(v)}</string>`).join('')}</dict><key>StartCalendarInterval</key><array>${Array.from({length:24/LIMITS.intervalHours},(_,i)=>`<dict><key>Hour</key><integer>${i*LIMITS.intervalHours}</integer><key>Minute</key><integer>0</integer></dict>`).join('')}</array><key>RunAtLoad</key><true/></dict></plist>\n`}]};
 }
 if(platform==='linux'){
  const dir=path.join(path.dirname(config.configDir),'systemd/user');
  return {kind:'systemd',files:[{path:path.join(dir,'shared-agent-memory.service'),text:`[Unit]\nDescription=Collect shared-agent-memory\n[Service]\nType=oneshot\n${Object.entries(env).map(([k,v])=>`Environment=${systemd(k+'='+v)}`).join('\n')}\nExecStart=${systemd(node)} ${systemd(bin)} collect\n`},{path:path.join(dir,'shared-agent-memory.timer'),text:`[Unit]\nDescription=Schedule shared-agent-memory\n[Timer]\nOnCalendar=*-*-* 00/${LIMITS.intervalHours}:00:00\nPersistent=true\n[Install]\nWantedBy=timers.target\n`}]};
 }
 const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
 return {kind:'cron',files:[],line:`0 */${LIMITS.intervalHours} * * * ${Object.entries(env).map(([k,v])=>`${k}=${quote(v)}`).join(' ')} ${quote(node)} ${quote(bin)} collect`};
}
export function activate(schedule,enable){
 if(schedule.kind==='cron')return;
 const args=schedule.kind==='systemd'?['--user',...(enable?['enable','--now','shared-agent-memory.timer']:['disable','--now','shared-agent-memory.timer'])]:enable?['bootstrap',`gui/${process.getuid()}`,schedule.files[0].path]:['bootout',`gui/${process.getuid()}/shared-agent-memory`];
 const result=spawnSync(schedule.kind==='systemd'?'systemctl':'launchctl',args,{encoding:'utf8',timeout:10000,stdio:'pipe'});
 demand(!result.error&&result.status===0,enable?'SCHEDULER_ACTIVATION_FAILED':'SCHEDULER_REMOVAL_FAILED');
}
