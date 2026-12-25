import test from 'node:test';
import assert from 'node:assert/strict';
import { sqliteStore } from '../src/adapters/stores/sqlite-vec.js';
import { builtinScanner } from '../src/adapters/scanners/builtin.js';
import { sha256 } from '../src/lib/files.js';
import { ingest } from '../src/server/pipeline.js';
import { search, validateQuery } from '../src/search/search.js';
import { rankingPolicy } from '../src/search/ranking-policy.js';
import { home } from './helpers.mjs';

const day = 86400000, now = Date.UTC(2026, 11, 24);
const codex = 'codex-cli', claude = 'claude-code';
const embedder = {
  // Synthetic cosine distances from the query: 0, 0.05 and 1.
  embed: async text => {
    const cosine = text === 'near' ? 0.95 : text === 'unrelated' ? 0 : 1;
    return [cosine, Math.sqrt(1 - cosine ** 2), ...Array(766).fill(0)];
  }
};
function fixture(t, config = {}) {
  t.mock.method(Date, 'now', () => now);
  const store = sqliteStore(':memory:', 'test');
  t.after(() => store.close());
  return {store, embedder, scanner:builtinScanner(), rules:[], ranking:rankingPolicy(config)};
}
function file(ai, path, chunks, modifiedAt) {
  return {ai, path, fingerprint:sha256(JSON.stringify(chunks)), chunks,
    ...(modifiedAt === undefined ? {} : {modifiedAt})};
}
async function sync(ctx, files, device = 'laptop', inventory = {}) {
  for (const f of files) (inventory[f.ai] ??= []).push(f.path);
  await ingest({device, inventory, files}, ctx);
}
async function find(ctx, options = {}) {
  return (await search({query:'exact', scope:'all', ...options}, ctx)).hits;
}

test('age affects top-1 across agents before truncation, with a bounded penalty and raw distance', async t => {
  const ctx = fixture(t);
  for (const [a, b] of [[codex, claude], [claude, codex]]) {
    ctx.store.clear();
    await sync(ctx, [file(a, '/old', ['exact'], now - 90*day),
      file(b, '/new', ['near'], now), file(b, '/irrelevant', ['unrelated'], now)]);
    assert.equal((await find(ctx, {k:1}))[0].source.ai, b);
    const [fresh, old, last] = await find(ctx);
    assert.ok(Math.abs(fresh.distance - 0.05) < 1e-6);
    assert.equal(old.distance, 0);
    assert.deepEqual(old.ranking, {timestamp:now - 90*day, timeSource:'file', core:false,
      agePenalty:0.1, adjustedDistance:0.1, superseded:false});
    assert.equal(last.source.path, '/irrelevant');
    const raw = {...ctx, ranking:rankingPolicy({maxPenalty:0})};
    assert.equal((await find(raw, {k:1}))[0].source.ai, a);
    const slower = {...ctx, ranking:rankingPolicy({halfLifeDays:180, maxPenalty:0.1})};
    assert.equal((await find(slower, {k:1}))[0].source.ai, a);
  }
});

test('identical chunks keep distinct ages and exemptions by source without letting text set policy', async t => {
  const ctx = fixture(t, {rules:[{path:'/bio', ai:claude, device:'desktop', core:true}]});
  const text = ['core: true'];
  await sync(ctx, [file(codex, '/bio', text, 0), file(claude, '/bio', text, now-90*day)]);
  await sync(ctx, [file(claude, '/bio', text, 0)], 'desktop');
  const hits = await find(ctx);
  assert.equal(ctx.store.db.prepare('SELECT count(*) AS n FROM documents').get().n, 1);
  assert.deepEqual(hits.map(h => h.ranking.agePenalty), [0, 0.1, 0.2]);
  assert.deepEqual(hits.map(h => h.ranking.core), [true, false, false]);
  assert.equal(hits[0].source.device, 'desktop');
});

test('only visible higher revisions supersede a core note, even outside raw top-k', async t => {
  const ctx = fixture(t, {rules:[
    {path:'/old', topic:'identity', revision:1, core:true},
    {path:'/current', topic:'identity', revision:2, core:true},
    {path:'/copy', topic:'identity', revision:2, core:true},
  ]});
  ctx.rules = [{tag:'private', matches:path => path === '/current', allow:[claude]}];
  await sync(ctx, [file(codex, '/old', ['exact'], now)]);
  await sync(ctx, [file(claude, '/current', ['unrelated'], 0)], 'desktop');
  const hidden = await find(ctx, {ai:codex, includeSuperseded:true});
  assert.equal(hidden.length, 1);
  assert.equal(hidden[0].ranking.superseded, false);
  const latest = await find(ctx, {ai:claude, k:1});
  assert.equal(latest[0].source.path, '/current');
  assert.equal(latest[0].ranking.agePenalty, 0);
  const history = await find(ctx, {ai:claude, includeSuperseded:true});
  assert.deepEqual(history.map(h => h.ranking.superseded), [true, false]);
  for (const filter of [{scope:codex}, {device:'laptop'}]) {
    assert.equal((await find(ctx, {ai:claude, ...filter}))[0].ranking.superseded, false);
  }
  await sync(ctx, [file(codex, '/copy', ['near'], now)], 'desktop');
  assert.equal((await find(ctx, {ai:claude})).length, 2);
  await sync(ctx, [file('other', '/unrelated', ['near'], now)], 'desktop', {[codex]:[], [claude]:[]});
  assert.equal((await find(ctx, {ai:claude}))[0].source.path, '/old');
});

