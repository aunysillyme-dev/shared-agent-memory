import path from 'node:path';
import os from 'node:os';
import { readOptional } from '../lib/files.js';
import { parseYaml } from '../lib/yaml.js';
import { demand } from '../lib/errors.js';
import { endpoint, socketUrl } from '../lib/connection.js';
import { trustedPath } from '../lib/source-trust.js';

function trustedOptional(file, fallback = '') {
  return trustedPath(file) ? readOptional(file, fallback) : fallback;
}

export function loadConfig(env=process.env,home=env.HOME||env.USERPROFILE||os.homedir(),{readFiles=true}={}) {
  const configDir=path.join(env.XDG_CONFIG_HOME||path.join(home,'.config'),'shared-agent-memory');
  const stateDir=path.join(env.XDG_STATE_HOME||path.join(home,'.local/state'),'shared-agent-memory');
  const settings=path.join(configDir,'config.json');
  const stored=JSON.parse(readFiles?trustedOptional(settings,'{}'):'{}');
  demand(!Object.keys(stored).some(k=>/key|token|password|secret/i.test(k)),'KEYS_MUST_STAY_IN_ENVIRONMENT');
  const defaultSocket=path.join(stateDir,'server.sock');
  const localSocket=env.SAM_SOCKET_PATH||defaultSocket;
  const localDefault=!stored.server||stored.server==='http://127.0.0.1:32123'||stored.server===socketUrl(defaultSocket);
  const server=localDefault?socketUrl(localSocket):stored.server;
  endpoint(server);
  const writeKey=env.SAM_WRITE_KEY||'',readKey=env.SAM_READ_KEY||'';
  demand(!writeKey||!readKey||writeKey!==readKey,'KEYS_MUST_DIFFER');
  const sourcesText=readFiles?trustedOptional(path.join(configDir,'sources.yaml')):'';
  const privacy=readFiles?parseYaml(trustedOptional(path.join(configDir,'privacy-tags.yaml'),'rules: []')):{rules:[]};
  return {ranking:stored.ranking,home,configDir,stateDir,server,localSocket,ollamaAddress:env.SAM_OLLAMA_URL||stored.ollama||'',tlsCert:env.SAM_TLS_CERT_FILE,tlsKey:env.SAM_TLS_KEY_FILE,device:stored.device||os.hostname(),project:stored.project||process.cwd(),database:path.join(stateDir,'memory.db'),sources:sourcesText?parseYaml(sourcesText):null,privacy,writeKey,readKey};
}
