import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ensureDir } from '../lib/files.js';
import { socketUrl, verifySocketPath } from '../lib/connection.js';
import { demand } from '../lib/errors.js';

/** Probe whether local loopback Ollama is accepting TCP connections. */
export function probeLoopbackOllama(port = 11434, timeoutMs = 600) {
  demand(Number.isInteger(port) && port >= 1 && port <= 65535, 'INVALID_PORT');
  return new Promise((resolve) => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs, () => done(false));
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
  });
}

/**
 * Start a private 0600 Unix-domain socket bridge forwarding strictly to
 * loopback 127.0.0.1:<port> so users do not need socat for local Ollama.
 */
export async function startOllamaBridge(stateDir, { port = 11434 } = {}) {
  demand(Number.isInteger(port) && port >= 1 && port <= 65535, 'INVALID_PORT');
  let dir = stateDir;
  let tempDir = null;
  let socketPath = path.join(dir, 'ollama-bridge.sock');
  if (Buffer.byteLength(socketPath) > 103) {
    tempDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sam-ob-'));
    fs.chmodSync(tempDir, 0o700);
    dir = tempDir;
    socketPath = path.join(dir, 'o.sock');
  } else {
    ensureDir(dir);
  }
  try { fs.unlinkSync(socketPath); } catch {}
  verifySocketPath(socketPath, { listening: true });

  const sockets = new Set();
  const server = net.createServer((client) => {
    const upstream = net.createConnection({ host: '127.0.0.1', port });
    sockets.add(client);
    sockets.add(upstream);
    client.pipe(upstream);
    upstream.pipe(client);
    const drop = () => {
      sockets.delete(client);
      sockets.delete(upstream);
      client.destroy();
      upstream.destroy();
    };
    client.on('error', drop);
    upstream.on('error', drop);
    client.on('close', () => upstream.destroy());
    upstream.on('close', () => client.destroy());
  });

  await /** @type {Promise<void>} */ (new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, () => {
      try { fs.chmodSync(socketPath, 0o600); resolve(); }
      catch (err) { reject(err); }
    });
  }));

  let closed = false;
  const close = () => /** @type {Promise<void>} */ (new Promise((resolve) => {
    if (closed) return resolve();
    closed = true;
    for (const s of sockets) s.destroy();
    server.close(() => {
      try { fs.unlinkSync(socketPath); } catch {}
      if (tempDir) { try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {} }
      resolve();
    });
  }));

  return { url: socketUrl(socketPath), socketPath, close };
}
