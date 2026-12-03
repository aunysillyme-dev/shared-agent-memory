# Release procedure

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run docs:check` and `npm pack --dry-run --json`.
Review the packed file list, CHANGELOG.md and version in package.json.
Our own tools and concepts are named with the aun- prefix; internal names never ship, and the INTERNAL_TERMS test enforces it.

A maintainer creates the tag `vX.Y.Z`. The tag triggers `release.yml`.
Configure npm trusted publishing for this repository and workflow before releasing.
The workflow uses OIDC provenance and no stored token.
The first public release requires that npm package ownership and trusted publishing are configured by its owner.
