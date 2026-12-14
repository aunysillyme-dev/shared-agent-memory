import {demand} from '../lib/errors.js';
export function guard(inventory,stored){
 demand(Object.values(inventory).some(paths=>paths.length>0),'EMPTY_INVENTORY',409);
 const included=new Map(Object.entries(inventory).map(([ai,paths])=>[ai,new Set(paths)]));
 const scoped=stored.filter(f=>included.has(f.ai));
 const removed=scoped.filter(f=>!included.get(f.ai).has(f.path));
 demand(!(removed.length>20&&removed.length>scoped.length/2),'MASS_DELETE_REFUSED',409);
 return removed;
}
