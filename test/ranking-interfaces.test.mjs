import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { home, configure, startServer, cli } from './helpers.mjs';

test('CLI and MCP honor configured cross-agent revisions and source dates', async t => {
  const dir = home(t, 'ranking');
  const notes = [
    {ai:'codex-cli', path:dir+'/old.md', timestamp:Date.UTC(2020,0,1), text:'Synthetic loader alpha'},
    {ai:'claude-code', path:dir+'/new.md', timestamp:Date.UTC(2021,0,1), text:'Synthetic loader beta'}
  ];
  for (const {path, timestamp, text} of notes) {
    fs.writeFileSync(path, text);
    fs.utimesSync(path, timestamp / 1000, timestamp / 1000);
  }
  const sources = notes.map(({ai, path}) => ({ai, pattern:path, enabled:true}));
  const config = configure(dir, undefined, sources) + '/config.json';
  const settings = JSON.parse(fs.readFileSync(config, 'utf8'));
  settings.ranking = {halfLifeDays:1, maxPenalty:0.03, rules:notes.map(({ai,path}, i) =>
    ({ai, path, topic:'loader', revision:i+1, core:i===0}))};
  fs.writeFileSync(config, JSON.stringify(settings));
  const {server} = await startServer(t, dir);
  fs.writeFileSync(config, JSON.stringify({...settings, server}));

  function run(args, input) {
    const result = cli(dir, args, {input});
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  assert.equal(JSON.parse(run(['collect'])).sent, 2);
  const query = notes[0].text;
  const search = ['search', query, '--scope', 'all'];
  const calls = [{}, {includeSuperseded:true}].map((options, id) => JSON.stringify({
    jsonrpc:'2.0', id, method:'tools/call',
    params:{name:'memory_search', arguments:{query, scope:'all', ...options}}
  }));
  const replies = run(['mcp','--ai','codex-cli'], calls.join('\n')+'\n').split('\n').map(line => {
    const {result} = JSON.parse(line);
    assert.equal(result.isError, false);
    return JSON.parse(result.content[0].text);
  });
  assert.equal(replies.length, 2);
  for (const {hits} of [JSON.parse(run(search)), replies[0]]) {
    assert.deepEqual(hits.map(h => h.source.ai), ['claude-code']);
    assert.equal(hits[0].ranking.superseded, false);
    assert.equal(hits[0].ranking.timestamp, notes[1].timestamp);
    assert.equal(hits[0].ranking.timeSource, 'file');
    assert.equal(hits[0].ranking.agePenalty, 0.03);
  }
  for (const {hits} of [JSON.parse(run([...search, '--include-superseded'])), replies[1]]) {
    assert.equal(hits.length, 2);
    const old = hits.find(h => h.source.ai === 'codex-cli');
    assert.equal(old.ranking.timestamp, notes[0].timestamp);
    assert.equal(old.ranking.superseded, true);
    assert.equal(old.ranking.core, true);
    assert.equal(old.ranking.agePenalty, 0);
  }
});
