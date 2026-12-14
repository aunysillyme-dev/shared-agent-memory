import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { verifySocketPath } from '../lib/connection.js';
import { demand } from '../lib/errors.js';

export function listener(config, options, handler) {
  if (options.host !== undefined || options.port !== undefined) {
    demand(config.tlsCert && config.tlsKey, 'TLS_CERT_AND_KEY_REQUIRED');
    const server = https.createServer({
      cert: fs.readFileSync(config.tlsCert), key: fs.readFileSync(config.tlsKey), minVersion: 'TLSv1.2',
    }, handler);
    return { server, listen: ready => server.listen(Number(options.port ?? 32123), options.host || '127.0.0.1', ready) };
  }
  const configuredSocket = config.localSocket || path.join(config.stateDir, 'server.sock');
  demand(path.isAbsolute(configuredSocket), 'INVALID_SOCKET_PATH');
  const socketPath = path.resolve(configuredSocket);
  verifySocketPath(socketPath, { listening: true });
  const server = http.createServer(handler);
  return { server, listen: ready => server.listen(socketPath, ready) };
}
