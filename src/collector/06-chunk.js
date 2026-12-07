import { LIMITS } from '../lib/constants.js';
import { demand } from '../lib/errors.js';

export function chunk(text, cap = LIMITS.chunkChars) {
  demand(Number.isInteger(cap) && cap > 0, 'INVALID_CHUNK_LIMIT');
  const pieces = text.split(/(?=^#{1,6} )|(?<=\n\n)/m);
  const result = [];
  let current = '';
  for (const piece of pieces) {
    if (current.length + piece.length > cap && current) {
      result.push(current);
      current = '';
    }

    let offset = 0;
    while (piece.length - offset > cap) {
      let end = offset + cap;
      const last = piece.charCodeAt(end - 1);
      const next = piece.charCodeAt(end);
      if (last >= 0xd800 && last <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) end--;
      demand(end > offset, 'INVALID_CHUNK_LIMIT');
      result.push(piece.slice(offset, end));
      offset = end;
    }
    current += piece.slice(offset);
  }
  if (current) result.push(current);
  return result;
}
