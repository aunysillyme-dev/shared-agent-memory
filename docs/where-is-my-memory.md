# Where memory lives

Generated from profiles. Only documented kinds are included. Transcripts default off. Paths with `{project}` require a selected project. Config roots respect XDG_CONFIG_HOME.

## claude-code

Storage: local. Format: markdown. Adapter: text.

- instructions: on. Paths: {"darwin":["~/.claude/CLAUDE.md","{project}/CLAUDE.md","{project}/.claude/CLAUDE.md"],"linux":["~/.claude/CLAUDE.md","{project}/CLAUDE.md","{project}/.claude/CLAUDE.md"],"win32":["~/.claude/CLAUDE.md","{project}/CLAUDE.md","{project}/.claude/CLAUDE.md"]}.
- learned: on. Paths: {"darwin":["~/.claude/projects/*/memory/**/*.md"],"linux":["~/.claude/projects/*/memory/**/*.md"],"win32":["~/.claude/projects/*/memory/**/*.md"]}.

Folder environment override: CLAUDE_CONFIG_DIR.

[Official source](https://code.claude.com/docs/en/memory). Checked 2026-12-03, documentation snapshot, by shared-agent-memory.

## cursor

Storage: local. Format: markdown. Adapter: text.

- instructions: on. Paths: {"darwin":["{project}/.cursor/rules/**/*.mdc","{project}/AGENTS.md"],"linux":["{project}/.cursor/rules/**/*.mdc","{project}/AGENTS.md"],"win32":["{project}/.cursor/rules/**/*.mdc","{project}/AGENTS.md"]}.

Folder environment override: none documented in this profile.

[Official source](https://cursor.com/docs/context/rules). Checked 2026-12-28, documentation snapshot, by shared-agent-memory.

## gemini-cli

Storage: local. Format: markdown. Adapter: text.

- instructions: on. Paths: {"darwin":["~/.gemini/GEMINI.md","{project}/GEMINI.md"],"linux":["~/.gemini/GEMINI.md","{project}/GEMINI.md"],"win32":["~/.gemini/GEMINI.md","{project}/GEMINI.md"]}.

Folder environment override: GEMINI_CLI_HOME.

[Official source](https://geminicli.com/docs/reference/configuration/). Checked 2026-12-03, documentation snapshot, by shared-agent-memory.

## chatgpt

Storage: cloud-export. Format: json. Adapter: chatgpt-export.

- transcripts: off. Paths: {"darwin":["{inbox}/chatgpt/**/*.json"],"linux":["{inbox}/chatgpt/**/*.json"],"win32":["{inbox}/chatgpt/**/*.json"]}.

Folder environment override: none documented in this profile.

[Official source](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data). Checked 2026-12-03, documentation snapshot, by shared-agent-memory.

## codex-cli

Storage: local. Format: markdown. Adapter: text.

- instructions: on. Paths: {"darwin":["~/.codex/AGENTS.md","~/.codex/AGENTS.override.md","{project}/AGENTS.md","{project}/AGENTS.override.md"],"linux":["~/.codex/AGENTS.md","~/.codex/AGENTS.override.md","{project}/AGENTS.md","{project}/AGENTS.override.md"],"win32":["~/.codex/AGENTS.md","~/.codex/AGENTS.override.md","{project}/AGENTS.md","{project}/AGENTS.override.md"]}.

Folder environment override: CODEX_HOME.

[Official source](https://learn.chatgpt.com/docs/agent-configuration/agents-md). Checked 2026-12-03, documentation snapshot, by shared-agent-memory.

## opencode

Storage: local. Format: markdown. Adapter: text.

- instructions: on. Paths: {"darwin":["~/.config/opencode/AGENTS.md","{project}/AGENTS.md"],"linux":["~/.config/opencode/AGENTS.md","{project}/AGENTS.md"],"win32":["~/.config/opencode/AGENTS.md","{project}/AGENTS.md"]}.

Folder environment override: none documented in this profile.

[Official source](https://opencode.ai/docs/rules). Checked 2026-12-28, documentation snapshot, by shared-agent-memory.
