import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanRepoFiles, packCandidateContext } from "../src/locator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

test("scanRepoFiles discovers source files and skips node_modules and .git", () => {
  const files = scanRepoFiles(REPO_ROOT);
  assert.ok(files.length >= 10);
  assert.ok(files.some((f) => f.rel === "src/locator.js"));
  assert.ok(!files.some((f) => f.rel.includes("node_modules")));
  assert.ok(!files.some((f) => f.rel.startsWith(".git/")));
});

test("packCandidateContext ranks matching files first with 1-indexed line numbers", () => {
  const packed = packCandidateContext(REPO_ROOT, "Where is HTTP 503 lazy-load retry implemented?", {
    maxSnippets: 6,
  });
  assert.ok(packed.packedCount >= 1);
  assert.match(packed.contextText, /===== FILE: src\/client\.js =====/);
  assert.match(packed.contextText, /1\| /);
});
