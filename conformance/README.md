# CLI and HTTP conformance

Run `node --test conformance/*.test.mjs` from the repository root.

The suite treats the implementation as a command-line program and HTTP service. It imports no application modules. Another implementation can run the same cases with an equivalent CLI launcher.

- Collect a synthetic memory and find it through search.
- Assemble a planted token at runtime, refuse its batch and prove search cannot find it.
- Send no batches on an unchanged run.
- Remove a missing file's links.
- Refuse an empty inventory and mass deletion without changing stored data.
- Recover a remembered device after store loss.
- Apply privacy before top-k and enforce separate read and write keys.

Each case uses a temporary home under the repository, a hash embedder and the builtin scanner. No vendor service or login is required.
