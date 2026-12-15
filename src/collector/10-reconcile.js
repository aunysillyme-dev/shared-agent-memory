export function reconcile(files, changed, saved, remoteCounts) {
  const confirmed = new Map();
  for (const id of Object.keys(saved)) {
    const ai = id.slice(0, id.indexOf('\0'));
    confirmed.set(ai, (confirmed.get(ai) ?? 0) + 1);
  }
  const resend = new Set(changed);
  for (const file of files) {
    // Counts identify the affected agent but cannot identify which files were lost.
    const held = Object.hasOwn(remoteCounts, file.ai) ? remoteCounts[file.ai] : 0;
    if (held < (confirmed.get(file.ai) ?? 0)) resend.add(file);
  }
  return [...resend];
}
