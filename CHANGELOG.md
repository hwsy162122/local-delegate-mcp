# Changelog

All notable changes to `local-delegate-mcp` are documented in this file.

## [0.5.0] - 2026-12-31
### Added
- **8th MCP Tool — `local_locate_code` (512K Local Code Locator)**: Scans a local repository (skipping `node_modules`/`.git`/binaries), ranks candidate files by keyword relevance, packs them with 1-indexed line numbers into the local LLM, and returns only exact `path:Lstart-Lend` locations & key symbols to the cloud agent — saving 85–95% of cloud exploration input tokens.
- **Glassmorphism Dashboard Redesign**: Frosted-glass Bento layout, hybrid Bar + Trendline daily savings chart, SVG donut token split, Cloud vs Local cost bars, color-coded tool pills, and one-click `Unload VRAM` (`POST /api/unload`).
- Added `test/locator.test.js` and updated `test/mcp_e2e.test.js` to verify all 8 MCP tools (11/11 tests passing).

## [0.4.0] - 2026-12-31
### Added
- **Self-Healing Local Draft Loop**: `local_draft_file` now supports `verifyCmd` (e.g. `npm test`) and `maxRetries`. If syntax validation or `verifyCmd` fails, errors are fed straight back to the local LLM to self-fix before returning to the cloud agent — zero cloud tokens spent on fix loops.
- **Real-Time Savings Web Dashboard (`local-delegate-mcp dashboard`)**: Zero-dependency dark-mode local dashboard (`http://127.0.0.1:4199`) with live KPI cards, daily USD savings bar chart, input/output token split, recent offloaded tasks table, live server health badge, and one-click Markdown summary copy.
- **Enhanced Persistent Ledger**: Added daily buckets, `selfHeals` counter, and recent-task ring buffer in `~/.local-delegate-mcp/stats.json`.
- **Self-Heal & Dashboard Automated Tests** (`test/self_heal.test.js`, 9/9 total tests passing).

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
