import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {home,configure,cli,startServer} from './helpers.mjs';
import {startOllamaBridge} from '../src/server/ollama-bridge.js';
import {ollamaEmbedder} from '../src/adapters/embedders/ollama.js';
import {maybePrintStarTip} from '../src/ops/star-prompt.js';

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

test('quickstart runs end to end in one command without keys or socat', t => {
  const dir = home(t,'quickstart');
  fs.mkdirSync(path.join(dir,'.claude'),{recursive:true});
  fs.writeFileSync(path.join(dir,'.claude','CLAUDE.md'),'Synthetic fern conventions for Claude Code.');
  fs.mkdirSync(path.join(dir,'.config','opencode'),{recursive:true});
  fs.writeFileSync(path.join(dir,'.config','opencode','AGENTS.md'),'Synthetic fern rules for OpenCode.');
  const env = {HOME:dir,XDG_CONFIG_HOME:dir+'/.config',XDG_STATE_HOME:dir+'/.state'};
  const r = cli(dir,['quickstart','--yes','--no-activate','--embedder','hash','--scanner','builtin','--query','fern'],{env});
  assert.equal(r.status,0,r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.ok,true);
  assert.equal(summary.ephemeralKeys,true);
  assert.ok(summary.enabledSources >= 2);
  assert.ok(summary.sampleHitCount >= 1);
  assert.ok(summary.mcpSnippets['claude-code']);
  assert.ok(summary.mcpSnippets.cursor);
  assert.ok(summary.mcpSnippets.opencode);
  const savedConfig = fs.readFileSync(path.join(dir,'.config','shared-agent-memory','config.json'),'utf8');
  assert.doesNotMatch(savedConfig,/writeKey|readKey|SAM_/);
});

test('built-in ollama bridge forwards loopback HTTP over a private 0600 Unix socket', async t => {
  const dir = home(t,'bridge');
  const vector = Array(768).fill(0.5);
  const upstream = http.createServer(async (req,res) => {
    if (req.url === '/api/embed') {
      for await (const _ of req) {}
      res.end(JSON.stringify({embeddings:[vector]}));
      return;
    }
    res.end(JSON.stringify({models:[{name:'nomic-embed-text:latest'}]}));
  });
  await new Promise(resolve => upstream.listen(0,'127.0.0.1',resolve));
  const addr = upstream.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  let bridge = null;
  try {
    bridge = await startOllamaBridge(path.join(dir,'.state','shared-agent-memory'),{port});
    const stat = fs.lstatSync(bridge.socketPath);
    assert.equal(stat.mode & 0o777, 0o600);
    assert.deepEqual(await ollamaEmbedder(bridge.url).embed('Synthetic fern.'), vector);
  } finally {
    if (bridge) await bridge.close();
    await new Promise(resolve => upstream.close(resolve));
  }
  assert.equal(fs.existsSync(bridge.socketPath), false);
});

test('star tip prints once on interactive TTY and respects opt-out flags', t => {
  const dir = home(t,'star');
  const stateDir = path.join(dir,'.state','shared-agent-memory');
  const out = [];
  const write = s => out.push(s);
  assert.equal(maybePrintStarTip(stateDir,{env:{},isTTY:false,write}),false);
  assert.equal(maybePrintStarTip(stateDir,{env:{CI:'1'},isTTY:true,write}),false);
  assert.equal(maybePrintStarTip(stateDir,{env:{SAM_NO_STAR_PROMPT:'1'},isTTY:true,write}),false);
  assert.equal(maybePrintStarTip(stateDir,{env:{},isTTY:true,write}),true);
  assert.equal(out.length,1);
  assert.match(out[0],/github\.com\/aunysillyme-dev\/shared-agent-memory/);
  assert.equal(maybePrintStarTip(stateDir,{env:{},isTTY:true,write}),false);
  assert.equal(out.length,1);
});
