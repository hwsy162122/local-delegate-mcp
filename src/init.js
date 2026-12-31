/**
 * One-command MCP client config snippet generator (src/init.js).
 * Generates ready-to-paste or writable configs for Claude Code, Codex CLI, Cursor, and Antigravity.
 */

export function generateClientSnippet(clientName, config) {
  const name = String(clientName || "claude").toLowerCase();
  const envBlock = {
    LOCAL_LLM_PRESET: config.preset || "basalt",
    LOCAL_LLM_BASE_URL: config.baseUrl,
    LOCAL_LLM_MODEL: config.model,
    LOCAL_LLM_EFFORT: config.defaultEffort,
  };

  if (name === "codex") {
    return {
      format: "toml",
      targetHint: "~/.codex/config.toml",
      content: [
        "[mcp_servers.local_delegate]",
        'command = "npx"',
        'args = ["-y", "github:hwsy162122/local-delegate-mcp"]',
        "",
        "[mcp_servers.local_delegate.env]",
        `LOCAL_LLM_PRESET = "${envBlock.LOCAL_LLM_PRESET}"`,
        `LOCAL_LLM_BASE_URL = "${envBlock.LOCAL_LLM_BASE_URL}"`,
        `LOCAL_LLM_MODEL = "${envBlock.LOCAL_LLM_MODEL}"`,
        `LOCAL_LLM_EFFORT = "${envBlock.LOCAL_LLM_EFFORT}"`,
      ].join("\n"),
    };
  }

  const targetHint =
    name === "cursor"
      ? "~/.cursor/mcp.json"
      : name === "antigravity"
        ? "Antigravity MCP settings (mcpServers)"
        : "~/.claude.json (or project .mcp.json)";

  return {
    format: "json",
    targetHint,
    content: JSON.stringify(
      {
        mcpServers: {
          "local-delegate": {
            command: "npx",
            args: ["-y", "github:hwsy162122/local-delegate-mcp"],
            env: envBlock,
          },
        },
      },
      null,
      2,
    ),
  };
}
