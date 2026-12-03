import {sha256} from '../lib/files.js';
export function dedupe(files){const unique=new Map();for(const f of files)for(const text of f.chunks)unique.set(sha256(text),text);return unique;}
