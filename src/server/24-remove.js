export function remove(store,device,removed){for(const f of removed)store.removeFile(device,f.ai,f.path);store.prune();return removed.length;}
