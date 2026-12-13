import { LIMITS } from '../lib/constants.js';

export const SOURCE_LIMITS = Object.freeze({
  patterns: 256,
  depth: 64,
  directories: 2048,
  directoryEntries: 50000,
  inputBytes: 32 * LIMITS.batchBytes,
  normalizedBytes: 32 * LIMITS.batchBytes,
  chunks: 32768,
  uploadBytes: 64 * LIMITS.batchBytes,
});

export function sourceWalkBudget() {
  return { directories: 0, entries: 0, matches: 0, pathBytes: 0 };
}
