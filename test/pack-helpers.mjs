import {spawnSync} from 'node:child_process';
export function packed(){const r=spawnSync('npm',['pack','--dry-run','--json'],{encoding:'utf8',timeout:30000});if(r.status!==0)throw new Error(r.stderr);const data=JSON.parse(r.stdout);return (Array.isArray(data)?data:Object.values(data))[0];}
