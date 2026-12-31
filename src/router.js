/**
 * Local vs Cloud routing advisor (src/router.js).
 * Inspects file sizes directly on disk without consuming cloud tokens,
 * and recommends whether to offload to the local LLM, keep on cloud, or use a hybrid split.
 */

import fs from "node:fs";
import path from "node:path";

const LOCAL_KEYWORDS = [
  "test", "unit test", "spec", "fixture", "mock",
  "summarize", "summary", "triage", "log", "transcript",
  "translate", "i18n", "jsdoc", "docstring", "comment",
  "boilerplate", "scaffold", "crud", "batch", "format",
  "单测", "测试", "总结", "日志", "翻译", "注释", "模板", "批量",
];

const CLOUD_KEYWORDS = [
  "architecture", "security audit", "concurrency bug", "race condition",
  "system design", "cryptography", "auth bypass",
  "架构", "安全审计", "竞态", "并发", "系统设计",
];

export function analyzeRoute({ task = "", files = [], config }) {
  let totalBytes = 0;
  const fileStats = [];

  for (const fp of files) {
    const abs = path.resolve(fp);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      const bytes = fs.statSync(abs).size;
      totalBytes += bytes;
      fileStats.push({ file: fp, bytes, estTokens: Math.ceil(bytes / 3.8) });
    } else {
      fileStats.push({ file: fp, missing: true, bytes: 0, estTokens: 0 });
    }
  }

  const estInputTokens = Math.ceil(totalBytes / 3.8) + Math.ceil(task.length / 3.8);
  const lower = task.toLowerCase();
  const hitsLocal = LOCAL_KEYWORDS.filter((k) => lower.includes(k));
  const hitsCloud = CLOUD_KEYWORDS.filter((k) => lower.includes(k));

  let recommendation = "local";
  let reason = "";

  if (hitsCloud.length > 0 && estInputTokens < 12000) {
    recommendation = "cloud";
    reason = `Task involves high-stakes reasoning (${hitsCloud.join(", ")}) with modest context (~${estInputTokens} tokens); keep on frontier cloud model.`;
  } else if (hitsCloud.length > 0 && estInputTokens >= 12000) {
    recommendation = "hybrid";
    reason = `Large input (~${estInputTokens} tokens) plus complex reasoning (${hitsCloud.join(", ")}): use local_summarize_files first, then pass the compact summary to the cloud model.`;
  } else if (estInputTokens >= 8000 || hitsLocal.length > 0 || files.length >= 3) {
    recommendation = "local";
    const triggers = [];
    if (estInputTokens >= 8000) triggers.push(`large input (~${estInputTokens} tokens)`);
    if (files.length >= 3) triggers.push(`${files.length} files`);
    if (hitsLocal.length > 0) triggers.push(`offloadable task (${hitsLocal.slice(0, 3).join(", ")})`);
    reason = `Strong local offload candidate (${triggers.join("; ")}). Draft/summarize locally, then review with cloud.`;
  } else {
    recommendation = "hybrid";
    reason = `Small input (~${estInputTokens} tokens); cloud is fine for quick edits, or offload to local if generating long output (>1,000 tokens).`;
  }

  const inPrice = config?.cloudInputPricePer1M ?? 3.0;
  const estimatedCloudInputSavingsUsd = Number(((estInputTokens / 1_000_000) * inPrice).toFixed(5));

  return {
    recommendation,
    estimatedInputTokens: estInputTokens,
    estimatedCloudInputSavingsUsd,
    files: fileStats,
    reason,
  };
}
