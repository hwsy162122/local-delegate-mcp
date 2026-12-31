/**
 * Zero-dependency real-time local savings Web Dashboard (src/dashboard.js).
 * Sleek glassmorphism bento UI at http://127.0.0.1:<port> with live KPIs,
 * daily savings area+bar chart, SVG donut token split, recent task feed,
 * and one-click VRAM unload.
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
      --bg: #07090f;
      --surface: rgba(16, 22, 36, 0.72);
      --surface-solid: #101624;
      --border: rgba(148, 163, 184, 0.14);
      --border-hi: rgba(148, 163, 184, 0.26);
      --text: #f1f5f9;
      --muted: #8b9bb4;
      --cyan: #38bdf8;
      --emerald: #34d399;
      --amber: #fbbf24;
      --violet: #a78bfa;
      --rose: #fb7185;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      min-height: 100vh;
      padding: 28px 24px 48px;
      position: relative;
      overflow-x: hidden;
    }
    /* Ambient aurora mesh */
    body::before, body::after {
      content: "";
      position: fixed;
      width: 620px; height: 620px;
      border-radius: 50%;
      filter: blur(130px);
      opacity: 0.18;
      pointer-events: none;
      z-index: 0;
    }
    body::before { top: -220px; left: -140px; background: radial-gradient(circle, #38bdf8, #6366f1); }
    body::after  { bottom: -220px; right: -120px; background: radial-gradient(circle, #34d399, #8b5cf6); }

    .wrap { max-width: 1160px; margin: 0 auto; position: relative; z-index: 1; }

    header {
      display: flex; align-items: center; justify-content: space-between;
      flex-wrap: wrap; gap: 14px; margin-bottom: 24px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo {
      width: 36px; height: 36px; border-radius: 10px;
      background: linear-gradient(135deg, #38bdf8, #8b5cf6);
      display: grid; place-items: center; font-weight: 800; font-size: 16px; color: #07090f;
      box-shadow: 0 0 24px rgba(56, 189, 248, 0.35);
    }
    .brand h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.025em; }
    .brand .sub { font-size: 12px; color: var(--muted); }
    .ver {
      font-size: 11px; font-family: "JetBrains Mono", Consolas, monospace;
      background: rgba(56,189,248,0.12); color: var(--cyan);
      border: 1px solid rgba(56,189,248,0.3); padding: 2px 8px; border-radius: 999px;
      vertical-align: middle; margin-left: 6px;
    }
    .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .btn {
      background: rgba(255,255,255,0.05); color: var(--text);
      border: 1px solid var(--border); padding: 7px 14px; border-radius: 10px;
      font-size: 12.5px; font-weight: 500; cursor: pointer;
      backdrop-filter: blur(12px); transition: all 0.16s ease;
    }
    .btn:hover { background: rgba(255,255,255,0.1); border-color: var(--border-hi); transform: translateY(-1px); }
    .btn-warn { color: #fca5a5; border-color: rgba(248,113,113,0.28); }
    .btn-warn:hover { background: rgba(248,113,113,0.12); }

    .pill {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 7px 14px; border-radius: 999px; font-size: 12.5px; font-weight: 500;
      background: var(--surface); border: 1px solid var(--border);
      backdrop-filter: blur(14px);
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
    .dot.ok { background: var(--emerald); box-shadow: 0 0 12px var(--emerald); }
    .dot.err { background: var(--rose); box-shadow: 0 0 10px var(--rose); }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px 22px;
      backdrop-filter: blur(18px);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0,0,0,0.34);
    }
    .hero {
      display: grid; grid-template-columns: 1.45fr 1fr 1fr 1fr; gap: 16px; margin-bottom: 18px;
    }
    @media (max-width: 960px) { .hero { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 560px) { .hero { grid-template-columns: 1fr; } }

    .hero-main {
      background: linear-gradient(135deg, rgba(251,191,36,0.12), rgba(56,189,248,0.08) 55%, rgba(16,22,36,0.82));
      border-color: rgba(251,191,36,0.28);
    }
    .kpi-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .kpi-label { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); font-weight: 600; }
    .badge-save {
      font-size: 11px; font-weight: 700; color: var(--emerald);
      background: rgba(52,211,153,0.14); border: 1px solid rgba(52,211,153,0.3);
      padding: 2px 8px; border-radius: 999px;
    }
    .kpi-val {
      font-size: 34px; font-weight: 800; letter-spacing: -0.03em;
      font-variant-numeric: tabular-nums; line-height: 1.1;
    }
    .kpi-val.sm { font-size: 28px; }
    .kpi-sub { font-size: 12px; color: var(--muted); margin-top: 8px; font-family: "JetBrains Mono", Consolas, monospace; }
    .gold { color: var(--amber); text-shadow: 0 0 28px rgba(251,191,36,0.22); }
    .cyan { color: var(--cyan); }
    .green { color: var(--emerald); }
    .violet { color: var(--violet); }

    .bento { display: grid; grid-template-columns: 1.35fr 1fr; gap: 16px; margin-bottom: 18px; }
    @media (max-width: 880px) { .bento { grid-template-columns: 1fr; } }

    .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .card-head h2 { font-size: 14.5px; font-weight: 600; letter-spacing: -0.01em; }
    .card-head span { font-size: 12px; color: var(--muted); }

    .chart-box { width: 100%; height: 220px; }
    .donut-wrap { display: flex; align-items: center; gap: 22px; height: 220px; padding: 4px 6px; }
    .donut-meta { flex: 1; display: flex; flex-direction: column; gap: 12px; }
    .legend-row { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
    .legend-l { display: flex; align-items: center; gap: 8px; color: var(--muted); }
    .sw { width: 10px; height: 10px; border-radius: 3px; }
    .cost-compare {
      margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--border);
      display: flex; flex-direction: column; gap: 8px; font-size: 12px;
    }
    .bar-track { height: 7px; border-radius: 999px; background: rgba(255,255,255,0.06); overflow: hidden; margin-top: 4px; }

    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th {
      text-align: left; color: var(--muted); font-size: 11.5px; text-transform: uppercase;
      letter-spacing: 0.06em; font-weight: 600; padding: 10px 12px;
      border-bottom: 1px solid var(--border);
    }
    td {
      padding: 11px 12px; border-bottom: 1px solid rgba(255,255,255,0.045);
      font-family: "JetBrains Mono", Consolas, monospace; font-size: 12.5px;
    }
    tbody tr { transition: background 0.14s ease; }
    tbody tr:hover { background: rgba(255,255,255,0.035); }
    tbody tr:last-child td { border-bottom: none; }

    .tag {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
    }
    .tag-draft { background: rgba(56,189,248,0.14); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.28); }
    .tag-heal  { background: rgba(52,211,153,0.14); color: #6ee7b7; border: 1px solid rgba(52,211,153,0.28); }
    .tag-diff  { background: rgba(251,191,36,0.14); color: #fde68a; border: 1px solid rgba(251,191,36,0.28); }
    .tag-sum   { background: rgba(167,139,250,0.14); color: #ddd6fe; border: 1px solid rgba(167,139,250,0.28); }
    .tag-batch { background: rgba(251,113,133,0.14); color: #fda4af; border: 1px solid rgba(251,113,133,0.28); }
    .tag-loc   { background: rgba(99,102,241,0.18); color: #c7d2fe; border: 1px solid rgba(129,140,248,0.34); }

    .empty { color: var(--muted); font-size: 13px; padding: 36px 0; text-align: center; }
    #toast {
      position: fixed; bottom: 24px; right: 24px; background: #1e293b; color: #f8fafc;
      border: 1px solid rgba(56,189,248,0.4); padding: 10px 16px; border-radius: 10px;
      font-size: 13px; opacity: 0; transform: translateY(10px); transition: all 0.2s;
      pointer-events: none; z-index: 20;
    }
    #toast.show { opacity: 1; transform: translateY(0); }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <div class="logo">LD</div>
        <div>
          <h1>local-delegate-mcp <span class="ver">v${version}</span></h1>
          <div class="sub">Hybrid Cloud + Local LLM Token Savings Console</div>
        </div>
      </div>
      <div class="actions">
        <button class="btn" id="btn-copy">Copy Shareable Card</button>
        <button class="btn btn-warn" id="btn-unload">Unload VRAM</button>
        <div class="pill"><span class="dot" id="health-dot"></span><span id="health-text">Connecting...</span></div>
      </div>
    </header>

    <div class="hero">
      <div class="card hero-main">
        <div class="kpi-top">
          <span class="kpi-label">Est. Cloud Saved</span>
          <span class="badge-save">↓ 100% local</span>
        </div>
        <div class="kpi-val gold" id="kpi-usd">$0.0000</div>
        <div class="kpi-sub" id="kpi-since">Ref pricing: $3 in / $15 out per 1M</div>
      </div>
      <div class="card">
        <div class="kpi-top"><span class="kpi-label">Tokens Offloaded</span></div>
        <div class="kpi-val sm cyan" id="kpi-tokens">0</div>
        <div class="kpi-sub" id="kpi-inout">0 in · 0 out</div>
      </div>
      <div class="card">
        <div class="kpi-top"><span class="kpi-label">Avg Local Speed</span></div>
        <div class="kpi-val sm green" id="kpi-tps">0.0 tok/s</div>
        <div class="kpi-sub" id="kpi-model">model: —</div>
      </div>
      <div class="card">
        <div class="kpi-top"><span class="kpi-label">Offloaded Tasks</span></div>
        <div class="kpi-val sm violet" id="kpi-reqs">0</div>
        <div class="kpi-sub" id="kpi-heals">self-heals: 0 · 503 retries: 0</div>
      </div>
    </div>

    <div class="bento">
      <div class="card">
        <div class="card-head">
          <h2>Daily Cloud Savings (USD)</h2>
          <span id="chart-sub">Last 10 active days</span>
        </div>
        <div class="chart-box" id="chart-box"></div>
      </div>
      <div class="card">
        <div class="card-head">
          <h2>Token Distribution &amp; Cost</h2>
          <span>Output = 5× cloud rate</span>
        </div>
        <div id="split-box"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>Recent Local Offloads</h2>
        <span>Live feed · auto-refresh 5s</span>
      </div>
      <div id="recent-wrap"></div>
    </div>
  </div>
  <div id="toast">Copied!</div>

  <script>
    let latestPayload = null;
    const fmtNum = (n) => Number(n || 0).toLocaleString();

    function showToast(msg) {
      const t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.add("show");
      setTimeout(() => t.classList.remove("show"), 2000);
    }

    function tagClass(label) {
      if (!label) return "tag-draft";
      if (label.includes("heal")) return "tag-heal";
      if (label.includes("diff")) return "tag-diff";
      if (label.includes("sum")) return "tag-sum";
      if (label.includes("batch")) return "tag-batch";
      if (label.includes("locate")) return "tag-loc";
      return "tag-draft";
    }

    function renderBarChart(daily) {
      const box = document.getElementById("chart-box");
      const keys = Object.keys(daily || {}).sort().slice(-10);
      if (!keys.length) {
        box.innerHTML = '<div class="empty">No daily data yet — run a local task or <code>bench</code> to populate!</div>';
        return;
      }
      const vals = keys.map((k) => daily[k].savingsUsd || 0);
      const maxV = Math.max(0.001, ...vals) * 1.15;
      const W = 580, H = 210, padL = 22, padR = 14, padB = 30, padT = 26;
      const innerW = W - padL - padR;
      const innerH = H - padB - padT;
      const step = innerW / keys.length;
      const bw = Math.min(38, step * 0.56);

      // Subtle horizontal gridlines
      const grids = [0, 0.33, 0.66, 1].map((f) => {
        const y = (padT + innerH * (1 - f)).toFixed(1);
        return \`<line x1="\${padL}" y1="\${y}" x2="\${W - padR}" y2="\${y}" stroke="rgba(148,163,184,0.1)" stroke-dasharray="3 4"/>\`;
      }).join("");

      const pts = [];
      const bars = keys.map((k, i) => {
        const v = vals[i];
        const bh = Math.max(5, (innerH * v) / maxV);
        const cx = padL + i * step + step / 2;
        const x = cx - bw / 2;
        const y = padT + innerH - bh;
        pts.push([cx, y]);
        return \`<g>
          <rect x="\${x.toFixed(1)}" y="\${y.toFixed(1)}" width="\${bw.toFixed(1)}" height="\${bh.toFixed(1)}" rx="7" fill="url(#barG)"/>
          <circle cx="\${cx.toFixed(1)}" cy="\${y.toFixed(1)}" r="3.2" fill="#e0f2fe"/>
          <text x="\${cx.toFixed(1)}" y="\${(y - 9).toFixed(1)}" text-anchor="middle" fill="#fbbf24" font-size="10.5" font-weight="600" font-family="Consolas">$\${v.toFixed(2)}</text>
          <text x="\${cx.toFixed(1)}" y="\${H - 8}" text-anchor="middle" fill="#8b9bb4" font-size="10.5" font-family="Consolas">\${k.slice(5)}</text>
        </g>\`;
      }).join("");

      const linePath = pts.length > 1
        ? \`<polyline fill="none" stroke="rgba(56,189,248,0.55)" stroke-width="2" points="\${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>\`
        : "";

      box.innerHTML = \`<svg viewBox="0 0 \${W} \${H}" width="100%" height="100%">
        <defs>
          <linearGradient id="barG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#6366f1" stop-opacity="0.28"/>
          </linearGradient>
        </defs>
        \${grids}
        \${linePath}
        \${bars}
      </svg>\`;
    }

    function renderSplitChart(inTok, outTok, savedUsd) {
      const box = document.getElementById("split-box");
      const total = inTok + outTok;
      if (!total) {
        box.innerHTML = '<div class="empty">Waiting for token activity...</div>';
        return;
      }
      const inPct = Math.round((inTok / total) * 100);
      const outPct = 100 - inPct;
      const r = 56, C = 2 * Math.PI * r;
      const outLen = (outPct / 100) * C;
      const inLen = C - outLen;

      box.innerHTML = \`<div class="donut-wrap">
        <svg viewBox="0 0 150 150" width="146" height="146" style="flex-shrink:0">
          <circle cx="75" cy="75" r="\${r}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="15"/>
          <circle cx="75" cy="75" r="\${r}" fill="none" stroke="#38bdf8" stroke-width="15"
            stroke-dasharray="\${inLen.toFixed(1)} \${C.toFixed(1)}" transform="rotate(-90 75 75)" stroke-linecap="round"/>
          <circle cx="75" cy="75" r="\${r}" fill="none" stroke="#34d399" stroke-width="15"
            stroke-dasharray="\${outLen.toFixed(1)} \${C.toFixed(1)}" stroke-dashoffset="-\${inLen.toFixed(1)}"
            transform="rotate(-90 75 75)" stroke-linecap="round"/>
          <text x="75" y="72" text-anchor="middle" fill="#f1f5f9" font-size="18" font-weight="800">\${outPct}%</text>
          <text x="75" y="90" text-anchor="middle" fill="#8b9bb4" font-size="10">OUTPUT</text>
        </svg>
        <div class="donut-meta">
          <div class="legend-row">
            <span class="legend-l"><span class="sw" style="background:#38bdf8"></span>Input Tokens</span>
            <span style="font-family:Consolas;font-weight:600">\${fmtNum(inTok)} (\${inPct}%)</span>
          </div>
          <div class="legend-row">
            <span class="legend-l"><span class="sw" style="background:#34d399"></span>Output Tokens</span>
            <span style="font-family:Consolas;font-weight:600">\${fmtNum(outTok)} (\${outPct}%)</span>
          </div>
          <div class="cost-compare">
            <div>
              <div style="display:flex;justify-content:space-between;color:#8b9bb4"><span>Cloud-Only Est.</span><span style="color:#fda4af;font-family:Consolas">$\${Number(savedUsd || 0).toFixed(4)}</span></div>
              <div class="bar-track"><div style="width:100%;height:100%;background:linear-gradient(90deg,#fb7185,#f43f5e)"></div></div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;color:#8b9bb4"><span>Local Offload Cost</span><span style="color:#34d399;font-family:Consolas">$0.0000</span></div>
              <div class="bar-track"><div style="width:3%;height:100%;background:#34d399"></div></div>
            </div>
          </div>
        </div>
      </div>\`;
    }

    function renderRecent(list) {
      const wrap = document.getElementById("recent-wrap");
      if (!list || !list.length) {
        wrap.innerHTML = '<div class="empty">No recent tasks recorded yet.</div>';
        return;
      }
      const rows = list.slice(0, 12).map((r) => \`<tr>
        <td style="color:#94a3b8">\${(r.ts || "").replace("T", " ").slice(0, 19)}</td>
        <td><span class="tag \${tagClass(r.label)}">\${r.label || "local_chat"}</span></td>
        <td>\${fmtNum(r.promptTokens)} <span style="color:#475569">/</span> \${fmtNum(r.completionTokens)}</td>
        <td style="color:#34d399;font-weight:600">\${r.tokPerSec || 0} tok/s</td>
        <td style="color:#fbbf24;font-weight:600">\$\${Number(r.savingsUsd || 0).toFixed(4)}</td>
      </tr>\`).join("");
      wrap.innerHTML = \`<table><thead><tr><th>Time (UTC)</th><th>Tool / Task</th><th>In / Out Tokens</th><th>Throughput</th><th>Est. Saved</th></tr></thead><tbody>\${rows}</tbody></table>\`;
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
        document.getElementById("kpi-inout").textContent = \`\${fmtNum(l.promptTokens)} in · \${fmtNum(l.completionTokens)} out\`;
        document.getElementById("kpi-tps").textContent = \`\${avgTps} tok/s\`;
        document.getElementById("kpi-model").textContent = \`\${data.config.model} (\${data.config.preset})\`;
        document.getElementById("kpi-reqs").textContent = fmtNum(l.requests);
        document.getElementById("kpi-heals").textContent = \`self-heals: \${l.selfHeals || 0} · 503 retries: \${l.retries503 || 0}\`;

        const dot = document.getElementById("health-dot");
        const htxt = document.getElementById("health-text");
        if (data.health && data.health.reachable) {
          dot.className = "dot ok";
          const ctx = data.health.data?.max_context ? \` · \${Math.round(data.health.data.max_context / 1024)}K ctx\` : "";
          htxt.textContent = \`ONLINE · \${data.config.model}\${ctx}\`;
        } else {
          dot.className = "dot err";
          htxt.textContent = \`OFFLINE (\${data.config.baseUrl})\`;
        }

        renderBarChart(l.daily);
        renderSplitChart(l.promptTokens || 0, l.completionTokens || 0, l.estimatedCloudSavingsUsd || 0);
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
      showToast("Copied Markdown savings card!");
    });

    document.getElementById("btn-unload").addEventListener("click", async () => {
      try {
        const res = await fetch("/api/unload", { method: "POST" });
        const json = await res.json();
        showToast(json.ok ? "VRAM unloaded cleanly!" : "Unload unavailable on this backend");
        refresh();
      } catch {
        showToast("Failed to reach unload endpoint");
      }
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
      if (urlPath === "/api/unload" && req.method === "POST") {
        const result = await client.unload();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(result));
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
