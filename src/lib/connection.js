import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIMITS } from './constants.js';
import { demand, SamError } from './errors.js';
import { assertSourceAcl, trustedPath } from './source-trust.js';

export function socketUrl(file) {
  demand(path.isAbsolute(file), 'INVALID_SOCKET_PATH');
  return pathToFileURL(file).href.replace(/^file:/, 'unix:');
}

export function endpoint(address) {
  let url;
  try { url = new URL(address); } catch { throw new SamError('INVALID_ENDPOINT'); }
  demand(!url.username && !url.password && !url.search && !url.hash, 'INVALID_ENDPOINT');
  if (url.protocol === 'https:') {
    demand(url.pathname === '/', 'INVALID_ENDPOINT');
    return { url, socketPath: null };
  }
  demand(url.protocol === 'unix:' && !url.host, 'SECURE_ENDPOINT_REQUIRED');
  let file;
  try { file = fileURLToPath(url.href.replace(/^unix:/, 'file:')); }
  catch { throw new SamError('INVALID_SOCKET_PATH'); }
  demand(path.isAbsolute(file) && !file.includes('\0'), 'INVALID_SOCKET_PATH');
  return { url: null, socketPath: file };
}

export function verifySocketPath(file, { listening = false } = {}) {
  demand(typeof process.geteuid === 'function', 'UNIX_SOCKET_UNSUPPORTED');
  // Across supported Unix hosts, refuse a path the OS could silently truncate.
  demand(Buffer.byteLength(file) <= 103, 'SOCKET_PATH_TOO_LONG');
  const uid = process.geteuid();
  const directory = path.dirname(file);
  demand(directory !== path.parse(directory).root, 'UNSAFE_SOCKET_DIRECTORY');
  const parent = trustedPath(directory);
  demand(parent?.isDirectory() && parent.uid === uid && !(parent.mode & 0o077), 'UNSAFE_SOCKET_DIRECTORY');
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (error) { if (listening && error.code === 'ENOENT') return; throw error; }
  if (listening) throw new SamError('SOCKET_ALREADY_EXISTS');
  demand(stat.isSocket() && stat.uid === uid, 'UNSAFE_SOCKET');
  assertSourceAcl([file]);
}

/** @param {string} address @param {string} route @param {{headers?: Record<string, string>, body?: any, signal?: AbortSignal}} options */
export async function jsonRequest(address, route, { headers = {}, body = undefined, signal = undefined } = {}) {
  const { url, socketPath } = endpoint(address);
  if (socketPath) verifySocketPath(socketPath);
  const deadline = AbortSignal.timeout(LIMITS.requestMs);
  const requestSignal = signal ? AbortSignal.any([deadline, signal]) : deadline;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const requestHeaders = payload === undefined ? headers : { ...headers,
    'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) };
  const options = { path: route, method: body === undefined ? 'GET' : 'POST',
    headers: requestHeaders, signal: requestSignal, agent: false };
  return new Promise((resolve, reject) => {
    const receive = async response => {
      let total = 0;
      const chunks = [];
      try {
        for await (const chunk of response) {
          total += chunk.length;
          demand(total <= LIMITS.batchBytes, 'INVALID_SERVER_RESPONSE', 502);
          chunks.push(chunk);
        }
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { throw new SamError('INVALID_SERVER_RESPONSE', 502); }
        resolve({ status: response.statusCode, data });
      } catch (error) { reject(error); }
    };
    const request = socketPath ? http.request({ ...options, socketPath }, receive) :
      https.request(url, { ...options, rejectUnauthorized: true }, receive);
    request.on('error', reject);
    request.end(payload);
  });
}
