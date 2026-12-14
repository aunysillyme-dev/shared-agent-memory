import { LIMITS } from '../lib/constants.js';
import { SamError } from '../lib/errors.js';

export const SERVER_LIMITS = Object.freeze({ mutations: 8, reads: 4, sockets: 16 });

/** Reserve a full request's body budget before reading any bytes. */
export function requestSlots(capacity) {
  let used = 0;
  return () => {
    if (used >= capacity) throw new SamError('SERVER_BUSY', 503);
    used++;
    return () => { used--; };
  };
}

export async function requestWork(req, res, reserve, operation) {
  const release = reserve();
  const controller = new AbortController();
  const { signal } = controller;
  const deadline = performance.now() + LIMITS.requestMs;
  const expire = () => controller.abort(new SamError('REQUEST_DEADLINE', 504));
  const disconnect = () => controller.abort(new SamError('REQUEST_CLOSED', 499));
  const check = () => {
    if (performance.now() >= deadline) expire();
    signal.throwIfAborted();
  };
  const timer = setTimeout(expire, LIMITS.requestMs);
  const stopReading = () => { if (!req.complete) req.destroy(); };
  res.once('close', disconnect);
  signal.addEventListener('abort', stopReading, { once: true });
  try {
    check();
    return await operation({ signal, check });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stopReading);
    res.off('close', disconnect);
    release();
  }
}

export function mutationQueue() {
  const pending = [];
  let running = false;

  function advance() {
    if (running || !pending.length) return;
    running = true;
    const entry = pending.shift();
    entry.signal.removeEventListener('abort', entry.cancel);
    Promise.resolve().then(() => {
      entry.signal.throwIfAborted();
      return entry.operation();
    }).then(entry.resolve, entry.reject).finally(() => {
      running = false;
      advance();
    });
  }

  return (signal, operation) => new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const entry = { signal, operation, resolve, reject, cancel() {
      pending.splice(pending.indexOf(entry), 1);
      reject(signal.reason);
    } };
    pending.push(entry);
    signal.addEventListener('abort', entry.cancel, { once: true });
    advance();
  });
}
