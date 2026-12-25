import { demand } from '../lib/errors.js';

const day = 86_400_000;
const invalid = 'INVALID_RANKING';
function fields(value, names) {
  demand(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => names.includes(key)), invalid);
}
function overlaps(a, b) {
  return (!a.ai || !b.ai || a.ai === b.ai) &&
    (!a.device || !b.device || a.device === b.device);
}

// Only server configuration grants an exemption or declares a replacement.
// Never interpret memory text, frontmatter or a caller's query as policy.
export function rankingPolicy(input = {}) {
  fields(input, ['halfLifeDays', 'maxPenalty', 'rules']);
  const {halfLifeDays = 90, maxPenalty = 0.2, rules = []} = input;
  demand(Number.isFinite(halfLifeDays) && halfLifeDays >= 1 && halfLifeDays <= 36500, invalid);
  demand(Number.isFinite(maxPenalty) && maxPenalty >= 0 && maxPenalty <= 1, invalid);
  demand(Array.isArray(rules) && rules.length <= 1000, invalid);
  const paths = new Map();
  let versioned = false;
  for (const rule of rules) {
    fields(rule, ['path', 'device', 'ai', 'core', 'topic', 'revision']);
    const {path, device, ai, core, topic, revision} = rule;
    demand(typeof path === 'string' && path.length > 0 && path.length <= 4096 && !/[\x00-\x1f]/.test(path), invalid);
    if (device !== undefined) demand(typeof device === 'string' && /^[a-zA-Z0-9._-]{1,128}$/.test(device), invalid);
    if (ai !== undefined) demand(typeof ai === 'string' && /^[a-z0-9-]{1,80}$/.test(ai), invalid);
    if (core !== undefined) demand(typeof core === 'boolean', invalid);
    if (topic !== undefined || revision !== undefined) {
      demand(typeof topic === 'string' && /^[a-zA-Z0-9._-]{1,128}$/.test(topic), invalid);
      demand(Number.isSafeInteger(revision) && revision > 0, invalid);
      versioned = true;
    } else demand(core === true, invalid);
    const samePath = paths.get(path) ?? [];
    demand(!samePath.some(other => overlaps(rule, other)), invalid);
    samePath.push(rule);
    paths.set(path, samePath);
  }
  const match = row => paths.get(row.path)?.find(rule => overlaps(rule, row));
  return {halfLifeDays, maxPenalty, versioned, match};
}

export function scorer(policy, store, criteria, check, now = Date.now()) {
  const latest = new Map();
  if (policy.versioned) {
    // A private or out-of-scope revision must have no effect on visible hits.
    for (const file of store.visibleFiles(criteria)) {
      check();
      const rule = policy.match(file);
      if (rule?.topic) latest.set(rule.topic, Math.max(latest.get(rule.topic) ?? 0, rule.revision));
    }
  }
  return (row, distance) => {
    const rule = policy.match(row);
    const core = rule?.core === true;
    const superseded = !!rule?.topic && rule.revision < latest.get(rule.topic);
    const timestamp = row.timestamp ?? now;
    const ageDays = Math.max(0, now - timestamp) / day;
    const agePenalty = core ? 0 : policy.maxPenalty * (1 - 2 ** (-ageDays / policy.halfLifeDays));
    return {timestamp, timeSource:row.timeSource ?? 'observed', core, superseded,
      agePenalty, adjustedDistance:distance + agePenalty};
  };
}
