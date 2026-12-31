/**
 * Built-in presets for popular local OpenAI-compatible LLM servers.
 * Set LOCAL_LLM_PRESET=basalt|ollama|llamacpp|lmstudio|vllm and override any field via env vars.
 */

export const PRESETS = {
  basalt: {
    baseUrl: "http://127.0.0.1:28888",
    model: "qwen4",
    defaultEffort: "low",
    unloadEndpoint: "/unload",
  },
  ollama: {
    baseUrl: "http://127.0.0.1:11434",
    model: "qwen2.5-coder:32b",
    defaultEffort: "default",
    unloadEndpoint: "",
  },
  llamacpp: {
    baseUrl: "http://127.0.0.1:8080",
    model: "local-model",
    defaultEffort: "default",
    unloadEndpoint: "",
  },
  lmstudio: {
    baseUrl: "http://127.0.0.1:1234",
    model: "local-model",
    defaultEffort: "default",
    unloadEndpoint: "",
  },
  vllm: {
    baseUrl: "http://127.0.0.1:8000",
    model: "Qwen/Qwen2.5-Coder-32B-Instruct",
    defaultEffort: "default",
    unloadEndpoint: "",
  },
};

export function getPreset(name) {
  if (!name) return PRESETS.basalt;
  const key = String(name).toLowerCase().replace(/[^a-z0-9]/g, "");
  return PRESETS[key] || PRESETS.basalt;
}
