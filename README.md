# local-delegate-mcp

[![CI](https://github.com/hwsy162122/local-delegate-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/hwsy162122/local-delegate-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/hwsy162122/local-delegate-mcp)](https://github.com/hwsy162122/local-delegate-mcp/releases)
[![Glama MCP Server](https://glama.ai/mcp/servers/hwsy162122/local-delegate-mcp/badges/score.svg)](https://glama.ai/mcp/servers/hwsy162122/local-delegate-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.md) | [简体中文](./README.zh-CN.md)

**Save 70–95% of your cloud coding-agent tokens** by letting frontier cloud agents (**Claude Code**, **OpenAI Codex CLI**, **Cursor**, **Antigravity**, **Windsurf**) delegate token-heavy grunt work to your **local LLM** (**Basalt**, **llama.cpp**, **Ollama**, **vLLM**, **LM Studio**) via the Model Context Protocol (MCP).

```
Cloud Frontier Agent (Architecture · Planning · Code Review)
        │  MCP (tiny prompt + file paths only)
        ▼
 local-delegate-mcp
        │  Direct localhost HTTP (proxy-bypassed, 503 lazy-load retry)
        ▼
 Local LLM (512K ctx · 0¢/token · writes directly to disk)
```

## Why?

Frontier cloud models are unbeatable at architecture, debugging, and review — but burning cloud tokens to:
- read a 100 KB crash log,
- generate 15 repetitive unit test files,
- translate docs or add JSDoc across 20 modules, or
- write boilerplate scenes/components

is slow and expensive. **`local-delegate-mcp`** keeps large file inputs and large generated file bodies **entirely on your local machine**, returning only concise 1-line confirmations or compact summaries back to the cloud agent.

## Key Features

![local-delegate-mcp Real-Time Savings Dashboard](./docs/assets/dashboard-preview.png)

- **8 Purpose-Built Token-Saving MCP Tools**:
  - `local_draft_file` — Draft code, tests, or docs locally and write **straight to disk** with automatic `.js`/`.json` syntax verification AND optional **self-healing local retry loop** (`verifyCmd` + `maxRetries`: runs tests locally and feeds failures straight back to your local LLM until green — zero cloud tokens spent on fix loops!).
  - `local_summarize_files` — Feed huge logs/files directly from disk into your local LLM's context window and return a compact triage summary.
  - `local_batch_transform` — Batch-process multiple files (tests, translations, refactoring) straight to disk.
  - `local_locate_code` — Scan a local repository with your large-context local LLM and return only the exact `path:Lstart-Lend` locations & key symbols (saves 85–95% of cloud repo exploration tokens!).
  - `local_review_diff` — Run `git diff` locally and review changes for bugs/edge cases with zero cloud input tokens.
  - `local_route_advice` — Inspect file sizes on disk (zero cloud tokens) and recommend `local` vs `cloud` vs `hybrid` routing with estimated USD savings.
  - `local_ask` — General local query with optional file attachments and **local vision image support**.
  - `local_status` — Check local server health, inspect **session & lifetime offloaded tokens + estimated cloud USD saved**, and trigger optional **VRAM unload**.
- **Built-in Presets, Real-Time Web Dashboard & CLI (`dashboard` / `doctor` / `bench` / `stats` / `init`)**:
  - Set `LOCAL_LLM_PRESET=basalt|ollama|llamacpp|lmstudio|vllm` for instant zero-boilerplate setup.
  - Run `npx -y github:hwsy162122/local-delegate-mcp dashboard` to open the live dark-mode savings dashboard (`http://127.0.0.1:4199`), `doctor` to verify health, `bench` to measure live `tok/s`, `stats` for your ASCII card, or `init --client codex` to print ready-to-paste config.
  - Optional `LOCAL_LLM_ALLOWED_ROOTS` directory allowlist to sandbox file writes.
- **Built for Real Local Setups**:
  - **Proxy-proof localhost client**: Uses Node's direct `http`/`https` client so system `HTTP_PROXY` / `HTTPS_PROXY` (Clash, v2ray, corporate VPNs) never break `127.0.0.1`.
  - **Lazy-load HTTP 503 auto-retry**: Seamlessly waits while on-demand servers (like Basalt with `idle-unload`) load weights into VRAM.
  - **Reasoning-model friendly**: Automatically strips `<think>...</think>` blocks and outer Markdown code fences before writing files, and warns if output hits `max_tokens`.

## Real-World Benchmark

Measured on a real multi-file coding project (**17 procedural Canvas 2D art-history animation scenes** for a 2:17 1080p 60fps short film, drafted by a local **Qwen4-35B-A3B** on **Basalt** at **~330.7 tok/s** while the cloud frontier agent handled architecture, visual QA, and final review):

![Hybrid Cloud + Local Qwen4 Showcase — 20 Art-History Scenes](./docs/assets/pelican-showcase.jpg)

| Metric | Cloud-Only Agent | Hybrid (`local-delegate-mcp`) |
| --- | --- | --- |
| Generated Code Volume | 17 files · 10,672 lines · 301,123 chars | 17 files · 10,672 lines · 301,123 chars |
| Offloaded Tokens (est.) | ~47.6K in / ~83.6K out (all billed to cloud) | **~131.2K tokens handled locally ($0.00)** |
| Cloud Output Tokens for Drafting | ~83,645 tokens | **~0 tokens** (written straight to disk) |
| Measured Local Throughput | — | **~330.7 tok/s** (`local-delegate-mcp bench`) |
| First-Pass Syntax Pass Rate | — | 15/17 first try, 17/17 after retry + `node --check` |
| Est. Cloud Drafting Cost ($3/$15 per 1M) | ~$1.40+ (higher with multi-turn context) | **~$0.10** (review & surgical fixes only, **~92% saved**) |

### CLI Doctor & Live Benchmark

![local-delegate-mcp doctor and bench output](./docs/assets/cli-demo.svg)

> Tip: Run `npx -y github:hwsy162122/local-delegate-mcp bench` on your own machine to measure your local throughput, and `stats` to view your lifetime savings card.

## Quick Start

### 1. Start any OpenAI-compatible local LLM server

| Backend | Typical `LOCAL_LLM_BASE_URL` | Example `LOCAL_LLM_MODEL` |
| --- | --- | --- |
| **Basalt** | `http://127.0.0.1:28888` | `qwen4` |
| **llama.cpp (`llama-server`)** | `http://127.0.0.1:8080` | `local-model` |
| **Ollama** | `http://127.0.0.1:11434` | `qwen2.5-coder:32b` |
| **LM Studio** | `http://127.0.0.1:1234` | `local-model` |
| **vLLM** | `http://127.0.0.1:8000` | `Qwen/Qwen2.5-Coder-32B` |

### 2. Add to your MCP client

#### Claude Code / Cursor / Antigravity (`mcpServers` JSON)

```json
{
  "mcpServers": {
    "local-delegate": {
      "command": "npx",
      "args": ["-y", "github:hwsy162122/local-delegate-mcp"],
      "env": {
        "LOCAL_LLM_BASE_URL": "http://127.0.0.1:28888",
        "LOCAL_LLM_MODEL": "qwen4",
        "LOCAL_LLM_EFFORT": "low",
        "LOCAL_LLM_MAX_TOKENS": "16384"
      }
    }
  }
}
```

#### OpenAI Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.local_delegate]
command = "npx"
args = ["-y", "github:hwsy162122/local-delegate-mcp"]

[mcp_servers.local_delegate.env]
LOCAL_LLM_BASE_URL = "http://127.0.0.1:28888"
LOCAL_LLM_MODEL = "qwen4"
LOCAL_LLM_EFFORT = "low"
```

### 3. Restart your client & talk naturally

After saving the config and restarting Claude Code / Codex / Cursor / Antigravity, you **don't need to memorize any tool names** — just prompt your cloud agent in plain language:

- **Draft unit tests or boilerplate (saves cloud output tokens):**
  > *"Use the local LLM to write unit tests for `src/auth.js`, then run them and review the result."*
- **Triage huge logs or big source files (saves cloud input tokens):**
  > *"Have the local LLM summarize the root cause in `crash.log`, then tell me how to fix it."*
- **Batch-process multiple files:**
  > *"Use the local LLM to translate these 5 files in `docs/` into English."*
- **Locate code in a large repo without burning cloud exploration tokens:**
  > *"Use the local LLM to locate where authentication and 503 retries are handled in this repo."*
- **Pre-commit local diff review:**
  > *"Ask the local LLM to review my current `git diff` for bugs and edge cases."*
- **Check health, savings, or free GPU VRAM:**
  > *"Check local LLM savings and unload the model from VRAM."*

At any time in your terminal, verify your setup or view your lifetime savings card:

```bash
npx -y github:hwsy162122/local-delegate-mcp doctor
npx -y github:hwsy162122/local-delegate-mcp bench
npx -y github:hwsy162122/local-delegate-mcp stats
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `LOCAL_LLM_BASE_URL` | `http://127.0.0.1:28888` | Base URL of your OpenAI-compatible local server |
| `LOCAL_LLM_MODEL` | `qwen4` | Model identifier sent in `/v1/chat/completions` |
| `LOCAL_LLM_API_KEY` | `local` | Bearer token (if required by your local server) |
| `LOCAL_LLM_EFFORT` | `low` | Default `reasoning_effort` (`none`, `low`, `medium`, `high`, `xhigh`, `default`) |
| `LOCAL_LLM_MAX_TOKENS` | `16384` | Default max output tokens |
| `LOCAL_LLM_RETRY_503` | `10` | Auto-retry attempts when local server returns HTTP 503 while loading |
| `LOCAL_LLM_RETRY_DELAY_MS` | `3000` | Delay between 503 retries (ms) |
| `LOCAL_LLM_UNLOAD_ENDPOINT` | `/unload` | Optional `POST` endpoint to free GPU VRAM |

## Testing

```bash
npm install
npm test
```

## Try it on Glama

You can view [local-delegate-mcp on Glama](https://glama.ai/mcp/servers/hwsy162122/local-delegate-mcp) to:
- browse all 8 MCP tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)

## License

[MIT](./LICENSE)
