import path from 'node:path';
import os from 'node:os';
import { readOptional } from '../lib/files.js';
import { parseYaml } from '../lib/yaml.js';
import { demand } from '../lib/errors.js';
export function loadConfig(env=process.env,home=env.HOME||env.USERPROFILE||os.homedir(),{readFiles=true}={}) {
  const configDir=path.join(env.XDG_CONFIG_HOME||path.join(home,'.config'),'shared-agent-memory');
  const stateDir=path.join(env.XDG_STATE_HOME||path.join(home,'.local/state'),'shared-agent-memory');
  const stored=JSON.parse(readFiles?readOptional(path.join(configDir,'config.json'),'{}'):'{}');
  demand(!Object.keys(stored).some(k=>/key|token|password|secret/i.test(k)),'KEYS_MUST_STAY_IN_ENVIRONMENT');
  const url=new URL(stored.server||'http://127.0.0.1:32123');
  demand(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/','INVALID_SERVER_URL');
  const writeKey=env.SAM_WRITE_KEY||'',readKey=env.SAM_READ_KEY||'';
  demand(!writeKey||!readKey||writeKey!==readKey,'KEYS_MUST_DIFFER');
  const sourcesText=readFiles?readOptional(path.join(configDir,'sources.yaml')):'';
  const privacy=readFiles?parseYaml(readOptional(path.join(configDir,'privacy-tags.yaml'),'rules: []')):{rules:[]};
  return {home,configDir,stateDir,server:url.origin,device:stored.device||os.hostname(),project:stored.project||process.cwd(),database:path.join(stateDir,'memory.db'),sources:sourcesText?parseYaml(sourcesText):null,privacy,writeKey,readKey};
}
