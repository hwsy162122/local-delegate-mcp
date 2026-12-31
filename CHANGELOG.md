# Changelog

All notable changes to `local-delegate-mcp` are documented in this file.

## [0.3.0] - 2026-12-31
### Added
- **Persistent Cross-Session Savings Ledger** (`~/.local-delegate-mcp/stats.json`) + `local-delegate-mcp stats` CLI card showing lifetime offloaded tokens, average local tok/s, and estimated cloud USD saved.
- **`local_review_diff` (7th MCP tool)**: Runs `git diff` locally and reviews staged/working-tree/branch changes with the local LLM without sending raw diffs to cloud tokens.
- **`local-delegate-mcp init --client <claude|codex|cursor|antigravity>`**: One-command MCP configuration snippet generator.
- **`LOCAL_LLM_ALLOWED_ROOTS` Write Sandbox Guard**: Optional directory allowlist enforced on `local_draft_file` and `local_batch_transform`.
- **End-to-End MCP Stdio Test** (`test/mcp_e2e.test.js`) verifying real JSON-RPC `initialize`, `tools/list`, and `tools/call`.
- GitHub Issue Templates (`bug_report.md`, `feature_request.md`) and `CHANGELOG.md`.

## [0.2.0] - 2026-12-31
### Added
- Built-in multi-backend presets via `LOCAL_LLM_PRESET` (`basalt`, `ollama`, `llamacpp`, `lmstudio`, `vllm`).
- `local_route_advice` MCP tool for zero-cloud-token file size inspection and `local` / `cloud` / `hybrid` recommendations.
- Automatic JS/JSON syntax verification on `local_draft_file`.
- `doctor` and `bench` CLI subcommands.

## [0.1.0] - 2026-12-31
### Added
- Initial MCP server release with `local_draft_file`, `local_summarize_files`, `local_batch_transform`, `local_ask`, and `local_status`.
- Direct localhost HTTP client bypassing system proxies, HTTP 503 lazy-load auto-retry, `<think>` / code-fence extraction, and GitHub Actions CI.
