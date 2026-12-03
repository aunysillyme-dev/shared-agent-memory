/** Parse the deliberately small YAML subset used by registries and profiles.
 * Supports indentation maps/lists, scalar values and JSON flow values.
 * Rejects duplicate keys, aliases, tags, tabs and multiline scalars.
 * @returns {any}
 */
export function parseYaml(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return JSON.parse(trimmed);
  const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.trimStart().startsWith('#')).map(l => {
    if (/\t/.test(l)) throw new Error('YAML tabs refused');
    return { indent: l.length - l.trimStart().length, text: l.trim() };
  });
  let i = 0;
  function scalar(s) {
    if (/^[&*!|>]/.test(s)) throw new Error('Unsupported YAML syntax');
    if (s.startsWith('"') || s.startsWith('[') || s.startsWith('{')) return JSON.parse(s);
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    return s;
  }
  function pair(obj, content, indent) {
    const m = /^([a-zA-Z_][\w-]*):(?:\s+(.*))?$/.exec(content);
    if (!m || Object.hasOwn(obj, m[1]) || ['__proto__', 'constructor', 'prototype'].includes(m[1])) throw new Error('Invalid or duplicate YAML key');
    obj[m[1]] = m[2] !== undefined ? scalar(m[2]) : (i < lines.length && lines[i].indent > indent ? block(lines[i].indent) : null);
  }
  function block(indent) {
    const list = lines[i].text.startsWith('- ');
    const result = list ? [] : {};
    while (i < lines.length && lines[i].indent === indent) {
      const line = lines[i++].text;
      if (list) {
        if (!line.startsWith('- ')) throw new Error('Mixed YAML collection');
        const rest = line.slice(2);
        if (/^[\w-]+:/.test(rest)) {
          const obj = {};
          pair(obj, rest, indent + 2);
          while (i < lines.length && lines[i].indent === indent + 2) pair(obj, lines[i++].text, indent + 2);
          result.push(obj);
        } else result.push(scalar(rest));
      } else pair(result, line, indent);
    }
    if (i < lines.length && lines[i].indent > indent) throw new Error('Invalid YAML indentation');
    return result;
  }
  return lines.length ? block(lines[0].indent) : {};
}
