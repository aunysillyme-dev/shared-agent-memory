import {demand,SamError} from '../lib/errors.js';
export async function scan(batch,scanner){
 demand(scanner&&scanner.available(),'SCANNER_UNAVAILABLE',503);
 // Include unchanged inventory paths, not just the changed files.
 const paths=Object.values(batch.inventory).flat();const chunks=batch.files.flatMap(f=>[...f.chunks,f.chunks.join('')]);
 let result;try{result=await scanner.scan([...paths,...chunks]);}catch{throw new SamError('SCANNER_UNAVAILABLE',503);}
 demand(result==='clean',result==='secret'?'SECRET_DETECTED':'SCANNER_UNAVAILABLE',result==='secret'?422:503);return batch;
}
