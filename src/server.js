/**
 * MCP Server definition for local-delegate-mcp.
 * Exposes 5 token-saving delegation tools to cloud coding agents.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { extractCodeContent, stripThinkBlocks } from "./extract.js";
import { analyzeRoute } from "./router.js";
import { packCandidateContext } from "./locator.js";

function assertAllowedWritePath(absPath, allowedRoots = []) {
  if (!allowedRoots || allowedRoots.length === 0) return;
  const normTarget = path.resolve(absPath).toLowerCase();
  const ok = allowedRoots.some((root) => {
    const normRoot = path.resolve(root).toLowerCase();
    return normTarget === normRoot || normTarget.startsWith(normRoot + path.sep);
  });
  if (!ok) {
    throw new Error(`Write blocked by LOCAL_LLM_ALLOWED_ROOTS: ${absPath}`);
  }
}

function validateWrittenFile(absPath, content) {
  const ext = path.extname(absPath).toLowerCase();
  if (ext === ".json") {
    try {
      JSON.parse(content);
      return { ok: true, note: " [syntax: JSON OK]", error: "" };
    } catch (e) {
      return { ok: false, note: ` [SYNTAX ERROR (JSON): ${e.message}]`, error: `JSON syntax error: ${e.message}` };
    }
  }
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    const chk = spawnSync(process.execPath, ["--check", absPath], { encoding: "utf8" });
    if (chk.status === 0) return { ok: true, note: " [syntax: JS OK]", error: "" };
    const err = (chk.stderr || "").trim().slice(0, 400);
    return { ok: false, note: ` [SYNTAX ERROR (JS): ${err.slice(0, 220)}]`, error: `JavaScript syntax error:\n${err}` };
  }
  return { ok: true, note: "", error: "" };
}

function runVerifyCommand(verifyCmd, cwd) {
  const run = spawnSync(verifyCmd, {
    cwd: path.resolve(cwd),
    shell: true,
    encoding: "utf8",
    timeout: 60000,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (run.status === 0) {
    return { ok: true, output: (run.stdout || "").trim().slice(-400) };
  }
  const combined = `${run.stdout || ""}\n${run.stderr || ""}`.trim();
  return { ok: false, output: combined.slice(-1200) || `Command exited with code ${run.status}` };
}

export function createDelegateServer(client, version = "0.1.0") {
  const server = new McpServer({
    name: "local-delegate-mcp",
    version,
  });

  // 1. local_draft_file: Generate code/tests/docs locally and write straight to disk
  server.registerTool(
    "local_draft_file",
    {
      title: "Draft File with Local LLM",
      description:
        "Offload token-heavy file drafting (unit tests, boilerplate, docs, translations, migrations) to the local LLM and write the result directly to disk. Returns only a concise confirmation so cloud agents spend zero output tokens on the file body.",
      inputSchema: {
        prompt: z.string().describe("Clear instructions for what to generate."),
        outputPath: z.string().describe("Destination file path to write the generated content."),
        contextFiles: z
          .array(z.string())
          .optional()
          .describe("Optional local file paths to feed directly into the local LLM's context."),
        extractCode: z
          .boolean()
          .optional()
          .default(true)
          .describe("Strip <think> blocks and outer Markdown code fences before writing (default: true)."),
        validateSyntax: z
          .boolean()
          .optional()
          .default(true)
          .describe("Run automatic syntax check on written .js/.mjs/.cjs/.json files (default: true)."),
        verifyCmd: z
          .string()
          .optional()
          .describe("Optional shell verification command (e.g. 'npm test') run locally after writing; failures trigger local self-healing retries."),
        verifyCwd: z
          .string()
          .optional()
          .describe("Working directory for verifyCmd (defaults to outputPath's directory)."),
        maxRetries: z
          .number()
          .int()
          .min(0)
          .max(3)
          .optional()
          .describe("Max local self-healing retry attempts if syntax check or verifyCmd fails (default: 2 when verifyCmd is set, else 1)."),
        effort: z
          .enum(["none", "low", "medium", "high", "xhigh", "default"])
          .optional()
          .describe("Reasoning effort override for reasoning models."),
        maxTokens: z.number().int().positive().optional().describe("Max output tokens override."),
      },
    },
    async ({ prompt, outputPath, contextFiles = [], extractCode = true, validateSyntax = true, verifyCmd, verifyCwd, maxRetries, effort, maxTokens }) => {
      const absOut = path.resolve(outputPath);
      assertAllowedWritePath(absOut, client.config.allowedRoots);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });

      const retryLimit = maxRetries !== undefined ? maxRetries : (verifyCmd ? 2 : 1);
      let currentPrompt = prompt;
      let totalIn = 0;
      let totalOut = 0;
      let totalMs = 0;
      let healsUsed = 0;
      let finalContent = "";
      let lastRes = null;
      let syntaxRes = { ok: true, note: "", error: "" };
      let verifyRes = null;

      for (let attempt = 0; attempt <= retryLimit; attempt++) {
        const res = await client.chat({
          prompt: currentPrompt,
          system: extractCode
            ? "Output only the complete file contents with no extra explanation."
            : "Write clear, complete output ready to save directly to a file.",
          files: attempt === 0 ? contextFiles : [],
          effort,
          maxTokens,
          label: attempt === 0 ? "local_draft_file" : "local_self_heal",
          selfHeal: attempt > 0,
        });
        lastRes = res;
        totalIn += res.usage.promptTokens;
        totalOut += res.usage.completionTokens;
        totalMs += res.elapsedMs;

        finalContent = extractCode ? extractCodeContent(res.content) : stripThinkBlocks(res.content);
        fs.writeFileSync(absOut, finalContent, "utf8");

        syntaxRes = validateSyntax ? validateWrittenFile(absOut, finalContent) : { ok: true, note: "", error: "" };
        verifyRes = syntaxRes.ok && verifyCmd ? runVerifyCommand(verifyCmd, verifyCwd || path.dirname(absOut)) : null;

        const failedError = !syntaxRes.ok
          ? syntaxRes.error
          : (verifyRes && !verifyRes.ok ? `Verification command \`${verifyCmd}\` failed:\n${verifyRes.output}` : "");

        if (!failedError || attempt >= retryLimit) {
          break;
        }
        healsUsed++;
        currentPrompt = `The previous draft for ${outputPath} failed verification.\n\nError:\n${failedError}\n\nOriginal task:\n${prompt}\n\nPrevious file contents:\n\`\`\`\n${finalContent}\n\`\`\`\n\nOutput the COMPLETE fixed file contents only.`;
      }

      const lines = finalContent.split(/\r?\n/).length;
      const bytes = Buffer.byteLength(finalContent, "utf8");
      const warn = lastRes?.truncated ? " [WARNING: output hit max_tokens and may be truncated!]" : "";
      const healNote = healsUsed > 0 ? ` [self-healed: ${healsUsed} local retry(s)]` : "";
      const verifyNote = verifyRes
        ? (verifyRes.ok ? ` [verifyCmd: PASSED]` : ` [verifyCmd: FAILED — ${verifyRes.output.slice(0, 200)}]`)
        : "";

      return {
        content: [
          {
            type: "text",
            text: `Wrote ${absOut} (${lines} lines, ${bytes} bytes) in ${(totalMs / 1000).toFixed(1)}s using local LLM (${totalIn} in / ${totalOut} out tokens).${syntaxRes.note}${verifyNote}${healNote}${warn}`,
          },
        ],
      };
    },
  );

  // 2. local_summarize_files: Triage huge logs or source files locally
  server.registerTool(
    "local_summarize_files",
    {
      title: "Summarize Large Files Locally",
      description:
        "Feed one or more large files (logs, transcripts, big source files, specs) directly from disk into the local LLM's large context window and return only a compact summary to the cloud agent, saving 90%+ cloud input tokens.",
      inputSchema: {
        files: z.array(z.string()).min(1).describe("File paths to read directly into the local LLM."),
        question: z
          .string()
          .optional()
          .default("Summarize the key structure, issues, errors, and actionable details concisely.")
          .describe("Specific question or extraction instructions."),
        effort: z.enum(["none", "low", "medium", "high", "xhigh", "default"]).optional(),
        maxTokens: z.number().int().positive().optional(),
      },
    },
    async ({ files, question, effort, maxTokens }) => {
      const res = await client.chat({
        prompt: question,
        system: "You are a senior engineer triaging large files. Be accurate, structured, and concise.",
        files,
        effort,
        maxTokens: maxTokens || 4096,
      });
      const summary = stripThinkBlocks(res.content);
      return {
        content: [
          {
            type: "text",
            text: `${summary}\n\n---\n_Local triage: ${files.length} file(s), ${res.usage.promptTokens} in / ${res.usage.completionTokens} out tokens in ${(res.elapsedMs / 1000).toFixed(1)}s._`,
          },
        ],
      };
    },
  );

  // 3. local_batch_transform: Batch process multiple files to disk
  server.registerTool(
    "local_batch_transform",
    {
      title: "Batch Transform Files Locally",
      description:
        "Apply a transformation prompt across multiple input files (e.g., generating unit tests, adding JSDoc/types, translating docs) and write each result directly to its target path using the local LLM.",
      inputSchema: {
        items: z
          .array(
            z.object({
              inputPath: z.string().describe("Source file path."),
              outputPath: z.string().describe("Destination file path."),
              note: z.string().optional().describe("Optional per-file extra instruction."),
            }),
          )
          .min(1),
        instruction: z.string().describe("Shared transformation prompt applied to every item."),
        extractCode: z.boolean().optional().default(true),
        effort: z.enum(["none", "low", "medium", "high", "xhigh", "default"]).optional(),
        maxTokens: z.number().int().positive().optional(),
      },
    },
    async ({ items, instruction, extractCode = true, effort, maxTokens }) => {
      const report = [];
      for (const item of items) {
        const prompt = item.note ? `${instruction}\n\nExtra note for this file: ${item.note}` : instruction;
        const res = await client.chat({
          prompt,
          system: extractCode
            ? "Output only the complete transformed file contents with no extra explanation."
            : "Output the complete transformed document.",
          files: [item.inputPath],
          effort,
          maxTokens,
        });
        const text = extractCode ? extractCodeContent(res.content) : stripThinkBlocks(res.content);
        const absOut = path.resolve(item.outputPath);
        assertAllowedWritePath(absOut, client.config.allowedRoots);
        fs.mkdirSync(path.dirname(absOut), { recursive: true });
        fs.writeFileSync(absOut, text, "utf8");
        report.push(
          `- ${item.outputPath}: ${text.split(/\r?\n/).length} lines (${(res.elapsedMs / 1000).toFixed(1)}s)${res.truncated ? " [TRUNCATED]" : ""}`,
        );
      }
      return {
        content: [
          {
            type: "text",
            text: `Batch completed (${items.length} files):\n${report.join("\n")}`,
          },
        ],
      };
    },
  );

  // 4. local_ask: General query with optional files and vision images
  server.registerTool(
    "local_ask",
    {
      title: "Ask Local LLM",
      description:
        "Send a direct prompt (with optional file attachments or local image paths for vision-enabled local models) to the local LLM.",
      inputSchema: {
        prompt: z.string(),
        files: z.array(z.string()).optional(),
        images: z.array(z.string()).optional().describe("Optional local image paths for vision models."),
        effort: z.enum(["none", "low", "medium", "high", "xhigh", "default"]).optional(),
        maxTokens: z.number().int().positive().optional(),
      },
    },
    async ({ prompt, files = [], images = [], effort, maxTokens }) => {
      const res = await client.chat({ prompt, files, images, effort, maxTokens });
      return {
        content: [{ type: "text", text: stripThinkBlocks(res.content) }],
      };
    },
  );

  // 5. local_status: Health check, token savings ledger, and optional VRAM unload
  server.registerTool(
    "local_status",
    {
      title: "Local LLM Status & Savings",
      description:
        "Check local LLM server health, inspect cumulative tokens offloaded & estimated cloud USD saved this session, and optionally trigger VRAM unload.",
      inputSchema: {
        unload: z.boolean().optional().default(false).describe("If true, request the local server to unload the model from VRAM."),
      },
    },
    async ({ unload = false }) => {
      const health = await client.health();
      let unloadRes = null;
      if (unload) {
        unloadRes = await client.unload();
      }
      const summary = {
        baseUrl: client.config.baseUrl,
        model: client.config.model,
        health,
        unload: unloadRes,
        sessionStats: client.getStats(),
      };
      return {
        content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      };
    },
  );

  // 6. local_route_advice: Inspect file sizes on disk & recommend local vs cloud vs hybrid
  server.registerTool(
    "local_route_advice",
    {
      title: "Recommend Local vs Cloud Routing",
      description:
        "Inspect target file sizes on disk without reading them into cloud context, estimate token volume and USD savings, and recommend whether to run the task locally, on cloud, or hybrid.",
      inputSchema: {
        task: z.string().describe("Short description of the task you plan to perform."),
        files: z.array(z.string()).optional().default([]).describe("Optional file paths involved in the task."),
      },
    },
    async ({ task, files = [] }) => {
      const advice = analyzeRoute({ task, files, config: client.config });
      return {
        content: [{ type: "text", text: JSON.stringify(advice, null, 2) }],
      };
    },
  );

  // 7. local_review_diff: Run git diff locally and review with local LLM (zero cloud input tokens)
  server.registerTool(
    "local_review_diff",
    {
      title: "Review Git Diff Locally",
      description:
        "Read git diff directly inside a local repository and review it with the local LLM for bugs, regressions, edge cases, and style issues without sending the raw diff to cloud tokens.",
      inputSchema: {
        repoDir: z.string().optional().default(".").describe("Path to the git repository (default: current directory)."),
        staged: z.boolean().optional().default(false).describe("If true, review staged changes (`git diff --cached`)."),
        baseRef: z.string().optional().describe("Optional base ref (e.g. `main` or `HEAD~1`) to diff against."),
        focus: z.string().optional().describe("Optional review focus (e.g. 'security', 'performance', 'edge cases')."),
        effort: z.enum(["none", "low", "medium", "high", "xhigh", "default"]).optional(),
      },
    },
    async ({ repoDir = ".", staged = false, baseRef, focus, effort }) => {
      const args = ["diff"];
      if (staged) args.push("--cached");
      else if (baseRef) args.push(baseRef);
      const git = spawnSync("git", args, { cwd: path.resolve(repoDir), encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
      if (git.status !== 0) {
        return {
          content: [{ type: "text", text: `git diff failed in ${repoDir}: ${(git.stderr || "").trim()}` }],
        };
      }
      const diffText = (git.stdout || "").trim();
      if (!diffText) {
        return { content: [{ type: "text", text: "No changes found in git diff." }] };
      }
      const prompt = [
        "Review the following git diff concisely. Report only concrete bugs, logic flaws, edge cases, or missing error handling with file names and line context. If everything looks solid, say LGTM.",
        focus ? `Extra review focus: ${focus}` : "",
        `\n\`\`\`diff\n${diffText}\n\`\`\``,
      ].filter(Boolean).join("\n");

      const res = await client.chat({
        prompt,
        system: "You are a strict, high-signal code reviewer. Be concise and actionable.",
        effort,
        maxTokens: 4096,
        label: "local_review_diff",
      });
      return {
        content: [
          {
            type: "text",
            text: `${stripThinkBlocks(res.content)}\n\n---\n_Local diff review: ${diffText.length} chars diff, ${res.usage.promptTokens} in / ${res.usage.completionTokens} out tokens in ${(res.elapsedMs / 1000).toFixed(1)}s._`,
          },
        ],
      };
    },
  );

  // 8. local_locate_code: Scan repo locally & return exact file paths + line numbers to cloud agent
  server.registerTool(
    "local_locate_code",
    {
      title: "Locate Code in Repo Locally",
      description:
        "Scan a local repository and use your large-context local LLM to find the exact file paths, line ranges, and key symbols relevant to a question — saving 85-95% of cloud exploration input tokens.",
      inputSchema: {
        repoDir: z.string().optional().default(".").describe("Root directory of the repository to scan."),
        question: z.string().describe("What feature, bug, symbol, or behavior you want to locate."),
        maxFiles: z.number().int().min(1).max(30).optional().default(18).describe("Max candidate files to feed into the local LLM."),
        effort: z.enum(["none", "low", "medium", "high", "xhigh", "default"]).optional(),
      },
    },
    async ({ repoDir = ".", question, maxFiles = 18, effort }) => {
      const packed = packCandidateContext(repoDir, question, { maxSnippets: maxFiles });
      if (packed.totalScanned === 0) {
        return { content: [{ type: "text", text: `No source files found in ${path.resolve(repoDir)}.` }] };
      }
      const prompt = [
        `Question: ${question}`,
        "",
        "Identify the 1 to 5 most relevant code locations from the repository below.",
        "Return a compact structured Markdown list:",
        "- `path/to/file:Lstart-Lend` — 1 concise sentence explaining what happens here and key function/symbol names.",
        "Finish with a 2-sentence architectural takeaway. Do NOT dump full file contents.",
        "",
        packed.contextText,
      ].join("\n");

      const res = await client.chat({
        prompt,
        system: "You are a precise codebase navigator. Cite exact file paths and 1-indexed line ranges only.",
        effort,
        maxTokens: 2048,
        label: "local_locate_code",
      });

      return {
        content: [
          {
            type: "text",
            text: `${stripThinkBlocks(res.content)}\n\n---\n_Local code locator: scanned ${packed.totalScanned} files, analyzed top ${packed.packedCount} (${(packed.packedBytes / 1024).toFixed(1)} KB), ${res.usage.promptTokens} in / ${res.usage.completionTokens} out tokens in ${(res.elapsedMs / 1000).toFixed(1)}s._`,
          },
        ],
      };
    },
  );

  return server;
}
