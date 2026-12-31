/**
 * Runtime configuration loader for local-delegate-mcp.
 * Works with any OpenAI-compatible local server: Basalt, llama.cpp, Ollama, vLLM, LM Studio.
 */

export function loadConfig(env = process.env) {
  const baseUrl = (env.LOCAL_LLM_BASE_URL || "http://127.0.0.1:28888").replace(/\/+$/, "");
  return {
    baseUrl,
    apiKey: env.LOCAL_LLM_API_KEY || "local",
    model: env.LOCAL_LLM_MODEL || "qwen4",
    defaultEffort: env.LOCAL_LLM_EFFORT || "low",
    defaultMaxTokens: Number(env.LOCAL_LLM_MAX_TOKENS || 16384),
    defaultTemperature: Number(env.LOCAL_LLM_TEMPERATURE || 0.3),
    timeoutMs: Number(env.LOCAL_LLM_TIMEOUT_MS || 300000),
    retry503Attempts: Number(env.LOCAL_LLM_RETRY_503 || 10),
    retry503DelayMs: Number(env.LOCAL_LLM_RETRY_DELAY_MS || 3000),
    unloadEndpoint: env.LOCAL_LLM_UNLOAD_ENDPOINT || "/unload",
    // Reference cloud pricing (USD per 1M tokens) used only for estimated savings reporting
    cloudInputPricePer1M: Number(env.CLOUD_INPUT_PRICE_PER_1M || 3.0),
    cloudOutputPricePer1M: Number(env.CLOUD_OUTPUT_PRICE_PER_1M || 15.0),
  };
}
