import { SamError } from '../lib/errors.js';
export function normalize(bytes,adapter='text') {
  let encoding='utf-8';
  if(bytes[0]===0xff&&bytes[1]===0xfe) encoding='utf-16le';
  if(bytes[0]===0xfe&&bytes[1]===0xff) encoding='utf-16be';
  let text;try {text=new TextDecoder(encoding,{fatal:true}).decode(bytes);} catch {throw new SamError('INVALID_ENCODING');}
  text=text.replaceAll('\r\n','\n').replaceAll('\r','\n');
  if(adapter==='chatgpt-export') {
    let data;try{data=JSON.parse(text);}catch{throw new SamError('INVALID_EXPORT');}
    if(!Array.isArray(data)) throw new SamError('INVALID_EXPORT');
    text=data.flatMap(c=>Object.values(c.mapping||{}).flatMap(n=>(n.message?.content?.parts||[]).filter(p=>typeof p==='string'))).join('\n\n');
  }
  return text.replace(/^---\n(?:[^\n]*\n)*?---(?:\n|$)/,'');
}
