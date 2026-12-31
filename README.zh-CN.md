# local-delegate-mcp

[![CI](https://github.com/hwsy162122/local-delegate-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/hwsy162122/local-delegate-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/hwsy162122/local-delegate-mcp)](https://github.com/hwsy162122/local-delegate-mcp/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.md) | [简体中文](./README.zh-CN.md)

**为云端编程 Agent 节省 70–95% Token 费用！** 让云端旗舰模型（**Claude Code**、**OpenAI Codex CLI**、**Cursor**、**Antigravity**、**Windsurf**）只负责架构、规划和代码审核，通过 MCP 协议把高 Token 消耗的脏活累活无缝外包给你本地的大模型（**Basalt**、**llama.cpp**、**Ollama**、**vLLM**、**LM Studio**）。

## 核心工具（8 个专为省 Token 设计的 MCP 工具）

![local-delegate-mcp 实时省钱 Web 仪表盘](./docs/assets/dashboard-preview.png)

1. **`local_draft_file`**：让本地模型生成单测、样板代码、文档或模块并**直接写盘**，自动校验 `.js`/`.json` 语法；支持**本地自愈闭环**（传入 `verifyCmd` 如 `npm test` + `maxRetries`，报错直接喂回本地模型自己修通，连改 Bug 循环都零云端 Token！）。
2. **`local_summarize_files`**：直接从硬盘把超大日志/长源码喂给本地大上下文模型（如 128K–512K），只把精炼摘要返回云端（节省 90%+ 云端输入 Token）。
3. **`local_batch_transform`**：批量处理多个文件（批量补单测、加注释、翻译文档、迁移代码）并直接写盘。
4. **`local_locate_code`**：利用本地大上下文扫描仓库，只把最相关的**精确文件路径 + 行号范围 + 关键函数**返回云端，帮云端省掉 85–95% 读代码探索成本。
5. **`local_review_diff`**：本地直接读取 `git diff` 并由本地模型做代码审查（Bug/边界/回归检查），零云端输入 Token。
6. **`local_route_advice`**：零云端 Token 扫描本地目标文件体积，自动给出 `local` / `cloud` / `hybrid` 路由建议与预估节省美元金额。
7. **`local_ask`**：通用本地零成本问答，支持附带本地文件与**本地视觉看图**。
8. **`local_status`**：检测本地服务健康状态、统计本次与**跨会话累计分流 Token 和节省美元账单**，并支持按需触发**卸载释放显存（VRAM Unload）**。

## 内置预设、持久化省钱账本与实用 CLI

- 通过 `LOCAL_LLM_PRESET=basalt|ollama|llamacpp|lmstudio|vllm` 一键切换后端默认端口与模型；支持 `LOCAL_LLM_ALLOWED_ROOTS` 限制写盘白名单目录。
- 打开实时省钱 Web 仪表盘：`npx -y github:hwsy162122/local-delegate-mcp dashboard`（默认 `http://127.0.0.1:4199`）
- 一行体检：`npx -y github:hwsy162122/local-delegate-mcp doctor`
- 一行测速：`npx -y github:hwsy162122/local-delegate-mcp bench`
- 查看累计省钱卡片：`npx -y github:hwsy162122/local-delegate-mcp stats`
- 一键生成客户端配置：`npx -y github:hwsy162122/local-delegate-mcp init --client codex`

## 专为真实本地部署解决的痛点

- **自动绕过系统代理**：内置原生直连 HTTP 客户端，开了 Clash / v2ray / 公司代理也不会把 `127.0.0.1` 劫持报错。
- **懒加载 503 自动重试**：完美兼容 Basalt 空闲自动卸载显存（`idle-unload`）机制，收到 503 自动等待加载完成。
- **推理模型友好**：写盘前自动剥离 `<think>...</think>` 思考块和外层 Markdown 代码围栏，并自动检测 `max_tokens` 截断风险。

## 真实实战 Benchmark（《鹈鹕测试》17 个动画场景批量生成）

以下为真实项目实测数据——在制作 2:17 1080p 60fps 纯代码艺术史短片《鹈鹕测试》时，由云端旗舰模型负责架构、接触表视觉质检与最终审核，其余 **17 个时代场景**全部通过本工具分流给本机 **Basalt + Qwen4-35B-A3B（512K 上下文）** 生成：

![云端审核 + 本地千问批量生成的 20 时代艺术史接触表](./docs/assets/pelican-showcase.jpg)

| 指标 | 纯云端 Agent | 混合模式（`local-delegate-mcp`） |
| --- | --- | --- |
| 生成代码规模 | 17 个文件 · 10,672 行 · 301,123 字符 | 17 个文件 · 10,672 行 · 301,123 字符 |
| 分流 Token 量（估算） | 约 47.6K 输入 / 83.6K 输出（全走云端计费） | **约 131.2K Token 全在本地跑完（$0.00）** |
| 云端用于写草稿的输出 Token | 约 83,645 tokens | **接近 0**（本地直接写盘，仅回传一行确认） |
| 本机实测输出速度 | — | **~330.7 tok/s**（`local-delegate-mcp bench` 实测） |
| 语法通过率 | — | 15/17 一次过检，重试后 17/17 全部通过 `node --check` |
| 估算云端草稿费用（按 $3/$15 百万计） | 约 $1.40+（多轮上下文累积会更高） | **约 $0.10**（仅用于审核与定点微调，**省约 92%**） |

### CLI 体检与实测输出

![local-delegate-mcp doctor 与 bench 实测界面](./docs/assets/cli-demo.svg)

> 提示：你可以随时运行 `npx -y github:hwsy162122/local-delegate-mcp bench` 测出你本机的真实 `tok/s`，运行 `stats` 查看跨会话累计省钱卡片。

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

### 第 3 步：重启客户端，直接说人话就能使唤

保存配置并重启 Codex / Claude Code / Cursor / Antigravity 后，你**不需要记任何工具名**，平时直接这样跟云端 AI 说话，它会自动调用本地模型干活：

- **写单测 / 样板代码（省云端输出 Token）**：
  > “让本地模型帮我给 `src/auth.js` 写完整单元测试，然后你来跑一遍检查。”
- **看超大日志 / 长文件（省云端输入 Token）**：
  > “用本地模型先总结一下 `crash.log` 里的核心报错，再告诉我怎么修。”
- **批量处理多文件**：
  > “把 `docs/` 下面这 5 个文档用本地模型批量翻译成英文。”
- **大仓库本地精准找代码（省 85–95% 云端探索 Token）**：
  > “让本地模型先帮我定位一下这个仓库里 503 重试和鉴权逻辑都在哪几个文件的哪几行。”
- **本地代码审查**：
  > “让本地模型先帮我 review 一下现在的 `git diff` 有没有 Bug 或边界问题。”
- **查看省钱统计 / 释放显存**：
  > “看看本地模型累计省了多少钱，顺便帮我卸载显存。”

平时也可以随时在终端里体检、测速或查看累计省钱卡片：

```bash
npx -y github:hwsy162122/local-delegate-mcp doctor
npx -y github:hwsy162122/local-delegate-mcp bench
npx -y github:hwsy162122/local-delegate-mcp stats
```

## 运行测试

```bash
npm install
npm test
```

## 开源协议

[MIT](./LICENSE)
