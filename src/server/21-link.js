import {sha256} from '../lib/files.js';
export function link(files){return files.flatMap(f=>f.chunks.map((text,ordinal)=>({ai:f.ai,path:f.path,ordinal,modifiedAt:f.modifiedAt,hash:sha256(text),text})));}
