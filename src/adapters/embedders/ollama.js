import { LIMITS } from '../../lib/constants.js';
import { jsonRequest } from '../../lib/connection.js';
import { demand, SamError } from '../../lib/errors.js';

export function ollamaEmbedder(address = '') {
  const embed = async (text, signal = undefined) => {
    demand(address, 'EMBEDDER_ENDPOINT_REQUIRED', 503);
    let reply;
    try {
      reply = await jsonRequest(address, '/api/embed', { body: { model: 'nomic-embed-text', input: text }, signal });
    } catch { throw new SamError('EMBEDDER_UNAVAILABLE', 503); }
    demand(reply.status === 200, 'EMBEDDER_UNAVAILABLE', 503);
    return reply.data?.embeddings?.[0];
  };
  return { id: 'ollama:nomic-embed-text:768', embed,
    available: async (signal = undefined) => {
      try { return (await embed('health check', signal)).length === LIMITS.dimensions; }
      catch { return false; }
    } };
}
