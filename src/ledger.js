/**
 * Persistent cross-session token & cloud cost savings ledger (src/ledger.js).
 * Stored at ~/.local-delegate-mcp/stats.json (or LOCAL_DELEGATE_STATS_PATH).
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
    promptTokens: 0,
    completionTokens: 0,
    totalMs: 0,
    estimatedCloudSavingsUsd: 0,
  };
}

export function readLedger(ledgerPath = getLedgerPath()) {
  try {
    if (!fs.existsSync(ledgerPath)) return emptyLedger();
    const raw = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
    return { ...emptyLedger(), ...raw };
  } catch {
    return emptyLedger();
  }
}

export function recordToLedger(
  { promptTokens = 0, completionTokens = 0, elapsedMs = 0, retries503 = 0, savingsUsd = 0 },
  ledgerPath = getLedgerPath(),
) {
  try {
    const cur = readLedger(ledgerPath);
    cur.requests += 1;
    cur.retries503 += retries503;
    cur.promptTokens += promptTokens;
    cur.completionTokens += completionTokens;
    cur.totalMs += elapsedMs;
    cur.estimatedCloudSavingsUsd = Number((cur.estimatedCloudSavingsUsd + savingsUsd).toFixed(4));
    cur.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
    fs.writeFileSync(ledgerPath, JSON.stringify(cur, null, 2) + "\n", "utf8");
    return cur;
  } catch {
    return null;
  }
}
