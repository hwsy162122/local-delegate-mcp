/**
 * Local Repository Code Locator (src/locator.js).
 * Scans a local repository on disk (skipping binary/build/vendor folders),
 * ranks candidate files by relevance to the user's question, packs them with
 * 1-indexed line numbers into the local LLM's large context window, and returns
 * only a compact file + line-range map to the cloud agent (saving 85-95% exploration tokens).
 */

import fs from "node:fs";
import path from "node:path";

const IGNORE_DIRS = new Set([
  ".git", "node_modules", "dist", "build", "out", ".next", ".nuxt",
  "coverage", "__pycache__", ".venv", "venv", "target", ".cache", ".turbo",
]);

const TEXT_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".go", ".rs", ".java",
  ".kt", ".c", ".cpp", ".h", ".hpp", ".cs", ".rb", ".php", ".swift", ".sh",
  ".ps1", ".sql", ".json", ".yaml", ".yml", ".toml", ".md", ".html", ".css", ".scss",
]);

function extractKeywords(question) {
  const raw = String(question || "")
    .toLowerCase()
    .split(/[^a-z0-9_\u4e00-\u9fa5]+/)
    .filter((w) => w.length >= 2);
  return [...new Set(raw)];
}

export function scanRepoFiles(repoDir, { maxFiles = 400, maxFileBytes = 80_000 } = {}) {
  const root = path.resolve(repoDir);
  const results = [];

  function walk(dir) {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (results.length >= maxFiles) break;
      if (ent.name.startsWith(".") && ent.name !== ".github") continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (!IGNORE_DIRS.has(ent.name)) walk(abs);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!TEXT_EXTS.has(ext)) continue;
        try {
          const size = fs.statSync(abs).size;
          if (size > 0 && size <= maxFileBytes) {
            results.push({
              abs,
              rel: path.relative(root, abs).replace(/\\/g, "/"),
              size,
            });
          }
        } catch {
          // skip unreadable
        }
      }
    }
  }

  walk(root);
  return results;
}

export function packCandidateContext(repoDir, question, { maxTotalBytes = 220_000, maxSnippets = 18 } = {}) {
  const files = scanRepoFiles(repoDir);
  const keywords = extractKeywords(question);

  const scored = files.map((f) => {
    let score = 0;
    const relLow = f.rel.toLowerCase();
    for (const kw of keywords) {
      if (relLow.includes(kw)) score += 6;
    }
    let content = "";
    try {
      content = fs.readFileSync(f.abs, "utf8");
      const low = content.toLowerCase();
      for (const kw of keywords) {
        if (low.includes(kw)) score += 3;
      }
    } catch {
      content = "";
    }
    // Slight preference for source directories over lockfiles/docs
    if (/^(src|lib|app|bin|pkg|cmd)\//i.test(f.rel)) score += 2;
    if (f.rel.endsWith("package-lock.json")) score -= 20;
    return { ...f, score, content };
  });

  scored.sort((a, b) => b.score - a.score || a.size - b.size);

  const treeLines = files.map((f) => `- ${f.rel} (${f.size}B)`).join("\n");
  const packed = [];
  let usedBytes = 0;

  for (const item of scored) {
    if (packed.length >= maxSnippets) break;
    if (!item.content) continue;
    if (usedBytes + item.size > maxTotalBytes && packed.length > 0) continue;
    const numbered = item.content
      .split(/\r?\n/)
      .map((line, idx) => `${idx + 1}| ${line}`)
      .join("\n");
    packed.push(`===== FILE: ${item.rel} =====\n${numbered}`);
    usedBytes += item.size;
  }

  return {
    totalScanned: files.length,
    packedCount: packed.length,
    packedBytes: usedBytes,
    treeLines,
    contextText: `Repository tree (${files.length} text files):\n${treeLines}\n\nTop ${packed.length} candidate files (with 1-indexed line numbers):\n\n${packed.join("\n\n")}`,
  };
}
