import { jsonRequest } from '../lib/connection.js';
import { demand, SamError } from '../lib/errors.js';
export async function request(server,route,key,body) {
  demand(key,'MISSING_KEY');
  let status, data;
  try { ({ status, data } = await jsonRequest(server,route,{headers:{authorization:`Bearer ${key}`},body})); }
  catch(error) { if(error instanceof SamError)throw error;throw new SamError('SERVER_UNAVAILABLE',503); }
  if(status<200||status>=300) throw new SamError(/^[A-Z_]+$/.test(data?.error)?data.error:'SERVER_REFUSED',status);
  return data;
}
export async function send(server,key,batches,onAck=(acks,batch)=>{},partial=false) {
  for(const batch of batches) {
    const reply=await request(server,partial?'/collect?partial=1':'/collect',key,batch);
    demand(Array.isArray(reply.acknowledged),'INVALID_ACK');
    onAck(reply.acknowledged,batch);
  }
}
