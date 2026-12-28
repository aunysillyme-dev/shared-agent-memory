// Minimal ambient declarations for the built-in APIs used by this package.
// Domain values are checked through JavaScript inference and JSDoc.
declare const process: any;
declare const Buffer: any;
declare module 'node:fs' { const fs: any; export default fs; }
declare module 'node:path' { const path: any; export default path; }
declare module 'node:os' { const os: any; export default os; }
declare module 'node:crypto' { const crypto: any; export default crypto; }
declare module 'node:http' { const http: any; export default http; }
declare module 'node:https' { const https: any; export default https; }
declare module 'node:net' { const net: any; export default net; }
declare module 'node:url' {
  export function fileURLToPath(value: URL | string): string;
  export function pathToFileURL(value: string): URL;
}
declare module 'node:module' { export function createRequire(url: string): any; }
declare module 'node:sqlite' { export const DatabaseSync: any; }
declare module 'node:child_process' { export function spawnSync(...args: any[]): any; }
declare module 'node:readline/promises' { export function createInterface(...args: any[]): any; }

declare function setInterval(handler: (...args: any[]) => void, timeout?: number): any;
declare module 'node:util' { export function parseArgs(config: any): { values: Record<string, any>; positionals: string[] }; }
