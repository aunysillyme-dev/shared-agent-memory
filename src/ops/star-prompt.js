import fs from 'node:fs';
import path from 'node:path';

const REPO_URL = 'https://github.com/aunysillyme-dev/shared-agent-memory';

export function starPromptDisabled(env = process.env) {
  if (env.CI) return true;
  const flag = (env.SAM_NO_STAR_PROMPT || '').trim().toLowerCase();
  return Boolean(flag && flag !== '0' && flag !== 'false');
}

export function maybePrintStarTip(stateDir, {
  env = process.env,
  isTTY = Boolean(process.stderr?.isTTY),
  write = (msg) => process.stderr.write(msg),
} = {}) {
  if (!isTTY || starPromptDisabled(env)) return false;
  const statePath = path.join(stateDir, 'cli-state.json');
  let state = { prompted: false };
  try {
    state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch {}
  if (state?.prompted) return false;
  try {
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(statePath, JSON.stringify({ prompted: true }) + '\n', { mode: 0o600 });
  } catch {
    return false;
  }
  write(`Tip: If shared-agent-memory saved you time, a GitHub star helps others find it: ${REPO_URL}\n`);
  return true;
}
