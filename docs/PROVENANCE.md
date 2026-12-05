# Provenance

shared-agent-memory was written fresh for this repository. No code was copied from another project.

- **Design source:** the maintainer's own private memory pipeline, which syncs several AI tools' memory files into one searchable store. The public steps, profiles, fixtures and tests here are new.
- **Runtime dependency:** [sqlite-vec](https://github.com/asg017/sqlite-vec) by Alex Garcia, MIT or Apache-2.0.
- **Companions the user installs themselves:** [gitleaks](https://github.com/gitleaks/gitleaks) (MIT), [Ollama](https://github.com/ollama/ollama) (MIT) with [nomic-embed-text](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5) (Apache-2.0).
- **Protocol:** the [Model Context Protocol specification](https://github.com/modelcontextprotocol/modelcontextprotocol) (MIT). The JSON-RPC framing is implemented in this repository.
- **Profile paths:** each profile in `profiles/` cites the tool's official documentation page in `source_doc`.
- **README design:** headings and wordmark outlined from [Departure Mono](https://departuremono.com/) by Helena Zhang, SIL Open Font License 1.1.

Full credits: [CREDITS.md](../CREDITS.md).
