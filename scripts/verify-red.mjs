// Run the required behavior checks with each protection temporarily disabled.
// Original source is restored in finally. This script never commits changes.
import fs from 'node:fs';import {spawnSync} from 'node:child_process';
const cases=[
 {name:'planted-key',file:'src/server/17-scan.js',before:" demand(scanner&&scanner.available(),'SCANNER_UNAVAILABLE',503);",after:' return batch;',test:'conformance/cli-http.test.mjs',pattern:'planted-key'},
 {name:'mass-delete',file:'src/server/18-guard.js',before:'demand(!(removed.length>20&&removed.length>scoped.length/2)',after:'demand(true',test:'test/mass-delete.test.mjs',pattern:'mass-delete guard'},
 {name:'edited-file',file:'src/ops/uninstall.js',before:"hash:f.sha256,action:state.kind==='missing'?'missing':state.kind==='file'&&state.hash===f.sha256?'remove'",after:"hash:state.hash||f.sha256,action:state.kind==='missing'?'missing':state.kind==='file'?'remove'",test:'test/uninstall.test.mjs',pattern:'uninstall preserves an edited'}
];
for(const c of cases){const original=fs.readFileSync(c.file,'utf8');if(!original.includes(c.before))throw new Error('Mutation target missing: '+c.name);
 try{fs.writeFileSync(c.file,original.replace(c.before,c.after));const r=spawnSync(process.execPath,['--test','--test-name-pattern='+c.pattern,c.test],{encoding:'utf8',timeout:30000});fs.writeFileSync(`check/red-behavior-${c.name}.tap`,r.stdout+r.stderr);if(r.status!==1)throw new Error(`${c.name}: expected exit 1, got ${r.status}`);console.log(`${c.name}: expected RED exit 1`);}finally{fs.writeFileSync(c.file,original);}
}
