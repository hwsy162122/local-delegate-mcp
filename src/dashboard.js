/**
 * Zero-dependency real-time local savings Web Dashboard (src/dashboard.js).
 * Serves a sleek dark-mode UI at http://127.0.0.1:<port> with live stats,
 * daily savings bar chart, recent local task log, and local LLM health status.
 */

import http from "node:http";
import { readLedger, getLedgerPath } from "./ledger.js";

function renderHtml(version) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>local-delegate-mcp · Savings Dashboard</title>
  <style>
    :root {
      --bg: #0b0f17;
      --card: #121826;
      --border: #222c40;
      --text: #e6edf7;
      --muted: #8b9bb4;
      --accent: #38bdf8;
      --green: #34d399;
      --gold: #fbbf24;
      --purple: #a78bfa;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: radial-gradient(circle at top right, #162036 0%, var(--bg) 55%);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      min-height: 100vh;
      padding: 28px 24px 48px;
    }
    .wrap { max-width: 1120px; margin: 0 auto; }
    header {
      display: flex; align-items: center; justify-content: space-between;
      flex-wrap: wrap; gap: 14px; margin-bottom: 24px;
    }
    .title { display: flex; align-items: center; gap: 12px; }
    .title h1 { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .ver {
      font-size: 12px; font-family: Consolas, monospace;
      background: rgba(56,189,248,0.14); color: var(--accent);
      border: 1px solid rgba(56,189,248,0.32); padding: 2px 8px; border-radius: 999px;
    }
    .pill {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 6px 14px; border-radius: 999px; font-size: 13px;
      background: var(--card); border: 1px solid var(--border);
    }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); }
    .dot.ok { background: var(--green); box-shadow: 0 0 10px var(--green); }
    .dot.err { background: #f87171; }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px; margin-bottom: 20px;
    }
    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 14px; padding: 18px 20px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.28);
    }
    .kpi-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 8px; }
    .kpi-val { font-size: 30px; font-weight: 800; letter-spacing: -0.02em; }
    .kpi-sub { font-size: 12px; color: var(--muted); margin-top: 6px; font-family: Consolas, monospace; }
    .gold { color: var(--gold); }
    .green { color: var(--green); }
    .accent { color: var(--accent); }
    .purple { color: var(--purple); }
    .two-col { display: grid; grid-template-columns: 1.15fr 1fr; gap: 16px; margin-bottom: 20px; }
    @media (max-width: 860px) { .two-col { grid-template-columns: 1fr; } }
    .card h2 { font-size: 15px; font-weight: 600; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; }
    .chart-box { width: 100%; height: 210px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align: left; color: var(--muted); font-weight: 600; padding: 8px 10px; border-bottom: 1px solid var(--border); }
    td { padding: 9px 10px; border-bottom: 1px solid rgba(255,255,255,0.05); font-family: Consolas, monospace; }
    .tag {
      display: inline-block; padding: 2px 7px; border-radius: 6px; font-size: 11px;
      background: rgba(167,139,250,0.14); color: var(--purple);
    }
    .btn {
      background: #1d273b; color: var(--text); border: 1px solid var(--border);
      padding: 6px 12px; border-radius: 8px; font-size: 12px; cursor: pointer;
    }
    .btn:hover { background: #263450; }
    .empty { color: var(--muted); font-size: 13px; padding: 28px 0; text-align: center; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="title">
        <h1>local-delegate-mcp</h1>
        <span class="ver">v${version}</span>
      </div>
      <div style="display:flex;gap:10px;align-items:center;">
        <button class="btn" id="btn-copy">Copy Markdown Card</button>
        <div class="pill"><span class="dot" id="health-dot"></span><span id="health-text">Checking local LLM...</span></div>
      </div>
    </header>

    <div class="grid">
      <div class="card">
        <div class="kpi-label">Est. Cloud Saved</div>
        <div class="kpi-val gold" id="kpi-usd">$0.0000</div>
        <div class="kpi-sub" id="kpi-since">Lifetime ledger</div>
      </div>
      <div class="card">
        <div class="kpi-label">Local Tokens Offloaded</div>
        <div class="kpi-val accent" id="kpi-tokens">0</div>
        <div class="kpi-sub" id="kpi-inout">0 in / 0 out</div>
      </div>
      <div class="card">
        <div class="kpi-label">Avg Output Speed</div>
        <div class="kpi-val green" id="kpi-tps">0.0 tok/s</div>
        <div class="kpi-sub" id="kpi-model">model: —</div>
      </div>
      <div class="card">
        <div class="kpi-label">Offloaded Requests</div>
        <div class="kpi-val purple" id="kpi-reqs">0</div>
        <div class="kpi-sub" id="kpi-heals">self-heals: 0 · 503 retries: 0</div>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <h2>Daily Cloud Savings (USD) <span style="font-size:12px;color:var(--muted)" id="chart-sub">Last 10 days</span></h2>
        <div class="chart-box" id="chart-box"></div>
      </div>
      <div class="card">
        <h2>Token Split (Input vs Output)</h2>
        <div class="chart-box" id="split-box"></div>
      </div>
    </div>

    <div class="card">
      <h2>Recent Local Offloads <span style="font-size:12px;color:var(--muted)">Auto-refreshes every 5s</span></h2>
      <div id="recent-wrap"></div>
    </div>
  </div>

  <script>
    let latestPayload = null;

    function fmtNum(n) { return Number(n || 0).toLocaleString(); }

    function renderBarChart(daily) {
      const box = document.getElementById("chart-box");
      const keys = Object.keys(daily || {}).sort().slice(-10);
      if (!keys.length) {
        box.innerHTML = '<div class="empty">No daily data yet — run a local task or bench to populate!</div>';
        return;
      }
      const vals = keys.map(k => daily[k].savingsUsd || 0);
      const maxV = Math.max(0.001, ...vals);
      const W = 520, H = 195, padL = 12, padB = 28, padT = 22;
      const bw = Math.min(44, (W - padL * 2) / keys.length - 10);
      const step = (W - padL * 2) / keys.length;
      const bars = keys.map((k, i) => {
        const v = vals[i];
        const bh = Math.max(4, ((H - padB - padT) * v) / maxV);
        const x = padL + i * step + (step - bw) / 2;
        const y = H - padB - bh;
        return \`<g>
          <rect x="\${x.toFixed(1)}" y="\${y.toFixed(1)}" width="\${bw.toFixed(1)}" height="\${bh.toFixed(1)}" rx="5" fill="url(#barGrad)"/>
          <text x="\${(x + bw/2).toFixed(1)}" y="\${(y - 6).toFixed(1)}" text-anchor="middle" fill="#fbbf24" font-size="10" font-family="Consolas">$\${v.toFixed(3)}</text>
          <text x="\${(x + bw/2).toFixed(1)}" y="\${H - 8}" text-anchor="middle" fill="#8b9bb4" font-size="10" font-family="Consolas">\${k.slice(5)}</text>
        </g>\`;
      }).join("");
      box.innerHTML = \`<svg viewBox="0 0 \${W} \${H}" width="100%" height="100%">
        <defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs>
        \${bars}
      </svg>\`;
    }

    function renderSplitChart(inTok, outTok) {
      const box = document.getElementById("split-box");
      const total = inTok + outTok;
      if (!total) {
        box.innerHTML = '<div class="empty">Waiting for token activity...</div>';
        return;
      }
      const inPct = Math.round((inTok / total) * 100);
      const outPct = 100 - inPct;
      box.innerHTML = \`<div style="padding:18px 8px;">
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px;">
          <span style="color:#38bdf8;">Input: \${fmtNum(inTok)} (\${inPct}%)</span>
          <span style="color:#34d399;">Output: \${fmtNum(outTok)} (\${outPct}%)</span>
        </div>
        <div style="height:26px;border-radius:999px;overflow:hidden;display:flex;background:#1c2538;">
          <div style="width:\${inPct}%;background:#38bdf8;"></div>
          <div style="width:\${outPct}%;background:#34d399;"></div>
        </div>
        <div style="margin-top:20px;font-size:12px;color:#8b9bb4;line-height:1.7;">
          <div>• Output tokens are <b>5× more expensive</b> on frontier cloud APIs (\$15/1M vs \$3/1M).</div>
          <div>• Writing drafts directly to disk via <code>local_draft_file</code> eliminates cloud output billing.</div>
        </div>
      </div>\`;
    }

    function renderRecent(list) {
      const wrap = document.getElementById("recent-wrap");
      if (!list || !list.length) {
        wrap.innerHTML = '<div class="empty">No recent tasks recorded yet.</div>';
        return;
      }
      const rows = list.slice(0, 12).map(r => \`<tr>
        <td>\${(r.ts || "").replace("T", " ").slice(0, 19)}</td>
        <td><span class="tag">\${r.label || "local_chat"}</span></td>
        <td>\${fmtNum(r.promptTokens)} / \${fmtNum(r.completionTokens)}</td>
        <td style="color:#34d399">\${r.tokPerSec || 0} tok/s</td>
        <td style="color:#fbbf24">\$\${Number(r.savingsUsd || 0).toFixed(4)}</td>
      </tr>\`).join("");
      wrap.innerHTML = \`<table><thead><tr><th>Time (UTC)</th><th>Task</th><th>In / Out Tokens</th><th>Speed</th><th>Est. Saved</th></tr></thead><tbody>\${rows}</tbody></table>\`;
    }

    async function refresh() {
      try {
        const res = await fetch("/api/stats");
        const data = await res.json();
        latestPayload = data;
        const l = data.ledger;
        const totalTok = (l.promptTokens || 0) + (l.completionTokens || 0);
        const avgTps = l.totalMs > 0 ? (l.completionTokens / (l.totalMs / 1000)).toFixed(1) : "0.0";

        document.getElementById("kpi-usd").textContent = "$" + Number(l.estimatedCloudSavingsUsd || 0).toFixed(4);
        document.getElementById("kpi-tokens").textContent = fmtNum(totalTok);
        document.getElementById("kpi-inout").textContent = \`\${fmtNum(l.promptTokens)} in / \${fmtNum(l.completionTokens)} out\`;
        document.getElementById("kpi-tps").textContent = \`\${avgTps} tok/s\`;
        document.getElementById("kpi-model").textContent = \`model: \${data.config.model} (\${data.config.preset})\`;
        document.getElementById("kpi-reqs").textContent = fmtNum(l.requests);
        document.getElementById("kpi-heals").textContent = \`self-heals: \${l.selfHeals || 0} · 503 retries: \${l.retries503 || 0}\`;

        const dot = document.getElementById("health-dot");
        const htxt = document.getElementById("health-text");
        if (data.health && data.health.reachable) {
          dot.className = "dot ok";
          const ctx = data.health.data?.max_context ? \` · \${Math.round(data.health.data.max_context/1024)}K ctx\` : "";
          htxt.textContent = \`ONLINE · \${data.config.model}\${ctx}\`;
        } else {
          dot.className = "dot err";
          htxt.textContent = \`OFFLINE (\${data.config.baseUrl})\`;
        }

        renderBarChart(l.daily);
        renderSplitChart(l.promptTokens || 0, l.completionTokens || 0);
        renderRecent(l.recent);
      } catch (e) {
        console.error(e);
      }
    }

    document.getElementById("btn-copy").addEventListener("click", async () => {
      if (!latestPayload) return;
      const l = latestPayload.ledger;
      const tot = (l.promptTokens || 0) + (l.completionTokens || 0);
      const md = \`**local-delegate-mcp** saved **$\${Number(l.estimatedCloudSavingsUsd || 0).toFixed(4)} USD** across **\${l.requests} local tasks** (\${fmtNum(tot)} tokens offloaded to \${latestPayload.config.model}).\`;
      try { await navigator.clipboard.writeText(md); } catch {}
      const btn = document.getElementById("btn-copy");
      btn.textContent = "Copied!";
      setTimeout(() => (btn.textContent = "Copy Markdown Card"), 1500);
    });

    refresh();
    setInterval(refresh, 5000);
  </script>
</body>
</html>`;
}

export function startDashboardServer(client, { port = 4199, version = "0.4.0" } = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath === "/api/stats") {
        const lp = client.config.ledgerPath || getLedgerPath();
        const [ledger, health] = [readLedger(lp), await client.health()];
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(
          JSON.stringify({
            ledger,
            health,
            config: {
              preset: client.config.preset,
              baseUrl: client.config.baseUrl,
              model: client.config.model,
            },
          }),
        );
        return;
      }
      if (urlPath === "/" || urlPath === "/index.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderHtml(version));
        return;
      }
      res.writeHead(404);
      res.end("Not Found");
    });

    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}
