export function builtinScanner(){return {name:'builtin (weaker)',available:()=>true,scan:async inputs=>{
 const patterns=[/sk-(?:proj-)?[a-zA-Z0-9_-]{20,}/,/gh[pousr]_[A-Za-z0-9]{20,}/,/github_pat_[A-Za-z0-9_]{20,}/,/AKIA[A-Z0-9]{16}/,/AIza[A-Za-z0-9_-]{30,}/,/xox[baprs]-[A-Za-z0-9-]{20,}/,/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,/(?:password|api[_-]?key|secret|access[_-]?token)\s*[=:]\s*["']?[^\s"']{12,}/i,/(?:^|[\/\\])(?:\.env(?:\.[^/\\]+)?|credentials(?:\.json)?|id_rsa|id_ed25519)(?:$|[\/\\])/i];
 return inputs.some(text=>patterns.some(re=>re.test(text)))?'secret':'clean';
}};}
