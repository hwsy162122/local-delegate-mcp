# local-delegate-mcp

[![CI](https://github.com/hwsy162122/local-delegate-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/hwsy162122/local-delegate-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/hwsy162122/local-delegate-mcp)](https://github.com/hwsy162122/local-delegate-mcp/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.md) | [简体中文](./README.zh-CN.md)

**为云端编程 Agent 节省 70–95% Token 费用！** 让云端旗舰模型（**Claude Code**、**OpenAI Codex CLI**、**Cursor**、**Antigravity**、**Windsurf**）只负责架构、规划和代码审核，通过 MCP 协议把高 Token 消耗的脏活累活无缝外包给你本地的大模型（**Basalt**、**llama.cpp**、**Ollama**、**vLLM**、**LM Studio**）。

## 核心工具（7 个专为省 Token 设计的 MCP 工具）

1. **`local_draft_file`**：让本地模型生成单测、样板代码、文档或模块并**直接写盘**，自动校验 `.js`/`.json` 语法，只给云端 Agent 返回一行确认信息（云端零输出 Token 消耗）。
2. **`local_summarize_files`**：直接从硬盘把超大日志/长源码喂给本地大上下文模型（如 128K–512K），只把精炼摘要返回云端（节省 90%+ 云端输入 Token）。
3. **`local_batch_transform`**：批量处理多个文件（批量补单测、加注释、翻译文档、迁移代码）并直接写盘。
4. **`local_review_diff`**：本地直接读取 `git diff` 并由本地模型做代码审查（Bug/边界/回归检查），零云端输入 Token。
5. **`local_route_advice`**：零云端 Token 扫描本地目标文件体积，自动给出 `local` / `cloud` / `hybrid` 路由建议与预估节省美元金额。
6. **`local_ask`**：通用本地零成本问答，支持附带本地文件与**本地视觉看图**。
7. **`local_status`**：检测本地服务健康状态、统计本次与**跨会话累计分流 Token 和节省美元账单**，并支持按需触发**卸载释放显存（VRAM Unload）**。

## 内置预设、持久化省钱账本与实用 CLI

- 通过 `LOCAL_LLM_PRESET=basalt|ollama|llamacpp|lmstudio|vllm` 一键切换后端默认端口与模型；支持 `LOCAL_LLM_ALLOWED_ROOTS` 限制写盘白名单目录。
- 一行体检：`npx -y github:hwsy162122/local-delegate-mcp doctor`
- 一行测速：`npx -y github:hwsy162122/local-delegate-mcp bench`
- 查看累计省钱卡片：`npx -y github:hwsy162122/local-delegate-mcp stats`
- 一键生成客户端配置：`npx -y github:hwsy162122/local-delegate-mcp init --client codex`

## 专为真实本地部署解决的痛点

- **自动绕过系统代理**：内置原生直连 HTTP 客户端，开了 Clash / v2ray / 公司代理也不会把 `127.0.0.1` 劫持报错。
- **懒加载 503 自动重试**：完美兼容 Basalt 空闲自动卸载显存（`idle-unload`）机制，收到 503 自动等待加载完成。
- **推理模型友好**：写盘前自动剥离 `<think>...</think>` 思考块和外层 Markdown 代码围栏，并自动检测 `max_tokens` 截断风险。

## 快速配置

### Claude Code / Cursor / Antigravity (`mcpServers`)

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

### OpenAI Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.local_delegate]
command = "npx"
args = ["-y", "github:hwsy162122/local-delegate-mcp"]

[mcp_servers.local_delegate.env]
LOCAL_LLM_BASE_URL = "http://127.0.0.1:28888"
LOCAL_LLM_MODEL = "qwen4"
LOCAL_LLM_EFFORT = "low"
```

## 运行测试

```bash
npm install
npm test
```

## 开源协议

[MIT](./LICENSE)
