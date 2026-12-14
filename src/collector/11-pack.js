import { LIMITS } from '../lib/constants.js';
import { demand } from '../lib/errors.js';
import { SOURCE_LIMITS } from './source-limits.js';

export function pack(device, inventory, files, limits = LIMITS) {
  const header = Buffer.byteLength(JSON.stringify({ device, inventory, files: [] }));
  demand(header <= limits.batchBytes && limits.batchChunks >= 0, 'INVENTORY_TOO_LARGE');
  const batches = [];
  let pending = [];
  let bytes = header;
  let chunks = 0;
  let uploadBytes = 0;

  function finishBatch() {
    uploadBytes += bytes;
    demand(uploadBytes <= SOURCE_LIMITS.uploadBytes, 'SOURCE_LIMIT_EXCEEDED');
    batches.push({ device, inventory, files: pending });
    pending = [];
    bytes = header;
    chunks = 0;
  }

  for (const file of files) {
    const fileBytes = Buffer.byteLength(JSON.stringify(file));
    const fileChunks = file.chunks.length;
    demand(header + fileBytes <= limits.batchBytes && fileChunks <= limits.batchChunks, 'FILE_TOO_LARGE_FOR_BATCH');
    const comma = pending.length ? 1 : 0;
    if (bytes + fileBytes + comma > limits.batchBytes || chunks + fileChunks > limits.batchChunks) finishBatch();
    bytes += fileBytes + (pending.length ? 1 : 0);
    chunks += fileChunks;
    pending.push(file);
  }
  if (pending.length || !batches.length) finishBatch();
  return batches;
}
