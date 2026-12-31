#!/usr/bin/env node
/**
 * CLI entrypoint for local-delegate-mcp:
 *   local-delegate-mcp            Start stdio MCP server
 *   local-delegate-mcp doctor     Diagnose local LLM server, proxy env, and health
 *   local-delegate-mcp bench      Run a quick local throughput & token-savings benchmark
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "../src/config.js";
import { LocalLLMClient } from "../src/client.js";
import { createDelegateServer } from "../src/server.js";
import { readLedger, getLedgerPath } from "../src/ledger.js";
import { generateClientSnippet } from "../src/init.js";
import { startDashboardServer } from "../src/dashboard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
const cmd = process.argv[2];

if (process.argv.includes("--version") || process.argv.includes("-v")) {
  console.log(pkg.version);
  process.exit(0);
}

if (process.argv.includes("--help") || process.argv.includes("-h") || cmd === "help") {
  console.log(`local-delegate-mcp v${pkg.version}

MCP server that offloads token-heavy coding tasks from cloud agents to your local LLM.

Commands:
  (default)              Start the stdio MCP server
  doctor                 Check Node version, proxy env, preset config, and local LLM health
  bench                  Run a quick local speed & estimated cloud savings benchmark
  stats                  Show lifetime offloaded tokens & estimated cloud USD saved
  dashboard [--port N]   Launch real-time local savings Web Dashboard (default port 4199)
  init --client <name>   Print MCP config for claude | codex | cursor | antigravity

Environment variables:
  LOCAL_LLM_PRESET          basalt | ollama | llamacpp | lmstudio | vllm (default: basalt)
  LOCAL_LLM_BASE_URL        Override server URL (default from preset)
  LOCAL_LLM_MODEL           Override model name (default from preset)
  LOCAL_LLM_API_KEY         API key if required (default: local)
  LOCAL_LLM_EFFORT          Default reasoning_effort: none|low|medium|high|xhigh|default
  LOCAL_LLM_MAX_TOKENS      Default max output tokens (default: 16384)
  LOCAL_LLM_RETRY_503       Retry attempts on HTTP 503 lazy-load (default: 10)
  LOCAL_LLM_UNLOAD_ENDPOINT Optional POST endpoint to free VRAM
`);
  process.exit(0);
}

const config = loadConfig(process.env);
const client = new LocalLLMClient(config);

if (cmd === "doctor") {
  const proxyEnv = process.env.HTTP_PROXY || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.https_proxy;
  console.log(`local-delegate-mcp v${pkg.version} — Doctor\n`);
  console.log(`  Node.js       : ${process.version}`);
  console.log(`  Preset        : ${config.preset}`);
  console.log(`  Base URL      : ${config.baseUrl}`);
  console.log(`  Model         : ${config.model}`);
  console.log(`  System Proxy  : ${proxyEnv ? `${proxyEnv} (automatically bypassed for localhost!)` : "none"}`);
  const health = await client.health();
  if (health.reachable) {
    console.log(`  Server Health : OK (${health.endpoint} -> HTTP ${health.status})`);
    if (health.data && typeof health.data === "object") {
      if (health.data.max_context) console.log(`  Max Context   : ${health.data.max_context} tokens`);
      if (health.data.images !== undefined) console.log(`  Vision        : ${health.data.images ? "enabled" : "disabled"}`);
    }
    process.exit(0);
  } else {
    console.error(`  Server Health : UNREACHABLE (${health.error})`);
    process.exit(1);
  }
}

if (cmd === "bench") {
  console.log(`Benchmarking ${config.baseUrl} (model=${config.model}, effort=${config.defaultEffort})...`);
  const res = await client.chat({
    prompt: "Write a clean JavaScript function `debounce(fn, waitMs)` with JSDoc comments and 3 concise usage examples.",
    maxTokens: 1024,
  });
  const sec = res.elapsedMs / 1000;
  const tokPerSec = sec > 0 ? (res.usage.completionTokens / sec).toFixed(1) : "0";
  console.log(`\n  Elapsed         : ${sec.toFixed(2)}s`);
  console.log(`  Tokens          : ${res.usage.promptTokens} in / ${res.usage.completionTokens} out`);
  console.log(`  Throughput      : ~${tokPerSec} tok/s`);
  console.log(`  Est. Cloud Cost : $${client.getEstimatedSavingsUsd()} saved on this single call (0¢ local)`);
  process.exit(0);
}

if (cmd === "stats") {
  const lp = config.ledgerPath || getLedgerPath();
  const s = readLedger(lp);
  const totalTok = s.promptTokens + s.completionTokens;
  const avgTps = s.totalMs > 0 ? ((s.completionTokens / (s.totalMs / 1000))).toFixed(1) : "0.0";
  console.log(`┌─────────────────────────────────────────────────┐`);
  console.log(`│  local-delegate-mcp v${pkg.version.padEnd(6)} · Lifetime Savings │`);
  console.log(`├─────────────────────────────────────────────────┤`);
  console.log(`│  Requests Offloaded : ${String(s.requests).padEnd(25)} │`);
  console.log(`│  Total Tokens Local : ${totalTok.toLocaleString().padEnd(25)} │`);
  console.log(`│    ├─ Input Tokens  : ${s.promptTokens.toLocaleString().padEnd(25)} │`);
  console.log(`│    └─ Output Tokens : ${s.completionTokens.toLocaleString().padEnd(25)} │`);
  console.log(`│  Avg Output Speed   : ${(avgTps + " tok/s").padEnd(25)} │`);
  console.log(`│  Est. Cloud Saved   : ${("$" + s.estimatedCloudSavingsUsd.toFixed(4) + " USD").padEnd(25)} │`);
  console.log(`└─────────────────────────────────────────────────┘`);
  console.log(`Ledger: ${lp}`);
  process.exit(0);
}

if (cmd === "dashboard") {
  const pIdx = process.argv.indexOf("--port");
  const port = pIdx >= 0 && process.argv[pIdx + 1] ? Number(process.argv[pIdx + 1]) : 4199;
  const dash = await startDashboardServer(client, { port, version: pkg.version });
  console.log(`local-delegate-mcp v${pkg.version} Dashboard running at ${dash.url}`);
  console.log(`Press Ctrl+C to stop.`);
  await new Promise(() => {});
}

if (cmd === "init") {
  const idx = process.argv.indexOf("--client");
  const target = idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : "claude";
  const snip = generateClientSnippet(target, config);
  console.log(`# Add this to ${snip.targetHint} (${snip.format}):\n`);
  console.log(snip.content);
  process.exit(0);
}

const server = createDelegateServer(client, pkg.version);
const transport = new StdioServerTransport();
await server.connect(transport);
