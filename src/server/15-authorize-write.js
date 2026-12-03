import {authorize} from '../lib/auth.js';
export function authorizeWrite(header,key){return authorize(header,key);}
