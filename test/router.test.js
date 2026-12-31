import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../src/config.js";
import { analyzeRoute } from "../src/router.js";

test("loadConfig resolves built-in presets and allows env overrides", () => {
  const ollama = loadConfig({ LOCAL_LLM_PRESET: "ollama" });
  assert.equal(ollama.baseUrl, "http://127.0.0.1:11434");
  assert.equal(ollama.model, "qwen2.5-coder:32b");

  const custom = loadConfig({
    LOCAL_LLM_PRESET: "llamacpp",
    LOCAL_LLM_BASE_URL: "http://127.0.0.1:9999/",
    LOCAL_LLM_MODEL: "my-coder",
  });
  assert.equal(custom.baseUrl, "http://127.0.0.1:9999");
  assert.equal(custom.model, "my-coder");
});

test("analyzeRoute recommends local for unit tests and large logs, cloud for small security audits", () => {
  const bigFile = path.join(os.tmpdir(), `ldm-big-${Date.now()}.log`);
  fs.writeFileSync(bigFile, "ERROR line\n".repeat(5000), "utf8"); // ~55KB (~14.5K tokens)

  try {
    const rLog = analyzeRoute({ task: "Summarize this crash log", files: [bigFile] });
    assert.equal(rLog.recommendation, "local");
    assert.ok(rLog.estimatedInputTokens > 8000);
    assert.ok(rLog.estimatedCloudInputSavingsUsd > 0);

    const rSec = analyzeRoute({ task: "Run a security audit on our auth bypass", files: [] });
    assert.equal(rSec.recommendation, "cloud");

    const rHybrid = analyzeRoute({ task: "Architecture review of huge monolith", files: [bigFile] });
    assert.equal(rHybrid.recommendation, "hybrid");
  } finally {
    fs.rmSync(bigFile, { force: true });
  }
});
