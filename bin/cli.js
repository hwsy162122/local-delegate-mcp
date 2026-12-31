#!/usr/bin/env node
/**
 * CLI entrypoint for local-delegate-mcp (stdio MCP transport).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "../src/config.js";
import { LocalLLMClient } from "../src/client.js";
import { createDelegateServer } from "../src/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));

if (process.argv.includes("--version") || process.argv.includes("-v")) {
  console.log(pkg.version);
  process.exit(0);
}

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`local-delegate-mcp v${pkg.version}

MCP server that offloads token-heavy coding tasks from cloud agents to your local LLM.

Environment variables:
  LOCAL_LLM_BASE_URL       Local OpenAI-compatible server URL (default: http://127.0.0.1:28888)
  LOCAL_LLM_MODEL          Model name (default: qwen4)
  LOCAL_LLM_API_KEY        API key if required (default: local)
  LOCAL_LLM_EFFORT         Default reasoning_effort: none|low|medium|high|xhigh|default (default: low)
  LOCAL_LLM_MAX_TOKENS     Default max output tokens (default: 16384)
  LOCAL_LLM_RETRY_503      Retry attempts on HTTP 503 lazy-load (default: 10)
  LOCAL_LLM_UNLOAD_ENDPOINT Optional POST endpoint to free VRAM (default: /unload)
`);
  process.exit(0);
}

const config = loadConfig(process.env);
const client = new LocalLLMClient(config);
const server = createDelegateServer(client, pkg.version);
const transport = new StdioServerTransport();

await server.connect(transport);
