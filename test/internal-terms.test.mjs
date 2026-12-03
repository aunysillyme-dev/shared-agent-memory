import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {packed} from './pack-helpers.mjs';
const hash=s=>createHash('sha256').update(s.toLowerCase()).digest('hex');
function matches(text,denied){const words=text.toLowerCase().match(/[\p{L}\p{N}_-]+/gu)||[];for(let n=1;n<=3;n++)for(let i=0;i+n<=words.length;i++)if(denied.has(hash(words.slice(i,i+n).join(' '))))return true;return false;}
test('INTERNAL_TERMS: no denied word or phrase appears in shipped files or names',()=>{
 const denied=new Set(fs.readFileSync('test/internal-terms.sha256','utf8').split(/\s*\n\s*/).filter(s=>/^[a-f0-9]{64}$/.test(s)));
 if(fs.existsSync('check/private-terms.local.txt'))for(const term of fs.readFileSync('check/private-terms.local.txt','utf8').split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#')))denied.add(/^[a-f0-9]{64}$/.test(term)?term:hash(term));
 for(const f of packed().files){assert.ok(!matches(f.path.replaceAll('/',' '),denied),`Denied term in filename: ${hash(f.path)}`);const content=fs.readFileSync(f.path);if(!content.includes(0))assert.ok(!matches(content.toString('utf8'),denied),`Denied term in shipped file: ${f.path}`);}
});
test('INTERNAL_TERMS matcher catches case, single words and phrases',()=>{for(const term of ['synthetic','synthetic phrase','synthetic long phrase'])assert.ok(matches('Before '+term.toUpperCase()+' after',new Set([hash(term)])));assert.ok(!matches('ordinary words',new Set([hash('synthetic')])));});
