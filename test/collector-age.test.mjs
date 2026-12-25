import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { once } from 'node:events';
import { home, envFor, configure, socketEndpoint, beforeHomeCleanup } from './helpers.mjs';
import { loadConfig } from '../src/collector/02-load-config.js';
import { collect, snapshot } from '../src/collector/collect.js';
import { rebuild } from '../src/ops/33-rebuild.js';
import { validate } from '../src/server/16-validate.js';

test('16 source timestamps are optional, bounded integer milliseconds', () => {
  const file = {ai:'a', path:'/note.md', fingerprint:'a'.repeat(64), chunks:['synthetic']};
  const check = extra => validate({device:'test', inventory:{a:[file.path]}, files:[{...file,...extra}]});
  check({});
  for (const modifiedAt of [0, 1, 8640000000000000]) check({modifiedAt});
  for (const modifiedAt of [undefined, null, '1', true, -1, 1.5, NaN, Infinity, 8640000000000001]) {
    assert.throws(() => check({modifiedAt}), /INVALID_MODIFIED_AT/);
  }
  assert.throws(() => check({modifiedAt:1, extra:true}), /INVALID_BATCH/);
});

test('04 source age comes from the descriptor read, without changing fingerprints', t => {
  const dir = home(t);
  const path = dir + '/fixture.md';
  fs.writeFileSync(path, 'Synthetic fern.');
  const config = {home:dir, configDir:dir, project:dir, device:'test', sources:{sources:[{ai:'a', pattern:path, enabled:true}]}};
  const scan = () => snapshot(config, {}).files[0];
  const original = scan();
  const fstat = fs.fstatSync;
  let time = 1234.75;
  t.mock.method(fs, 'fstatSync', fd => Object.assign(fstat(fd), {mtimeMs:time}));
  assert.deepEqual(scan(), {...original, modifiedAt:1234});
  time = -1;
  assert.equal(Object.hasOwn(scan(), 'modifiedAt'), false);
});

test('collection and rebuild send timestamps only to servers advertising support', async t => {
  const dir = home(t);
  const {socketPath, url} = socketEndpoint(t, dir);
  const env = envFor(dir);
  const path = dir + '/fixture.md';
  const modifiedAt = Date.UTC(2020, 0, 1);
  fs.writeFileSync(path, 'Synthetic fern.');
  fs.utimesSync(path, modifiedAt / 1000, modifiedAt / 1000);
  configure(dir, url, [{ai:'a', pattern:path, enabled:true}]);
  const config = loadConfig(env);
  const uploads = [];
  let capabilities = {};
  const server = http.createServer(async (req, res) => {
    const send = result => res.end(JSON.stringify(result));
    if (req.url.startsWith('/status?')) return send({known:true, sources:{a:1}, ...capabilities});
    const data = [];
    for await (const chunk of req) data.push(chunk);
    const body = JSON.parse(Buffer.concat(data));
    if (req.url === '/rebuild/start') return send({id:'fixture', ...capabilities});
    if (req.url === '/rebuild/fixture/commit') return send({rebuilt:1});
    uploads.push(body.files[0]);
    send({acknowledged:body.files.map(({ai,path}) => ({ai,path}))});
  });
  server.listen(socketPath);
  await once(server, 'listening');
  beforeHomeCleanup(t, () => new Promise(resolve => server.close(resolve)));

  await collect(config, {env});
  await rebuild(config, {env, confirm:true});
  capabilities = {supportsModifiedAt:true};
  assert.equal(JSON.parse(await collect(config, {env})).sent, 0);
  await collect(config, {env, force:true});
  await rebuild(config, {env, confirm:true});
  const {modifiedAt:stamp, ...legacy} = snapshot(config, env).files[0];
  assert.equal(stamp, modifiedAt);
  assert.deepEqual(uploads, [legacy, legacy, {...legacy,modifiedAt}, {...legacy,modifiedAt}]);
  const now = new Date();
  fs.utimesSync(path, now, now);
  assert.equal(JSON.parse(await collect(config, {env})).sent, 0);
});
