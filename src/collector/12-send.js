import { LIMITS } from '../lib/constants.js';
import { demand, SamError } from '../lib/errors.js';
export async function request(server,route,key,body) {
  demand(key,'MISSING_KEY');
  let response;
  try {response=await fetch(server+route,{method:body===undefined?'GET':'POST',headers:{authorization:`Bearer ${key}`,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(LIMITS.requestMs),redirect:'error'});}catch{throw new SamError('SERVER_UNAVAILABLE',503);}
  let data;try{data=await response.json();}catch{throw new SamError('INVALID_SERVER_RESPONSE',502);}
  if(!response.ok) throw new SamError(/^[A-Z_]+$/.test(data.error)?data.error:'SERVER_REFUSED',response.status);
  return data;
}
export async function send(server,key,batches,onAck=(acks,batch)=>{}) {
  for(const batch of batches) {
    const reply=await request(server,'/collect',key,batch);
    demand(Array.isArray(reply.acknowledged),'INVALID_ACK');
    onAck(reply.acknowledged,batch);
  }
}
