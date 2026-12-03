export function inventory(files,sources=[]) {
  const result=Object.create(null);
  for(const s of sources) result[s.ai]=[];
  for(const f of files) (result[f.ai]??=[]).push(f.path);
  for(const ai of Object.keys(result)) result[ai]=[...new Set(result[ai])].sort();
  return result;
}
