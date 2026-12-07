# Repository instructions

Read docs/STACK.md first. JavaScript ESM is the source and the shipped output.

## Commands

- `npm ci`: install the locked dependencies.
- `npm run typecheck`: run `tsc --noEmit --checkJs`.
- `npm test`: run unit, budget and conformance checks.
- `npm run docs`: regenerate step and profile docs.
- `npm run docs:check`: reject stale generated docs.
- `npm pack --dry-run --json`: inspect the published file list.

## Gotchas

Use a Node version in package.json with node:sqlite and allowExtension enabled.
Only sqlite-vec is a runtime dependency. TypeScript is the only devDependency.
Ambient Node declarations live in types/node.d.ts to avoid another dependency.
Steps live in steps/steps.yaml. Keep each module small and test its contract.
Never write keys or memory text to logs. Keys come from the environment.
Fail closed on unreadable sources, unavailable scanners and invalid batches.
Never follow source symlinks or modify an AI's memory folder.
Tests use synthetic homes in check/homes/. Never point tests at a real home.
Do not install companion tools. Print their official commands.
Do not commit, push, tag or publish without explicit authorization.
Keep prose short. Avoid em dashes and internal terms.
README section headings are SVG images in docs/readme/ (Departure Mono outlines, dark and light pairs). A new or renamed section needs a new pair and an anchor with the old slug. The description in package.json, llms.txt, the README lead line and the GitHub About box is one identical string.
