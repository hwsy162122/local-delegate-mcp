import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/config.js";
import { LocalLLMClient } from "../src/client.js";
import { startDashboardServer } from "../src/dashboard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "..", "bin", "cli.js");

function startSelfHealMockLLM() {
  let calls = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", max_context: 524288 }));
      return;
    }
    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      calls++;
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const content =
          calls === 1
            ? "```js\nexport function add(a, b) { return a + ; }\n```" // broken syntax on attempt 1
            : "```js\nexport function add(a, b) { return a + b; }\n```"; // fixed on attempt 2
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [{ message: { content }, finish_reason: "stop" }],
            usage: { prompt_tokens: 120, completion_tokens: 45 },
          }),
        );
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        getCalls: () => calls,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("local_draft_file self-heals syntax failure and runs verifyCmd locally", async () => {
  const mock = await startSelfHealMockLLM();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ldm-heal-"));
  const outJs = path.join(tmpDir, "math.mjs");
  const ledger = path.join(tmpDir, "stats.json");

  const child = spawn(process.execPath, [CLI_PATH], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      LOCAL_LLM_BASE_URL: mock.baseUrl,
      LOCAL_LLM_MODEL: "mock-coder",
      LOCAL_DELEGATE_STATS_PATH: ledger,
    },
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
      } catch {}
    }
  });

  const send = (m) => child.stdin.write(JSON.stringify(m) + "\n");
  const wait = async (id) => {
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      if (responses.has(id)) return responses.get(id);
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Timeout waiting for id=${id}`);
  };

  try {
    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "t", version: "1" } },
    });
    await wait(1);
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "local_draft_file",
        arguments: {
          prompt: "Write add(a, b)",
          outputPath: outJs,
          verifyCmd: `node -e "import('file:///' + process.argv[1].replace(/\\\\/g,'/')).then(m => { if (m.add(2,3) !== 5) process.exit(1); })" "${outJs}"`,
          maxRetries: 2,
        },
      },
    });
    const res = await wait(2);
    const txt = res.result.content[0].text;
    assert.match(txt, /\[syntax: JS OK\]/);
    assert.match(txt, /\[verifyCmd: PASSED\]/);
    assert.match(txt, /\[self-healed: 1 local retry\(s\)\]/);
    assert.equal(mock.getCalls(), 2);
  } finally {
    child.kill();
    await mock.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("startDashboardServer serves HTML and live /api/stats JSON", async () => {
  const mock = await startSelfHealMockLLM();
  const tmpLedger = path.join(os.tmpdir(), `ldm-dash-${Date.now()}.json`);
  const cfg = loadConfig({
    LOCAL_LLM_BASE_URL: mock.baseUrl,
    LOCAL_DELEGATE_STATS_PATH: tmpLedger,
  });
  const client = new LocalLLMClient(cfg);
  const dash = await startDashboardServer(client, { port: 0, version: "0.4.0" });

  try {
    const htmlRes = await new Promise((resolve, reject) => {
      http.get(dash.url, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
      }).on("error", reject);
    });
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.text, /Savings Dashboard/);

    const apiRes = await new Promise((resolve, reject) => {
      http.get(`${dash.url}/api/stats`, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks).toString("utf8")) }));
      }).on("error", reject);
    });
    assert.equal(apiRes.status, 200);
    assert.equal(apiRes.json.health.reachable, true);
  } finally {
    await dash.close();
    await mock.close();
    fs.rmSync(tmpLedger, { force: true });
  }
});
