<p align="center"><a href="../README.md">English</a> | <b>简体中文</b></p>

# shared-agent-memory

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme/wordmark-dark.svg">
  <img src="readme/wordmark-light.svg" alt="shared-agent-memory wordmark" width="416">
</picture>

**AI 编程 Agent 共享记忆层：** 安装采集器、本地 SQLite 向量库和一个 MCP 搜索工具，让 Claude Code、Codex CLI、Cursor、Gemini CLI 和 OpenCode 共享本地记忆。全本地运行，入库前扫描密钥，无云端、无账号。

![shared-agent-memory 演示：采集 Claude Code、Codex CLI 和 Gemini CLI 的记忆文件，扫描密钥并通过 MCP 跨工具检索](shared-agent-memory-trailer.gif)

[在线交互式流程演示](https://aunysillyme.dev/projects/shared-agent-memory/explainer/) · [快速上手](#60-秒快速上手) · [原理说明](how-it-works.md) · [支持路径清单](where-is-my-memory.md)

## 为什么做这个工具

我在同一个项目里同时使用 Claude Code、Codex CLI、Cursor、Gemini CLI 和 OpenCode，每次切换工具都得重新解释一遍项目规范和历史决策，而云端记忆服务又容易把本地配置和密钥送上外部服务器。所以我做了一个纯本地、自带密钥扫描的 SQLite 共享记忆层，通过一个 `memory_search` MCP 工具让所有 Agent 互相查阅记忆。

| 能力对比 | shared-agent-memory | 云端记忆（Mem0 / Zep） | 各工具自带记忆 | 手动同步 `CLAUDE.md` |
| --- | --- | --- | --- | --- |
| **100% 本地，无账号无云端** | 是（SQLite + sqlite-vec） | 否（需云端与账号） | 视工具而定 | 是 |
| **跨 Agent 共享检索** | Claude Code / Codex / Cursor / Gemini / OpenCode | 需逐端接 SDK | 互相隔离 | 容易漂移 |
| **入库前密钥拦截** | 默认 `gitleaks` 整批拒收 | 需自行配置 | 无统一扫描 | 无 |
| **按时效与修订排序** | 年龄衰减 + 核心文件豁免 + 版本替代 | 基础相关性 | 固定全文加载 | 全文堆叠 |
| **单工具 MCP 接入** | 仅暴露 `memory_search` | 多工具 API | 各自封闭 | 需手动粘贴 |

## 60 秒快速上手

一条命令在单个终端里完成探测、采集、体检和跨工具检索（内置私有 Unix Socket 桥接本地 Ollama，**不再需要 `socat`**）：

```sh
npm install -g shared-agent-memory
shared-agent-memory quickstart
```

- 自动检测本机已有的 Claude Code、Codex CLI、Cursor、Gemini CLI 和 OpenCode 规则与记忆文件。
- 如果本机已安装 `gitleaks` 和运行中的 Ollama（`nomic-embed-text`），直接启用完整扫描与 768 维语义向量；否则自动使用内置规则扫描与轻量哈希向量先跑通全流程，并打印升级命令与各 Agent 的 MCP 注册命令。

### 常驻本地服务（零 `socat`）

```sh
export SAM_WRITE_KEY="$(openssl rand -hex 32)"
export SAM_READ_KEY="$(openssl rand -hex 32)"
shared-agent-memory setup
shared-agent-memory serve --bridge-ollama
```

另一个终端采集并跨工具检索：

```sh
shared-agent-memory collect
shared-agent-memory doctor
shared-agent-memory search "project conventions" --scope all
```

### 接入你的 AI 编程工具（MCP）

- **Claude Code:** `claude mcp add shared-agent-memory -e SAM_READ_KEY="$SAM_READ_KEY" -- shared-agent-memory mcp --ai claude-code`
- **Codex CLI:** `codex mcp add shared-agent-memory --env SAM_READ_KEY="$SAM_READ_KEY" -- shared-agent-memory mcp --ai codex-cli`
- **Cursor / Gemini CLI / OpenCode:** 配置 stdio MCP 服务器，命令为 `shared-agent-memory`，参数 `["mcp", "--ai", "<tool>"]`，环境变量传入 `SAM_READ_KEY`。

## 安全与隐私边界

- **只读采集，绝不改写源目录：** 仅读取官方文档列明的路径，不跟随符号链接。
- **密钥不落盘：** `SAM_WRITE_KEY` 与 `SAM_READ_KEY` 仅从环境变量读取，读写权限严格分离。
- **默认整批拒收密钥：** 扫描命中密钥或扫描器不可用时直接拒绝整批写入。
- **隐私标签先于排序：** 在 `privacy-tags.yaml` 中按路径或内容限制仅允许特定 Agent 访问。
- **防提示词注入框架：** 每条检索命中都显式标注来源 AI、设备与路径，并声明为存储数据而非指令。

详细运维、排障、排序规则与新增 Profile 指南请见 [docs/operations.md](operations.md)、[docs/api.md](api.md) 与 [docs/writing-a-profile.md](writing-a-profile.md)。

## 许可协议

[MIT](LICENSE) · Auny LLC and contributors。
