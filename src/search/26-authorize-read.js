import {authorize} from '../lib/auth.js';
export function authorizeRead(header,key){return authorize(header,key);}
