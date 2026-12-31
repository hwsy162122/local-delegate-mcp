import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../src/config.js";
import { LocalLLMClient } from "../src/client.js";

function startMockLLM() {
  let chatCalls = 0;
  let unloaded = false;
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", loading: false }));
      return;
    }
    if (req.url === "/unload" && req.method === "POST") {
      unloaded = true;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ unloaded: true }));
      return;
    }
    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      chatCalls++;
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        // Simulate 2 lazy-load 503 responses before succeeding
        if (chatCalls <= 2) {
          res.writeHead(503, { "Content-Type": "text/plain" });
          res.end("Model loading into VRAM...");
          return;
        }
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: `<think>drafting</think>\n\`\`\`js\n// model=${body.model}\nexport const ok = true;\n\`\`\``,
                },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 1000, completion_tokens: 500 },
          }),
        );
      });
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        getUnloaded: () => unloaded,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("LocalLLMClient retries 503 lazy-load, attaches files, tracks savings, and unloads", async () => {
  const mock = await startMockLLM();
  const tmpFile = path.join(os.tmpdir(), `ldm-test-${Date.now()}.txt`);
  const tmpLedger = path.join(os.tmpdir(), `ldm-ledger-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, "sample context data", "utf8");

  try {
    const cfg = loadConfig({
      LOCAL_LLM_BASE_URL: mock.baseUrl,
      LOCAL_LLM_MODEL: "test-local-model",
      LOCAL_LLM_RETRY_503: "5",
      LOCAL_LLM_RETRY_DELAY_MS: "20",
      LOCAL_DELEGATE_STATS_PATH: tmpLedger,
    });
    const client = new LocalLLMClient(cfg);

    const h = await client.health();
    assert.equal(h.reachable, true);

    const res = await client.chat({
      prompt: "Generate module",
      files: [tmpFile],
    });
    assert.equal(res.truncated, false);
    assert.match(res.content, /model=test-local-model/);

    const stats = client.getStats();
    assert.equal(stats.requests, 1);
    assert.equal(stats.retries503, 2);
    assert.equal(stats.promptTokens, 1000);
    assert.equal(stats.completionTokens, 500);
    assert.ok(stats.estimatedCloudSavingsUsd > 0);

    const u = await client.unload();
    assert.equal(u.ok, true);
    assert.equal(mock.getUnloaded(), true);
  } finally {
    fs.rmSync(tmpFile, { force: true });
    fs.rmSync(tmpLedger, { force: true });
    await mock.close();
  }
});
