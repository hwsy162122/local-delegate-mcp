/**
 * Resilient OpenAI-compatible local LLM HTTP client.
 * - Uses Node's direct node:http / node:https so system HTTP_PROXY / HTTPS_PROXY never hijacks 127.0.0.1
 * - Auto-retries HTTP 503 (e.g. Basalt / lazy-loading servers warming up weights into VRAM)
 * - Tracks cumulative offloaded tokens and estimated cloud USD savings
 */

import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import { getLedgerPath, readLedger, recordToLedger } from "./ledger.js";

const IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function directRequest(urlStr, { method = "GET", headers = {}, body = null, timeoutMs = 300000 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: u.pathname + u.search,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode || 0,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms: ${urlStr}`));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

export class LocalLLMClient {
  constructor(config) {
    this.config = config;
    this.stats = {
      requests: 0,
      retries503: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalMs: 0,
    };
  }

  getEstimatedSavingsUsd() {
    const inUsd = (this.stats.promptTokens / 1_000_000) * this.config.cloudInputPricePer1M;
    const outUsd = (this.stats.completionTokens / 1_000_000) * this.config.cloudOutputPricePer1M;
    return Number((inUsd + outUsd).toFixed(4));
  }

  getStats() {
    const lp = this.config.ledgerPath || getLedgerPath();
    return {
      session: {
        ...this.stats,
        totalTokens: this.stats.promptTokens + this.stats.completionTokens,
        estimatedCloudSavingsUsd: this.getEstimatedSavingsUsd(),
      },
      lifetime: readLedger(lp),
      // Backwards-compatible flat fields for session stats
      ...this.stats,
      totalTokens: this.stats.promptTokens + this.stats.completionTokens,
      estimatedCloudSavingsUsd: this.getEstimatedSavingsUsd(),
    };
  }

  async health() {
    const candidates = ["/health", "/v1/models"];
    for (const ep of candidates) {
      try {
        const res = await directRequest(`${this.config.baseUrl}${ep}`, { timeoutMs: 5000 });
        if (res.status >= 200 && res.status < 300) {
          let parsed = res.text;
          try { parsed = JSON.parse(res.text); } catch {}
          return { reachable: true, endpoint: ep, status: res.status, data: parsed };
        }
      } catch {
        // try next endpoint
      }
    }
    return { reachable: false, error: `Could not reach ${this.config.baseUrl}` };
  }

  async unload() {
    const ep = this.config.unloadEndpoint;
    if (!ep) return { ok: false, reason: "No unload endpoint configured" };
    try {
      const res = await directRequest(`${this.config.baseUrl}${ep}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
        timeoutMs: 10000,
      });
      return { ok: res.status >= 200 && res.status < 300, status: res.status, body: res.text };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  buildUserContent(prompt, { files = [], images = [] } = {}) {
    const parts = [];
    let textBlock = prompt;

    if (files.length > 0) {
      const fileSections = files.map((fp) => {
        const abs = path.resolve(fp);
        const content = fs.readFileSync(abs, "utf8");
        return `\n\n===== FILE: ${fp} =====\n${content}`;
      });
      textBlock += fileSections.join("");
    }

    if (images.length === 0) {
      return textBlock;
    }

    parts.push({ type: "text", text: textBlock });
    for (const imgPath of images) {
      const abs = path.resolve(imgPath);
      const ext = path.extname(abs).toLowerCase();
      const mime = IMAGE_MIME[ext] || "image/png";
      const b64 = fs.readFileSync(abs).toString("base64");
      parts.push({
        type: "image_url",
        image_url: { url: `data:${mime};base64,${b64}` },
      });
    }
    return parts;
  }

  async chat({
    prompt,
    system = "You are a precise, concise local coding assistant.",
    files = [],
    images = [],
    model = this.config.model,
    effort = this.config.defaultEffort,
    maxTokens = this.config.defaultMaxTokens,
    temperature = this.config.defaultTemperature,
    label = "local_chat",
    selfHeal = false,
  }) {
    const userContent = this.buildUserContent(prompt, { files, images });
    const payload = {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
      temperature,
      max_tokens: maxTokens,
    };
    if (effort && effort !== "default") {
      payload.reasoning_effort = effort;
    }

    const body = JSON.stringify(payload);
    const url = `${this.config.baseUrl}/v1/chat/completions`;
    const headers = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
      Authorization: `Bearer ${this.config.apiKey}`,
    };

    const t0 = Date.now();
    let lastError = null;
    for (let attempt = 0; attempt <= this.config.retry503Attempts; attempt++) {
      try {
        const res = await directRequest(url, {
          method: "POST",
          headers,
          body,
          timeoutMs: this.config.timeoutMs,
        });

        if (res.status === 503 && attempt < this.config.retry503Attempts) {
          this.stats.retries503++;
          await sleep(this.config.retry503DelayMs);
          continue;
        }
        if (res.status < 200 || res.status >= 300) {
          throw new Error(`Local LLM HTTP ${res.status}: ${res.text.slice(0, 400)}`);
        }

        const json = JSON.parse(res.text);
        const choice = json.choices?.[0];
        const content = choice?.message?.content ?? "";
        const finishReason = choice?.finish_reason ?? "stop";
        const usage = json.usage || {};
        const promptTokens = Number(usage.prompt_tokens || Math.ceil(body.length / 4));
        const completionTokens = Number(usage.completion_tokens || Math.ceil(content.length / 4));
        const elapsedMs = Date.now() - t0;

        const callInUsd = (promptTokens / 1_000_000) * this.config.cloudInputPricePer1M;
        const callOutUsd = (completionTokens / 1_000_000) * this.config.cloudOutputPricePer1M;

        this.stats.requests++;
        this.stats.promptTokens += promptTokens;
        this.stats.completionTokens += completionTokens;
        this.stats.totalMs += elapsedMs;

        recordToLedger(
          {
            promptTokens,
            completionTokens,
            elapsedMs,
            retries503: attempt > 0 ? attempt : 0,
            selfHeal,
            savingsUsd: callInUsd + callOutUsd,
            label,
            model,
          },
          this.config.ledgerPath || getLedgerPath(),
        );

        return {
          content,
          finishReason,
          usage: { promptTokens, completionTokens },
          elapsedMs,
          truncated: finishReason === "length",
        };
      } catch (err) {
        lastError = err;
        if (attempt < this.config.retry503Attempts && /ECONNRESET|503/.test(err.message)) {
          await sleep(this.config.retry503DelayMs);
          continue;
        }
        throw err;
      }
    }
    throw lastError || new Error("Local LLM request failed");
  }
}
