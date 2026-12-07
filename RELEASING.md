# Release procedure

Releases run on GitHub. A merged version bump is the only manual step.

1. Add the changes under `## [Unreleased]` in CHANGELOG.md as you work.
2. To release, rename that heading to `## [X.Y.Z] - YYYY-MM-DD`, add a fresh empty `## [Unreleased]` above it, and set `"version": "X.Y.Z"` in package.json.
3. Run `npm ci`, `npm run typecheck`, `npm test`, `npm run docs:check` and `npm pack --dry-run --json`, then push to `main`.

What happens next:

- `tag-release.yml` sees the new version, checks that CHANGELOG.md has its section, creates the tag `vX.Y.Z` and starts `release.yml`.
- `release.yml` runs in the `release` environment. It checks that the tag equals package.json, runs the full suite, packs the tarball once, installs and runs that tarball, publishes the same tarball to npm with provenance, and creates the GitHub release from the changelog section.
- If dispatch fails after tag creation, rerun the tag job. It can dispatch the existing tag for the same commit.
- A version already on npm is skipped, so rerunning the release job is safe.
- Pushing a `vX.Y.Z` tag by hand starts the same `release.yml`.

npm trusted publishing (OIDC) authorizes the publish. No token is stored anywhere. The trusted publisher record names this repository, the workflow file `release.yml` and the environment `release`.

Our own tools and concepts are named with the aun- prefix; internal names never ship, and the INTERNAL_TERMS test enforces it.
