import { sha256 } from '../lib/files.js';
export function fingerprint(bytes) { return sha256(bytes); }
