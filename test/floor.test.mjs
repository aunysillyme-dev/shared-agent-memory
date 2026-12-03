import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
test('repo floor and pinned workflows', () => {
  const pkg = JSON.parse(readFileSync('package.json'));
  assert.equal(pkg.name, 'shared-agent-memory');
  assert.equal(pkg.version, '0.1.0');
  assert.equal(pkg.type, 'module');
  assert.ok(pkg.description.startsWith('Shared memory for AI coding agents'));
  assert.ok(pkg.description.length <= 160);
  for (const p of ['README.md','LICENSE','CHANGELOG.md','CONTRIBUTING.md','CODE_OF_CONDUCT.md','SECURITY.md','MAINTAINERS.md','RELEASING.md','AGENTS.md','CLAUDE.md','llms.txt','.github/ISSUE_TEMPLATE/bug.yml','.github/ISSUE_TEMPLATE/feature.yml','.github/ISSUE_TEMPLATE/new-ai-profile.yml','.github/CODEOWNERS']) assert.ok(existsSync(p),p);
  for (const file of ['ci','release']) for (const match of readFileSync(`.github/workflows/${file}.yml`,'utf8').matchAll(/uses: (.+)/g)) assert.match(match[1], /@[a-f0-9]{40} # v/);
  assert.ok(readFileSync('AGENTS.md','utf8').split('\n').length < 200);
  assert.match(readFileSync('.github/ISSUE_TEMPLATE/feature.yml','utf8'), /id: success/);
});
