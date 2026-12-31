/**
 * Persistent cross-session token & cloud cost savings ledger (src/ledger.js).
 * Stored at ~/.local-delegate-mcp/stats.json (or LOCAL_DELEGATE_STATS_PATH).
 * Tracks lifetime totals, daily buckets (for charts), and recent task feed (for dashboard).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function getLedgerPath(env = process.env) {
  if (env.LOCAL_DELEGATE_STATS_PATH) return path.resolve(env.LOCAL_DELEGATE_STATS_PATH);
  return path.join(os.homedir(), ".local-delegate-mcp", "stats.json");
}

function emptyLedger() {
  return {
    since: new Date().toISOString(),
    requests: 0,
    retries503: 0,
    selfHeals: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalMs: 0,
    estimatedCloudSavingsUsd: 0,
    daily: {},
    recent: [],
  };
}

export function readLedger(ledgerPath = getLedgerPath()) {
  try {
    if (!fs.existsSync(ledgerPath)) return emptyLedger();
    const raw = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
    return {
      ...emptyLedger(),
      ...raw,
      daily: raw.daily && typeof raw.daily === "object" ? raw.daily : {},
      recent: Array.isArray(raw.recent) ? raw.recent : [],
    };
  } catch {
    return emptyLedger();
  }
}

export function recordToLedger(
  {
    promptTokens = 0,
    completionTokens = 0,
    elapsedMs = 0,
    retries503 = 0,
    selfHeal = false,
    savingsUsd = 0,
    label = "local_chat",
    model = "",
  },
  ledgerPath = getLedgerPath(),
) {
  try {
    const cur = readLedger(ledgerPath);
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);

    cur.requests += 1;
    cur.retries503 += retries503;
    if (selfHeal) cur.selfHeals = (cur.selfHeals || 0) + 1;
    cur.promptTokens += promptTokens;
    cur.completionTokens += completionTokens;
    cur.totalMs += elapsedMs;
    cur.estimatedCloudSavingsUsd = Number((cur.estimatedCloudSavingsUsd + savingsUsd).toFixed(4));
    cur.updatedAt = now.toISOString();

    if (!cur.daily[dayKey]) {
      cur.daily[dayKey] = { requests: 0, promptTokens: 0, completionTokens: 0, savingsUsd: 0 };
    }
    cur.daily[dayKey].requests += 1;
    cur.daily[dayKey].promptTokens += promptTokens;
    cur.daily[dayKey].completionTokens += completionTokens;
    cur.daily[dayKey].savingsUsd = Number((cur.daily[dayKey].savingsUsd + savingsUsd).toFixed(4));

    const tokPerSec = elapsedMs > 0 ? Number((completionTokens / (elapsedMs / 1000)).toFixed(1)) : 0;
    cur.recent.unshift({
      ts: now.toISOString(),
      label,
      model,
      promptTokens,
      completionTokens,
      elapsedMs,
      tokPerSec,
      savingsUsd: Number(savingsUsd.toFixed(4)),
    });
    if (cur.recent.length > 30) cur.recent = cur.recent.slice(0, 30);

    fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
    fs.writeFileSync(ledgerPath, JSON.stringify(cur, null, 2) + "\n", "utf8");
    return cur;
  } catch {
    return null;
  }
}
