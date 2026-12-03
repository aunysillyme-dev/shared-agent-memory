import {LIMITS} from '../lib/constants.js';
export function freshness(devices,now=Date.now()){return devices.map(d=>({device:d.device,ageMs:Math.max(0,now-d.acknowledged),stale:now-d.acknowledged>LIMITS.staleHours*3600000}));}
