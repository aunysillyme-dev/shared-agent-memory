export class SamError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; this.manifestPath = undefined; }
}
export function demand(condition, code, status = 400) { if (!condition) throw new SamError(code, status); }
