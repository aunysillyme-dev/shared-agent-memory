export function fileId(file) { return `${file.ai}\0${file.path}`; }
export function diff(files,saved={}) { return files.filter(f=>saved[fileId(f)]!==f.fingerprint); }
