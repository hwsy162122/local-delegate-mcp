/**
 * Runtime configuration loader for local-delegate-mcp.
 * Supports LOCAL_LLM_PRESET (basalt|ollama|llamacpp|lmstudio|vllm) plus per-field env overrides.
 */

import { getPreset } from "./presets.js";

export function loadConfig(env = process.env) {
  const presetName = (env.LOCAL_LLM_PRESET || "basalt").toLowerCase();
  const preset = getPreset(presetName);
  const baseUrl = (env.LOCAL_LLM_BASE_URL || preset.baseUrl).replace(/\/+$/, "");

  return {
    preset: presetName,
    baseUrl,
    apiKey: env.LOCAL_LLM_API_KEY || "local",
    model: env.LOCAL_LLM_MODEL || preset.model,
    defaultEffort: env.LOCAL_LLM_EFFORT || preset.defaultEffort,
    defaultMaxTokens: Number(env.LOCAL_LLM_MAX_TOKENS || 16384),
    defaultTemperature: Number(env.LOCAL_LLM_TEMPERATURE || 0.3),
    timeoutMs: Number(env.LOCAL_LLM_TIMEOUT_MS || 300000),
    retry503Attempts: Number(env.LOCAL_LLM_RETRY_503 || 10),
    retry503DelayMs: Number(env.LOCAL_LLM_RETRY_DELAY_MS || 3000),
    unloadEndpoint:
      env.LOCAL_LLM_UNLOAD_ENDPOINT !== undefined
        ? env.LOCAL_LLM_UNLOAD_ENDPOINT
        : preset.unloadEndpoint,
    allowedRoots: env.LOCAL_LLM_ALLOWED_ROOTS
      ? env.LOCAL_LLM_ALLOWED_ROOTS.split(process.platform === "win32" ? ";" : ":").map((s) => s.trim()).filter(Boolean)
      : [],
    ledgerPath: env.LOCAL_DELEGATE_STATS_PATH || null,
    cloudInputPricePer1M: Number(env.CLOUD_INPUT_PRICE_PER_1M || 3.0),
    cloudOutputPricePer1M: Number(env.CLOUD_OUTPUT_PRICE_PER_1M || 15.0),
  };
}
