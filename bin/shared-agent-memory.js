#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {VERSION} from '../src/lib/constants.js';

const help = [
  'shared-agent-memory ' + VERSION,
  'Usage: shared-agent-memory [command] [options]',
  'Use search -- <query> when your query starts with a dash.',
  'Commands: setup, quickstart, detect, collect, serve, search, mcp, doctor, rebuild, uninstall, restore',
  'Options: --help, --version, --host <address>, --port <port>, --bridge-ollama, --ai <name>, --scope <own|name|all>, --k <count>, --device <name>, --query <text>, --include-superseded, --embedder <ollama|hash>, --scanner <gitleaks|builtin>, --yes, --no-activate, --dry, --purge, --confirm',
  'Keys: SAM_WRITE_KEY and SAM_READ_KEY, supplied through the environment.',
].join('\n') + '\n';
const commands = new Set(['setup','quickstart','detect','collect','serve','search','mcp','doctor','rebuild','uninstall','restore']);

function parseCommand() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        help: {type:'boolean'}, version: {type:'boolean'}, yes: {type:'boolean'},
        'no-activate': {type:'boolean'}, dry: {type:'boolean'}, purge: {type:'boolean'},
        confirm: {type:'boolean'}, 'bridge-ollama': {type:'boolean'}, host: {type:'string'}, port: {type:'string'},
        ai: {type:'string'}, scope: {type:'string'}, k: {type:'string'},
        device: {type:'string'}, query: {type:'string'}, 'include-superseded': {type:'boolean'}, embedder: {type:'string'}, scanner: {type:'string'},
      },
    });
  } catch {
    throw new Error('INVALID_OPTION');
  }
}

try {
  const {values: flags, positionals} = parseCommand();
  const [command = 'setup', searchText] = positionals;
  if (flags.help || command === 'help') {
    process.stdout.write(help);
  } else if (flags.version) {
    console.log(VERSION);
  } else {
    if (!commands.has(command)) throw new Error('UNKNOWN_COMMAND');
    if (positionals.length > (command === 'search' ? 2 : 1)) throw new Error('INVALID_OPTION');

    const {loadConfig} = await import('../src/collector/02-load-config.js');
    const config = loadConfig(process.env, undefined, {readFiles: !['uninstall','restore'].includes(command)});
    const {host,port,embedder,scanner} = flags;
    const options = {host,port,embedder,scanner,bridgeOllama:flags['bridge-ollama']};

    switch (command) {
      case 'setup': {
        const {setup} = await import('../src/ops/setup.js');
        await setup(config,{yes:flags.yes,noActivate:flags['no-activate'],...options});
        break;
      }
      case 'quickstart': {
        const {quickstart} = await import('../src/ops/quickstart.js');
        const result = await quickstart(config,{yes:flags.yes ?? true,noActivate:flags['no-activate'] ?? true,embedder,scanner,query:flags.query});
        console.log(JSON.stringify(result,null,2));
        if (result.ok) {
          const {maybePrintStarTip} = await import('../src/ops/star-prompt.js');
          maybePrintStarTip(config.stateDir);
        }
        break;
      }
      case 'detect': {
        const {discover} = await import('../src/collector/03-discover.js');
        console.log(JSON.stringify({sources:discover(config)},null,2));
        break;
      }
      case 'collect': {
        const {collect} = await import('../src/collector/collect.js');
        console.log(await collect(config));
        break;
      }
      case 'serve': {
        const {serve} = await import('../src/server/serve.js');
        const server = await serve(config,options);
        const address = server.address();
        console.log(JSON.stringify(typeof address === 'string' ? {socketPath:address} : {port:address.port}));
        for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close());
        break;
      }
      case 'search': {
        const {request} = await import('../src/collector/12-send.js');
        const {validateQuery} = await import('../src/search/search.js');
        const query = validateQuery({
          query: searchText,
          ai: flags.ai || 'codex-cli',
          scope: flags.scope || 'own',
          k: Number(flags.k || 10),
          includeSuperseded: flags['include-superseded'],
          ...(flags.device ? {device:flags.device} : {}),
        });
        const response = await request(config.server,'/search',config.readKey,query);
        console.log(JSON.stringify(response));
        if (query.scope === 'all' && Array.isArray(response?.hits) && response.hits.length > 0) {
          const {maybePrintStarTip} = await import('../src/ops/star-prompt.js');
          maybePrintStarTip(config.stateDir);
        }
        break;
      }
      case 'mcp': {
        const {mcp} = await import('../src/mcp.js');
        mcp(config,{ai:flags.ai || 'codex-cli'});
        break;
      }
      case 'doctor': {
        const {doctor} = await import('../src/ops/doctor.js');
        const result = await doctor(config,options);
        console.log(JSON.stringify(result));
        if (!result.summary.ok) process.exitCode = 1;
        else {
          const {maybePrintStarTip} = await import('../src/ops/star-prompt.js');
          maybePrintStarTip(config.stateDir);
        }
        break;
      }
      case 'rebuild': {
        const {rebuild} = await import('../src/ops/33-rebuild.js');
        console.log(JSON.stringify(await rebuild(config,{dry:flags.dry,confirm:flags.confirm})));
        break;
      }
      case 'restore': {
        const {restore} = await import('../src/ops/restore.js');
        console.log(JSON.stringify(restore(config)));
        break;
      }
      case 'uninstall': {
        const {uninstall} = await import('../src/ops/uninstall.js');
        await uninstall(config,{dry:flags.dry,purge:flags.purge});
        break;
      }
    }
  }
} catch (error) {
  const safe = typeof error.code === 'string' && /^[A-Z_]+$/.test(error.code) ? error.code :
    typeof error.message === 'string' && /^[A-Z_]+$/.test(error.message) ? error.message : 'COMMAND_FAILED';
  console.error(error.code === 'MISSING_MANIFEST' ? 'MISSING_MANIFEST: ' + error.manifestPath : safe);
  process.exitCode = error.code === 'MISSING_MANIFEST' ? 2 : 1;
}
