import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {home,configure,cli,startServer} from './helpers.mjs';

test('setup is the default when the first argument is an option', t => {
  const dir = home(t,'cli');
  const result = cli(dir,['--yes','--no-activate','--embedder','hash','--scanner','builtin']);
  assert.equal(result.status,0,result.stderr);
  assert.ok(fs.existsSync(dir+'/.config/shared-agent-memory/manifest.json'));
});

test('unknown options are rejected before starting setup', t => {
  const dir = home(t,'cli');
  const result = cli(dir,['setup','--yes','--no-activate','--unknown']);
  assert.equal(result.status,1);
  assert.equal(result.stderr.trim(),'INVALID_OPTION');
  assert.equal(fs.existsSync(dir+'/.config/shared-agent-memory'),false);
});

test('search options can appear before or after the search text', async t => {
  const dir = home(t,'cli');
  fs.writeFileSync(dir+'/entry.md','Synthetic fern garden');
  const {server} = await startServer(t,dir);
  configure(dir,server,[{ai:'codex-cli',pattern:dir+'/entry.md',enabled:true}]);
  assert.equal(cli(dir,['collect']).status,0);
  const baseline = cli(dir,['search','fern','--scope','all']);
  assert.equal(baseline.status,0,baseline.stderr);
  assert.match(JSON.parse(baseline.stdout).hits[0].data,/fern/);
  const reordered = cli(dir,['search','--scope','all','fern']);
  assert.equal(reordered.status,0,reordered.stderr);
  // The query clock advances between invocations. Compare everything except
  // the two derived fields, and check their relationship on each response.
  function stable(stdout) {
    const response = JSON.parse(stdout);
    for (const hit of response.hits) {
      const {agePenalty, adjustedDistance, ...fixed} = hit.ranking;
      assert.equal(adjustedDistance, hit.distance + agePenalty);
      hit.ranking = fixed;
    }
    return response;
  }
  assert.deepEqual(stable(reordered.stdout), stable(baseline.stdout));
  const literal = cli(dir,['search','--','--no-activate']);
  assert.equal(literal.status,0,literal.stderr);
  assert.ok(JSON.parse(literal.stdout).hits.length);
});
