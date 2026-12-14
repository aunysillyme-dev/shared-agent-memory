import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const ref = `refs/tags/v${version}`;
const sha = 'a'.repeat(40);
const yaml = readFileSync('.github/workflows/tag-release.yml', 'utf8');
const script = yaml.split('run: |\n')[1].split('\n').map(line => line.replace(/^ {10}/, '')).join('\n');

function runTag(refs, lookupStatus = 0) {
  const github = `
gh() {
  case "$1 $2" in
    'api repos/test/repo/git/matching-refs/tags/v${version}')
      printf '%s\\n' "$TEST_REFS"
      return "$TEST_LOOKUP_STATUS"
      ;;
    'api repos/test/repo/git/refs')
      [ "$4" = 'ref=${ref}' ] && [ "$6" = 'sha=${sha}' ] || return 90
      printf 'tag created\\n' >&2
      ;;
    'workflow run')
      [ "$3 $4 $5 $6 $7" = 'release.yml --repo test/repo --ref v${version}' ] || return 91
      printf 'release dispatched\\n' >&2
      ;;
    *) return 92 ;;
  esac
}
`;
  return spawnSync('bash', ['-e', '-c', github + script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, GITHUB_REPOSITORY: 'test/repo', GITHUB_SHA: sha,
      TEST_REFS: JSON.stringify(refs), TEST_LOOKUP_STATUS: String(lookupStatus) },
  });
}

test('release tags are created when only a prefix or no tag matches', () => {
  for (const refs of [[], [{ ref: ref + '0', object: { sha: 'b'.repeat(40) } }]]) {
    const result = runTag(refs);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, 'tag created\nrelease dispatched\n');
  }
});

test('a release retry dispatches the existing tag for the same commit', () => {
  const result = runTag([{ ref, object: { sha } }]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, 'release dispatched\n');
});

test('a tag conflict or a failed lookup prevents release dispatch', () => {
  const conflict = runTag([{ ref, object: { sha: 'b'.repeat(40) } }]);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stdout, /already exists for another commit/);
  assert.equal(conflict.stderr, '');
  const failed = runTag({ message: 'Unavailable' }, 9);
  assert.equal(failed.status, 9);
  assert.equal(failed.stderr, '');
});
