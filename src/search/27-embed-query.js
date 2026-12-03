import {vector} from '../server/20-embed.js';import {SamError} from '../lib/errors.js';
export async function embedQuery(query,embedder){try{return vector(await embedder.embed(query));}catch{throw new SamError('EMBEDDER_UNAVAILABLE',503);}}
