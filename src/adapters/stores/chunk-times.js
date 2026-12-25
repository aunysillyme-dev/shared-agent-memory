// A vector can be shared by several agents. Age belongs to the source, not
// the shared vector or its position in a particular version of the file.
export function chunkTimes(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS chunk_times(
    device TEXT, ai TEXT, path TEXT, document INTEGER REFERENCES documents(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL, timeSource TEXT NOT NULL,
    PRIMARY KEY(device,ai,path,document)
  );
  CREATE INDEX IF NOT EXISTS times_document ON chunk_times(document);`);

  // Upgrade existing stores without fabricating file dates. A later scan
  // with a real, older mtime can backfill this initial observation.
  db.prepare(`INSERT OR IGNORE INTO chunk_times
    SELECT device,ai,path,document,?,'observed' FROM links`).run(Date.now());

  const remember = db.prepare(`INSERT INTO chunk_times VALUES (?,?,?,?,?,?)
    ON CONFLICT(device,ai,path,document) DO UPDATE SET
      timestamp=excluded.timestamp, timeSource=excluded.timeSource
    WHERE chunk_times.timeSource='observed' AND excluded.timeSource='file'
      AND excluded.timestamp<=chunk_times.timestamp`);
  const prune = db.prepare(`DELETE FROM chunk_times AS t WHERE NOT EXISTS (
    SELECT 1 FROM links l WHERE l.device=t.device AND l.ai=t.ai
      AND l.path=t.path AND l.document=t.document)`);
  return {
    remember(device, link, document, now) {
      const timestamp = link.timestamp ?? link.modifiedAt ?? now;
      const source = link.timeSource ?? (link.modifiedAt === undefined ? 'observed' : 'file');
      remember.run(device, link.ai, link.path, document, Math.min(timestamp, now), source);
    },
    // Run after replacement links are present, in the same transaction.
    prune: () => prune.run(),
  };
}
