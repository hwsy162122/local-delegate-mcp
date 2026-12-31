import test from "node:test";
import assert from "node:assert/strict";
import { stripThinkBlocks, extractCodeContent } from "../src/extract.js";

test("stripThinkBlocks removes <think> sections cleanly", () => {
  const input = "<think>long reasoning\nstep 2</think>\n\nHello world!";
  assert.equal(stripThinkBlocks(input), "Hello world!");
});

test("extractCodeContent unwraps outer markdown code fence", () => {
  const input = "<think>ok</think>\n```js\nexport const x = 42;\n```";
  assert.equal(extractCodeContent(input), "export const x = 42;\n");
});

test("extractCodeContent picks largest code block when prose is present", () => {
  const input = "Here is the code:\n```js\nconst a = 1;\n```\nAnd full file:\n```js\nconst a = 1;\nconst b = 2;\nexport { a, b };\n```";
  assert.equal(extractCodeContent(input), "const a = 1;\nconst b = 2;\nexport { a, b };\n");
});
