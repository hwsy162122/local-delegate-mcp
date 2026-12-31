/**
 * Post-processing utilities for local reasoning models:
 * - Strips <think>...</think> blocks
 * - Extracts clean code from Markdown fenced blocks when writing files to disk
 */

export function stripThinkBlocks(text) {
  if (!text) return "";
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function extractCodeContent(rawText) {
  const cleaned = stripThinkBlocks(rawText);
  // Match a single outer fenced block if the model wrapped its code response
  const match = cleaned.match(/^```[a-zA-Z0-9_+-]*\s*\r?\n([\s\S]*?)\r?\n```\s*$/);
  if (match) {
    return match[1] + "\n";
  }
  // Fallback: if there is a fenced block inside prose, extract the largest block
  const allBlocks = [...cleaned.matchAll(/```[a-zA-Z0-9_+-]*\s*\r?\n([\s\S]*?)\r?\n```/g)];
  if (allBlocks.length > 0) {
    const largest = allBlocks.reduce((best, cur) => (cur[1].length > best[1].length ? cur : best));
    return largest[1] + "\n";
  }
  return cleaned + (cleaned.endsWith("\n") ? "" : "\n");
}
