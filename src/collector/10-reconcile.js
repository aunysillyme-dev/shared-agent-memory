export function reconcile(files,changed,saved,remoteCounts) {
  const resend=new Set(changed);
  for(const f of files) if((remoteCounts[f.ai]??0)===0&&Object.keys(saved).some(k=>k.startsWith(`${f.ai}\0`))) resend.add(f);
  return [...resend];
}
