export class SamError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; this.manifestPath = undefined; }
}
export function demand(condition, code, status = 400) { if (!condition) throw new SamError(code, status); }

const temporary = new Set(['EAGAIN', 'EBUSY', 'EDEADLK', 'EINTR', 'ESTALE', 'ETIMEDOUT']);

// Keep only a retry decision. Filesystem exceptions may contain private paths.
export class SourceReadError extends SamError {
  constructor(error) {
    super('UNREADABLE_SOURCE');
    this.retryable = temporary.has(error.code);
  }
}