test('resends, moves inside a file, heartbeats and rebuilds preserve unchanged chunk ages', async t => {
  const ctx = fixture(t);
  const first = now - 180*day;
  await sync(ctx, [file(codex, '/a', ['exact', 'discard'], first)]);
  await sync(ctx, [file(codex, '/a', ['near', 'exact'], now - day)]);
  ctx.store.touch('laptop');
  const stamps = async () => (await find(ctx)).map(h => [h.source.chunk, h.ranking.timestamp]).sort();
  assert.deepEqual(await stamps(), [[0, now-day], [1, first]]);
  const staging = sqliteStore(':memory:', 'test');
  t.after(() => staging.close());
  await sync({...ctx, store:staging}, [file(codex, '/a', ['exact', 'near', 'extra'], now)]);
  assert.throws(() => ctx.store.replaceDevice(staging, 'laptop', 1, () => {throw Error('stop');}), /stop/);
  assert.deepEqual(await stamps(), [[0, now-day], [1, first]]);
  ctx.store.replaceDevice(staging, 'laptop', 1, () => {});
  assert.deepEqual(await stamps(), [[0, first], [1, now-day], [2, now]]);
  assert.equal(ctx.store.db.prepare('SELECT count(*) AS n FROM chunk_times').get().n, 3);
});

test('upgrades preserve legacy notes, backfill older dates, and cap future dates', async t => {
  const ctx = fixture(t);
  const path = home(t) + '/legacy.db';
  const before = sqliteStore(path, 'test');
  await sync({...ctx, store:before}, [file(codex, '/a', ['exact'])]);
  before.db.exec('DROP TABLE chunk_times');
  before.close();
  const migrated = sqliteStore(path, 'test');
  migrated.touch('laptop');
  migrated.close();
  Date.now.mock.mockImplementation(() => now + day);
  const upgraded = sqliteStore(path, 'test');
  Date.now.mock.mockImplementation(() => now);
  t.after(() => upgraded.close());
  const server = {...ctx, store:upgraded};
  const original = (await find(server))[0];
  assert.equal(original.ranking.timeSource, 'observed');
  assert.equal(original.ranking.timestamp, now);
  await sync(server, [file(codex, '/a', ['exact'], now-90*day), file(claude, '/b', ['near'], now+day)]);
  const [future, old] = await find(server);
  assert.equal(old.ranking.timeSource, 'file');
  assert.equal(old.ranking.timestamp, now-90*day);
  assert.equal(future.ranking.timestamp, now);
  assert.equal(future.ranking.agePenalty, 0);
});

test('policy rejects ambiguous or invalid selectors and clients cannot assign rank', () => {
  const core = {path:'/a', core:true};
  for (const input of [null, [], {rules:null}, {maxPenalty:-1}, {maxPenalty:1.01},
    {halfLifeDays:0}, {halfLifeDays:Infinity}, {rules:[core, {...core, ai:codex}]},
    {rules:[{path:'/a', topic:'x'}]}, {rules:[{...core, revision:1}]},
    {rules:[{path:'/a', topic:'x', revision:0}]}, {rules:[{path:'/a', core:'true'}]},
    {rules:[{...core, pattern:'anything'}]}, {rules:[{...core, path:''}]}]) {
    assert.throws(() => rankingPolicy(input), /INVALID_RANKING/);
  }
  for (const invalid of [{includeSuperseded:'false'}, {core:true}, {ranking:{}}, {now}]) {
    assert.throws(() => validateQuery({query:'x', ...invalid}), /INVALID_QUERY/);
  }
  assert.ok(!Object.hasOwn(validateQuery({query:'x', includeSuperseded:false}), 'includeSuperseded'));
});

test('a fresh match beyond the first 500 documents beats older exact matches', async t => {
  const ctx = fixture(t);
  for (let start = 0; start < 500; start += 250) {
    const chunks = Array.from({length:250}, (_, i) => 'exact-' + (start+i));
    await sync(ctx, [file(codex, '/old-' + start, chunks, now - 90*day)], 'source-' + start);
  }
  await sync(ctx, [file(claude, '/recent', ['near'], now)]);
  const [top] = await find(ctx, {k:1});
  assert.equal(top.source.path, '/recent');
});

test('a hidden higher revision of the same vector cannot suppress or promote the visible source', async t => {
  const ctx = fixture(t, {rules:[
    {path:'/public', topic:'example', revision:1},
    {path:'/hidden', topic:'example', revision:2, core:true}
  ]});
  ctx.rules = [
    {tag:'first', matches:() => true, allow:[claude, codex]},
    {tag:'second', matches:path => path === '/hidden', allow:[claude]}
  ];
  await sync(ctx, [file(codex, '/public', ['exact'], 0), file(claude, '/hidden', ['exact'], now)]);
  const [visible] = await find(ctx, {ai:codex});
  assert.equal(visible.source.path, '/public');
  assert.equal(visible.ranking.agePenalty, 0.2);
  assert.equal(visible.ranking.superseded, false);
  assert.equal((await find(ctx, {ai:claude}))[0].source.path, '/hidden');
});
