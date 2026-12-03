import { LIMITS } from '../lib/constants.js';
export function chunk(text,cap=LIMITS.chunkChars) {
  const pieces=text.split(/(?=^#{1,6} )|(?<=\n\n)/m);const result=[];let current='';
  for(const piece of pieces) {
    if(current.length+piece.length>cap&&current) {result.push(current);current='';}
    let rest=piece;
    while(rest.length>cap) {result.push(rest.slice(0,cap));rest=rest.slice(cap);}
    current+=rest;
  }
  if(current) result.push(current);return result;
}
