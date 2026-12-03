import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {cli} from '../test/helpers.mjs';
const root=path.resolve('check/homes');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,'actual-install-'));
try{
 const setup=cli(dir,['setup','--yes','--no-activate','--embedder','hash','--scanner','builtin']);assert.equal(setup.status,0,setup.stderr);
 const manifest=JSON.parse(fs.readFileSync(dir+'/.config/shared-agent-memory/manifest.json'));
 const dry=cli(dir,['uninstall','--dry']);assert.equal(dry.status,0,dry.stderr);const summary=JSON.parse(dry.stdout.split('\n')[0]);assert.ok(summary.eligible>0&&summary.bytes>0);
 fs.writeFileSync('check/real-target-dry-run.txt',`Target: a package setup inside the granted repository. Scheduler activation is disabled.\nCommand: shared-agent-memory uninstall --dry\nSuite exit: ${dry.status}\n${dry.stdout}`);
 const removal=cli(dir,['uninstall']);assert.equal(removal.status,0,removal.stderr);assert.equal(removal.stdout,dry.stdout);assert.ok(manifest.files.every(f=>!fs.existsSync(f.path)));
 console.log(JSON.stringify({eligible:summary.eligible,bytes:summary.bytes,dryExit:dry.status,uninstallExit:removal.status,setupFilesRemaining:0}));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
