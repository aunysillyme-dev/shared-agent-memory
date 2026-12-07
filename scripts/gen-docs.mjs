import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../src/lib/yaml.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const steps = parseYaml(fs.readFileSync(path.join(root,'steps/steps.yaml'),'utf8')).steps;
const profiles = fs.readdirSync(path.join(root,'profiles'), {recursive:true}).filter(p => p.endsWith('.yaml')).sort().map(p => parseYaml(fs.readFileSync(path.join(root,'profiles',p),'utf8')));
const outputs = new Map();
for (const s of steps) {
  const slug = path.basename(s.module,'.js');
  outputs.set(`steps/${slug}.md`, `# ${s.id}. ${s.title}\n\n${s.what}.\n\n- Group: ${s.group}.\n- Input: ${s.input}.\n- Output: ${s.output}.\n- Rules: ${s.rules}.\n- Failure: ${s.failure}.\n- Module: [${s.module}](../${s.module}).\n`);
}
outputs.set('docs/how-it-works.md', '# How it works\n\nGenerated from steps/steps.yaml. Change the registry, then run `npm run docs`.\n\n'+['collector','server','search','ops'].map(group => `## ${group[0].toUpperCase()+group.slice(1)}\n\n`+steps.filter(s=>s.group===group).map(s=>`${s.id}. [${s.title}](../steps/${path.basename(s.module,'.js')}.md): ${s.what}.`).join('\n')).join('\n\n')+'\n');
outputs.set('docs/where-is-my-memory.md','# Where memory lives\n\nGenerated from profiles. Only documented kinds are included. Transcripts default off. Paths with `{project}` require a selected project. Config roots respect XDG_CONFIG_HOME.\n\n'+profiles.map(p=>`## ${p.tool}\n\nStorage: ${p.storage}. Format: ${p.format}. Adapter: ${p.adapter}.\n\n`+Object.entries(p.kinds).map(([k,v])=>`- ${k}: ${v.default}. Paths: ${JSON.stringify(v.paths)}.`).join('\n')+`\n\nFolder environment override: ${p.path_env || 'none documented in this profile'}.\n\n[Official source](${p.source_doc}). Checked ${p.verified.date}, ${p.verified.version}, by ${p.verified.by}.`).join('\n\n')+'\n');
outputs.set('docs/ai-brief.md', '# Build brief\n\nBuild shared-agent-memory in JavaScript ESM on Node ^22.13.0 or >=23.5.0. Type-check with `tsc --noEmit --checkJs`. Use sqlite-vec as the only runtime dependency and TypeScript as the only devDependency. Ship reviewed source with no build step.\n\nProfiles choose documented files. Read them without modifying them. Fail closed on unreadable sources. Keep keys in the environment. Screen every path and chunk before embedding. Use SQLite transactions, per-device inventories and acknowledged fingerprints. Filter privacy before cosine ranking. Frame hits as stored data. Expose memory_search over MCP stdio. Setup owns only files in its manifest. Uninstall keeps edited files.\n\n## Step contracts\n\n'+steps.map(s=>`${s.id}. ${s.what}. Rules: ${s.rules}. Failure: ${s.failure}. Source: ${s.module}.`).join('\n')+'\n\n## Verification\n\nRun `npm run typecheck`, `npm test` and `npm run docs:check`. Use synthetic homes, the hash embedder and the builtin scanner. Prove secret refusal, deletion guards and edited-file preservation with RED then GREEN tests.\n');
let stale = false;
for (const [file, text] of outputs) {
  const target=path.join(root,file);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target,'utf8')!==text) { console.error(`Stale generated file: ${file}`); stale=true; }
  } else { fs.mkdirSync(path.dirname(target),{recursive:true}); fs.writeFileSync(target,text); }
}
if (stale) process.exitCode=1;
