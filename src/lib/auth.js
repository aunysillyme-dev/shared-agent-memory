import crypto from 'node:crypto';
import { demand } from './errors.js';
export function authorize(header,key) {
 demand(typeof key==='string'&&key.length>0,'MISSING_KEY',503);
 const given=typeof header==='string'?header:'';
 const expected=`Bearer ${key}`;
 const a=crypto.createHash('sha256').update(given).digest();const b=crypto.createHash('sha256').update(expected).digest();
 demand(crypto.timingSafeEqual(a,b),'UNAUTHORIZED',401);return true;
}
