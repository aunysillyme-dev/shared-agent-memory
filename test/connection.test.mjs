import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { loadConfig } from '../src/collector/02-load-config.js';
import { request } from '../src/collector/12-send.js';
import { ollamaEmbedder } from '../src/adapters/embedders/ollama.js';
import { listener } from '../src/server/listener.js';
import { home, configure, envFor, socketEndpoint } from './helpers.mjs';

test('the earlier local default upgrades to the protected socket', t => {
  const dir = home(t);
  configure(dir, 'http://127.0.0.1:32123', []);
  const { socketPath, url } = socketEndpoint(t, dir);
  assert.equal(loadConfig({ ...envFor(dir), SAM_SOCKET_PATH: socketPath }).server, url);
});

test('unverified endpoint configuration is refused before any HTTP request', async t => {
  const dir = home(t);
  const { socketPath, url } = socketEndpoint(t, dir);
  const transport = t.mock.method(http, 'request', () => { throw Error('unexpected network request'); });
  await assert.rejects(request('http://127.0.0.1:1', '/health', 'synthetic-key'), /SECURE_ENDPOINT_REQUIRED/);
  await assert.rejects(ollamaEmbedder('http://localhost:1').embed('Synthetic fern.'), /EMBEDDER_UNAVAILABLE/);
  await assert.rejects(ollamaEmbedder().embed('Synthetic fern.'), /EMBEDDER_ENDPOINT_REQUIRED/);
  fs.chmodSync(path.dirname(socketPath), 0o755);
  await assert.rejects(request(url, '/health', 'synthetic-key'), /UNSAFE_SOCKET_DIRECTORY/);
  fs.chmodSync(path.dirname(socketPath), 0o700);
  fs.writeFileSync(socketPath, 'synthetic file');
  await assert.rejects(request(url, '/health', 'synthetic-key'), /UNSAFE_SOCKET/);
  assert.equal(transport.mock.callCount(), 0);
  assert.throws(() => listener({}, { port: 0 }, () => {}), /TLS_CERT_AND_KEY_REQUIRED/);
});

test('configured HTTPS verification is mandatory', async t => {
  const transport = t.mock.method(https, 'request', (_url, options) => {
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.path, '/health');
    throw Error('synthetic TLS refusal');
  });
  await assert.rejects(request('https://localhost:1', '/health', 'synthetic-key'), /SERVER_UNAVAILABLE/);
  assert.equal(transport.mock.callCount(), 1);
});

test('embedding works through an explicitly configured private socket', async t => {
  const { socketPath, url } = socketEndpoint(t);
  const vector = Array(768).fill(1);
  const server = http.createServer(async (req, res) => {
    assert.equal(req.url, '/api/embed');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.deepEqual(JSON.parse(Buffer.concat(chunks)), { model: 'nomic-embed-text', input: 'Synthetic fern.' });
    res.end(JSON.stringify({ embeddings: [vector] }));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(socketPath, resolve));
  try { assert.deepEqual(await ollamaEmbedder(url).embed('Synthetic fern.'), vector); }
  finally { await new Promise(resolve => server.close(resolve)); }
});
