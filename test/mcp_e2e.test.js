import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "..", "bin", "cli.js");

function sendJsonRpc(child, msg) {
  child.stdin.write(JSON.stringify(msg) + "\n");
}

test("MCP stdio server completes initialize, lists all 8 tools, and calls local_route_advice", async () => {
  const child = spawn(process.execPath, [CLI_PATH], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, LOCAL_LLM_PRESET: "basalt" },
  });

  const responses = new Map();
  let buf = "";

  child.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() || "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined) responses.set(msg.id, msg);
      } catch {
        // ignore non-json
      }
    }
  });

  async function waitFor(id, timeoutMs = 5000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (responses.has(id)) return responses.get(id);
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Timed out waiting for JSON-RPC response id=${id}`);
  }

  try {
    sendJsonRpc(child, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
      },
    });
    const initRes = await waitFor(1);
    assert.equal(initRes.result.serverInfo.name, "local-delegate-mcp");

    sendJsonRpc(child, { jsonrpc: "2.0", method: "notifications/initialized" });
    sendJsonRpc(child, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });

    const listRes = await waitFor(2);
    const names = listRes.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "local_ask",
      "local_batch_transform",
      "local_draft_file",
      "local_locate_code",
      "local_review_diff",
      "local_route_advice",
      "local_status",
      "local_summarize_files",
    ]);

    sendJsonRpc(child, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "local_route_advice",
        arguments: { task: "Generate unit tests for 5 modules", files: [] },
      },
    });
    const callRes = await waitFor(3);
    const parsed = JSON.parse(callRes.result.content[0].text);
    assert.equal(parsed.recommendation, "local");
  } finally {
    child.kill();
  }
});
