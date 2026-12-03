import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../lib/yaml.js';
import { demand } from '../lib/errors.js';
/** Small JSON Schema validator for the schema vocabulary used by profiles. */
export function validateSchema(value, schema, root = schema) {
  if(schema.$ref) return validateSchema(value,schema.$ref.slice(2).split('/').reduce((o,k)=>o[k],root),root);
  if(schema.allOf) schema.allOf.forEach(s=>validateSchema(value,s,root));
  if(schema.type) {
    const types=Array.isArray(schema.type)?schema.type:[schema.type];
    demand(types.some(t=>t==='null'?value===null:t==='array'?Array.isArray(value):t==='object'?value!==null&&typeof value==='object'&&!Array.isArray(value):typeof value===t),'INVALID_PROFILE');
  }
  if(schema.enum) demand(schema.enum.includes(value),'INVALID_PROFILE');
  if(Object.hasOwn(schema,'const')) demand(value===schema.const,'INVALID_PROFILE');
  if(schema.pattern&&typeof value==='string') demand(new RegExp(schema.pattern).test(value),'INVALID_PROFILE');
  if(Array.isArray(value)&&schema.items) value.forEach(v=>validateSchema(v,schema.items,root));
  if(value&&typeof value==='object'&&!Array.isArray(value)) {
    for(const key of schema.required||[]) demand(Object.hasOwn(value,key),'INVALID_PROFILE');
    for(const [k,v] of Object.entries(value)) {
      if(schema.additionalProperties===false) demand(Object.hasOwn(schema.properties||{},k),'INVALID_PROFILE');
      if(schema.properties?.[k]) validateSchema(v,schema.properties[k],root);
    }
  }
  return value;
}
export function loadProfiles(root = fileURLToPath(new URL('../../profiles/',import.meta.url))) {
  const schema=JSON.parse(fs.readFileSync(new URL('../../schemas/profile.schema.json',import.meta.url),'utf8'));
  return fs.readdirSync(root,{recursive:true}).filter(p=>p.endsWith('.yaml')).sort().map(p=>validateSchema(parseYaml(fs.readFileSync(`${root}/${p}`,'utf8')),schema));
}
