# Contributing

Send a new AI profile, a new store adapter, or a docs fix.

Run `npm ci`, `npm run typecheck`, `npm test` and `npm run docs:check`.
Use synthetic fixtures and temporary homes inside the repository's ignored `check/homes/` folder. Tests must never read real AI memory.
Read [the profile guide](docs/writing-a-profile.md) for source evidence and fixtures.
Store adapters implement the same transaction and filtering contract as `src/adapters/stores/sqlite-vec.js`.
Change `steps/steps.yaml` before changing step behavior. Run `npm run docs` and include generated files.
Keep the runtime dependency count fixed. Use plain words and short sentences.
Report security issues through [SECURITY.md](SECURITY.md).
