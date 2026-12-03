import {demand} from '../lib/errors.js';
export function guard(inventory,stored){
 demand(Object.values(inventory).some(paths=>paths.length>0),'EMPTY_INVENTORY',409);
 const scoped=stored.filter(f=>Object.hasOwn(inventory,f.ai));
 const removed=scoped.filter(f=>!inventory[f.ai].includes(f.path));
 demand(!(removed.length>20&&removed.length>scoped.length/2),'MASS_DELETE_REFUSED',409);
 return removed;
}
