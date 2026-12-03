import { atomicWrite } from '../lib/files.js';
import { fileId } from './08-diff.js';
import { demand } from '../lib/errors.js';
export function acknowledgedState(previous,files,acks,inventory) {
  const fingerprints={...previous};const offered=new Map(files.map(f=>[fileId(f),f.fingerprint]));
  for(const ack of acks) {const id=fileId(ack);demand(offered.has(id),'INVALID_ACK');fingerprints[id]=offered.get(id);}
  for(const id of Object.keys(fingerprints)) {const [ai,p]=id.split('\0');if(Object.hasOwn(inventory,ai)&&!inventory[ai].includes(p))delete fingerprints[id];}
  return fingerprints;
}
export function save(file,state) { atomicWrite(file,JSON.stringify(state)); }
