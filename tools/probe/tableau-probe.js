// Probe #2 (branch probe-hoam only): can a plain HTTP client (what a phone script does) read
// the HOAM Cost Breakdown numbers from Tableau Public? (1) the .csv download links, (2) the
// session the page itself uses, decoded, (3) choosing a metro (Austin) in that session.
const fs = require("fs");
const out = [];
const log = (s) => { out.push(s); console.log(s); };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const H = "https://public.tableau.com";
// a tiny cookie jar, as a phone's web stack would keep (Tableau routes a session by cookie)
const JAR = {};
let GSH = null; // Tableau's sticky-routing header: later calls must reach the same server
const _fetch = global.fetch;
global.fetch = async (u, o) => {
  o = o || {}; o.headers = Object.assign({}, o.headers || {});
  const ck = Object.entries(JAR).map(([k, v]) => k + "=" + v).join("; ");
  if (ck) o.headers.Cookie = ck;
  if (GSH && /\/vizql\//.test(u) && !/startSession/.test(u)) o.headers["global-session-header"] = GSH;
  const r = await _fetch(u, o);
  if (/startSession/.test(u) && r.headers.get("global-session-header")) GSH = r.headers.get("global-session-header");
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  sc.forEach((c) => { const kv = c.split(";")[0]; const i = kv.indexOf("="); if (i > 0) JAR[kv.slice(0, i).trim()] = kv.slice(i + 1); });
  return r;
};
const peek = (s, n) => String(s).slice(0, n || 600).replace(/\s+/g, " ");

async function csvTries() {
  log("## 1. CSV download links");
  const austin = encodeURIComponent("Austin-Round Rock-San Marcos, TX");
  const urls = [
    "/views/HOAMNationalView/Affordability.csv",
    "/views/HOAMNationalView/CostBreakdown.csv",
    "/views/HOAMNationalView/CostBreakdown.csv?:showVizHome=no",
    "/views/HOAMNationalView/NationalCostDecompWS.csv",
    "/views/HOAMMetroView/CostBreakdown.csv",
    "/views/HOAMMetroView/MetroCostDecomp.csv",
    "/views/HOAMMetroView/CostBreakdown.csv?CBSA_Name=" + austin,
    "/views/HOAMMetroView/CostBreakdown.csv?CBSA%20Name=" + austin,
    "/views/HOAMMetroView/CostBreakdown.csv?Metro=" + austin,
    "/views/HOAMNationalView/CostBreakdown.png",
  ];
  for (const u of urls) {
    try {
      const r = await fetch(H + u, { headers: { "User-Agent": UA }, redirect: "follow" });
      const ct = r.headers.get("content-type") || "";
      const b = Buffer.from(await r.arrayBuffer());
      log("- `" + u + "` → " + r.status + " " + ct + " " + b.length + "B" + (/image/.test(ct) ? "" : "\n  " + peek(b.toString("utf8"), 500)));
    } catch (e) { log("- `" + u + "` → error " + e.message); }
  }
}

// ---- Tableau session (the TableauScraper approach) ----
function splitResp(txt) {
  const parts = []; let i = 0;
  while (i < txt.length) { const j = txt.indexOf(";", i); if (j < 0) break; const n = parseInt(txt.slice(i, j), 10); if (!(n > 0)) break; parts.push(txt.slice(j + 1, j + 1 + n)); i = j + 1 + n; }
  return parts.map((p) => { try { return JSON.parse(p); } catch (e) { return null; } });
}
function dict(segs) {
  const D = {};
  Object.values(segs || {}).forEach((seg) => (seg.dataColumns || []).forEach((c) => { (D[c.dataType] = D[c.dataType] || []).push(...c.dataValues); }));
  return D;
}
function findAll(o, key, acc, path) {
  acc = acc || []; path = path || "";
  if (o && typeof o === "object") for (const k of Object.keys(o)) { if (k === key) acc.push({ path: path + "." + k, v: o[k] }); findAll(o[k], key, acc, path + "." + k); }
  return acc;
}
function decodeWs(D, pcd) {
  const cols = pcd.vizDataColumns.filter((c) => c.fieldCaption);
  const res = {};
  cols.forEach((c) => {
    const pi = c.paneIndices[0], ci = c.columnIndices[0];
    const pc = pcd.paneColumnsList[pi].vizPaneColumns[ci];
    const t = c.dataType;
    const vals = (pc.valueIndices || []).map((ix) => (ix < 0 ? null : (D[t] || [])[ix]));
    const al = (pc.aliasIndices || []).map((ix) => (ix < 0 ? (D.cstring || [])[-ix - 1] : (D[t] || [])[ix]));
    res[c.fieldCaption + " [" + t + "]"] = vals.length ? vals : al;
  });
  return res;
}
function showWorksheets(D, data, label) {
  const holders = findAll(data, "paneColumnsData");
  log("worksheets with data in " + label + ": " + holders.length);
  holders.forEach((h) => {
    const name = (h.path.match(/presModelMap\.([^.]+)\.presModelHolder/) || [])[1] || h.path.slice(0, 120);
    try {
      const W = decodeWs(D, h.v);
      const keys = Object.keys(W);
      const n = Math.max(0, ...keys.map((k) => W[k].length));
      log("\n### worksheet: " + name + " (" + n + " rows)\nfields: " + keys.join(" | "));
      const rows = [];
      for (let i = 0; i < n; i++) rows.push(keys.map((k) => W[k][i]).join(" | "));
      log("```\n" + rows.slice(0, 6).join("\n") + (n > 12 ? "\n…\n" : "\n") + rows.slice(Math.max(6, n - 6)).join("\n") + "\n```");
    } catch (e) { log("decode failed for " + name + ": " + e.message); }
  });
}
async function session(wb, view) {
  // newer Tableau Public: the page shell no longer carries the config; the viewer asks for it
  const u = H + "/vizql/w/" + wb + "/v/" + view + "/startSession/viewing?:embed=y&:showVizHome=n&:tabs=y&:toolbar=bottom&:device=default&navType=0&navSrc=Opt";
  await fetch(H + "/views/" + wb + "/" + view + "?:embed=y&:showVizHome=n", { headers: { "User-Agent": UA } }).catch(() => {});
  const r = await fetch(u, { method: "POST", headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: "" });
  const t0 = await r.text();
  let cfg = null; try { cfg = JSON.parse(t0); } catch (e) {}
  if (!cfg || !cfg.sessionid) { log("startSession " + r.status + " " + t0.length + "B: " + peek(t0, 400) + (cfg ? " keys: " + Object.keys(cfg).join(",") : "")); return null; }
  log("startSession " + r.status + ": vizql_root " + cfg.vizql_root + " sheetId " + cfg.sheetId + " sessionid " + cfg.sessionid + " cookies " + Object.keys(JAR).join(",") + " routing " + (GSH ? "yes" : "no"));
  const root = H + cfg.vizql_root, sid = cfg.sessionid;
  const fd = new FormData();
  fd.append("sheet_id", cfg.sheetId);
  fd.append("showParams", JSON.stringify({ checkpoint: false, refresh: false, refreshUnmodified: false, unknownParams: "" }));
  fd.append("clientDimension", JSON.stringify({ w: 1000, h: 800 }));
  fd.append("worksheetPortSize", JSON.stringify({ w: 1000, h: 773 }));
  fd.append("dashboardPortSize", JSON.stringify({ w: 1000, h: 773 }));
  fd.append("renderMapsClientSide", "true"); fd.append("isBrowserRendering", "true"); fd.append("browserRenderingThreshold", "100");
  fd.append("formatDataValueLocally", "false"); fd.append("navType", "Nav"); fd.append("navSrc", "Top"); fd.append("devicePixelRatio", "2"); fd.append("clientRenderPixelLimit", "25000000");
  fd.append("allowAutogenWorksheetPhoneLayouts", "false"); fd.append("sheetName", cfg.sheetId); fd.append("stickySessionKey", JSON.stringify({}));
  const b = await fetch(root + "/bootstrapSession/sessions/" + sid, { method: "POST", body: fd, headers: { "User-Agent": UA, Accept: "text/javascript" } });
  const txt = await b.text();
  if (b.status !== 200) log("bootstrap headers: " + JSON.stringify(Object.fromEntries(b.headers)).slice(0, 600));
  log("\n## " + wb + "/" + view + ": start " + r.status + ", sheetId " + cfg.sheetId + ", bootstrap " + b.status + " " + txt.length + "B");
  const [info, data] = splitResp(txt);
  if (!info) { log("could not parse bootstrap: " + peek(txt, 400)); return null; }
  return { root, sid, cfg, info, data };
}
async function cmd(S, name, fields) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, typeof v === "string" ? v : JSON.stringify(v)));
  const r = await fetch(S.root + "/sessions/" + S.sid + "/commands/tabdoc/" + name, { method: "POST", body: fd, headers: { "User-Agent": UA, Accept: "text/javascript", "X-Requested-With": "XMLHttpRequest" } });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  return { status: r.status, text: t, json: j };
}
function controls(S) {
  const qf = findAll(S.info, "quickFilterDisplay").concat(findAll(S.info, "quickFilter"));
  const params = findAll(S.info, "parameterName").map((p) => p.v);
  const fields = new Set();
  findAll(S.info, "fieldCaption").forEach((f) => fields.add(f.v));
  const gfn = new Set(); findAll(S.info, "globalFieldName").forEach((f) => gfn.add(f.v));
  const pcs = findAll(S.info, "parameterControl").map((p) => JSON.stringify(p.v).slice(0, 400));
  log("filters (quickFilter): " + qf.length + " · globalFieldNames: " + Array.from(gfn).slice(0, 40).join(" ; "));
  log("parameter names: " + Array.from(new Set(params)).slice(0, 30).join(" ; "));
  log("parameter controls: " + (pcs.slice(0, 5).join("\n") || "none"));
  const sheets = findAll(S.info, "sheetName").map((s) => s.v);
  log("sheets mentioned: " + Array.from(new Set(sheets)).join(" ; "));
  return { gfn: Array.from(gfn) };
}

function segsOf(o) {
  const all = {};
  findAll(o, "dataSegments").forEach((f) => Object.entries(f.v || {}).forEach(([k, seg]) => { all[k] = seg; }));
  return all;
}
function dictFrom(segMaps) {
  const merged = {};
  segMaps.forEach((m) => Object.entries(m).forEach(([k, v]) => { merged[k] = v; }));
  const keys = Object.keys(merged).sort((a, b) => +a - +b);
  const D = {};
  keys.forEach((k) => (merged[k].dataColumns || []).forEach((c) => { (D[c.dataType] = D[c.dataType] || []).push(...c.dataValues); }));
  return { D, keys };
}
function table(D, pcd) {
  const W = decodeWs(D, pcd);
  const pick = (re) => Object.keys(W).find((k) => re.test(k));
  const K = { pi: pick(/Pni Mo/), tax: pick(/Proptax Mo/), ins: pick(/Homeinsyr Mo/), pmi: pick(/PMI old mo/), tot: pick(/Totalcost Mo/), m: pick(/^MONTH\(Month\)/), cb: pick(/Cbsaname/) };
  return { W, K };
}
function check(D, pcd, label) {
  try {
    const { W, K } = table(D, pcd);
    const n = (W[K.tot] || []).length;
    let ok = 0, tried = 0;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const p = [K.pi, K.tax, K.ins, K.pmi].map((k) => +W[k][i]), t = +W[K.tot][i];
      if (p.every(isFinite) && t > 0) { tried++; if (Math.abs(p.reduce((a, b) => a + b, 0) / t - 1) < 0.01) ok++; }
      rows.push([String(W[K.m][i]).slice(0, 7), W[K.cb] ? W[K.cb][i] : "", ...[K.pi, K.tax, K.ins, K.pmi, K.tot].map((k) => Math.round(+W[k][i] * 100) / 100)].join(" | "));
    }
    log("- " + label + ": " + n + " rows, pieces add up to the total in " + ok + "/" + tried);
    return { ok, tried, rows };
  } catch (e) { log("- " + label + ": " + e.message); return { ok: 0, tried: 1, rows: [] }; }
}
function best(segSets, pcd, name) {
  let top = null;
  segSets.forEach(([label, maps]) => {
    const { D, keys } = dictFrom(maps);
    const r = check(D, pcd, name + " · dictionary " + label + " (segments " + keys.join(",") + ")");
    if (!top || r.ok / Math.max(1, r.tried) > top.ok / Math.max(1, top.tried)) top = Object.assign(r, { label });
  });
  if (top && top.rows.length) log("best (" + top.label + "), newest and oldest rows: month | metro | P&I | tax | ins | PMI | total\n```\n" + top.rows.slice(0, 4).join("\n") + "\n…\n" + top.rows.slice(-2).join("\n") + "\n```");
  return top;
}
function filtersIn(o) {
  const fs_ = [];
  findAll(o, "categoricalFilter").forEach((f) => {
    const v = f.v || {};
    const dom = findAll(v, "label").map((x) => x.v).filter((x) => typeof x === "string");
    fs_.push({ fn: v.fn, caption: v.fieldCaption || v.caption, n: dom.length, sample: dom.slice(0, 4), austin: dom.filter((d) => /^Austin/.test(d)), sel: findAll(v, "isSelected").length });
  });
  return fs_;
}

(async () => {
  await csvTries();
  log("\n## 2. The page's own Tableau session");
  for (const wb of ["HOAMNationalView", "HOAMMetroView"]) {
    try {
      const S = await session(wb, "Affordability");
      if (!S) continue;
      const boot = segsOf(S.data);
      const G = await cmd(S, "goto-sheet", { sheet: "Cost Breakdown" });
      log("goto-sheet Cost Breakdown → " + G.status + " " + G.text.length + "B");
      if (!G.json) { log(peek(G.text, 300)); continue; }
      const go = segsOf(G.json);
      const pcd = findAll(G.json, "paneColumnsData").map((x) => x.v).find((v) => (v.vizDataColumns || []).some((c) => /Pni Mo/.test(c.fieldCaption || "")));
      if (!pcd) { log("no Cost Breakdown worksheet data"); continue; }
      const top = best([["bootstrap+goto", [boot, go]], ["goto only", [go]], ["bootstrap only", [boot]]], pcd, wb);
      if (wb === "HOAMMetroView") {
        log("\n## 3. Picking Austin in the metro session");
        const F = filtersIn(G.json).concat(filtersIn(S.info || {}));
        F.forEach((f) => log("- filter `" + f.fn + "` (" + f.caption + "): " + f.n + " values, e.g. " + f.sample.join(" ; ") + (f.austin.length ? " · Austin: " + f.austin.join(" ; ") : "")));
        const want = "Austin-Round Rock-San Marcos, TX";
        const fl = F.find((f) => f.austin.length) || F.find((f) => /cbsa|metro/i.test(String(f.fn) + f.caption));
        if (!fl) { log("no metro filter found"); continue; }
        const val = fl.austin.find((a) => /TX/.test(a)) || want;
        for (const [kind, fields] of [
          ["dashboard-categorical-filter", { dashboard: "Cost Breakdown", globalFieldName: fl.fn, membershipTarget: "filter", filterValues: [val], filterUpdateType: "filter-replace" }],
          ["categorical-filter", { visualIdPresModel: { worksheet: "Metro Cost Decomp", dashboard: "Cost Breakdown" }, globalFieldName: fl.fn, membershipTarget: "filter", filterValues: [val], filterUpdateType: "filter-replace" }],
        ]) {
          const R = await cmd(S, kind, fields);
          log("- " + kind + " `" + val + "` → " + R.status + " " + R.text.length + "B" + (R.json ? "" : " " + peek(R.text, 200)));
          if (!R.json) continue;
          const segR = segsOf(R.json);
          const pc2 = findAll(R.json, "paneColumnsData").map((x) => x.v).find((v) => (v.vizDataColumns || []).some((c) => /Pni Mo/.test(c.fieldCaption || "")));
          if (!pc2) { log("  no worksheet data in the reply"); continue; }
          best([["all", [boot, go, segR]], ["goto+reply", [go, segR]], ["reply only", [segR]]], pc2, "Austin");
          break;
        }
      }
    } catch (e) { log("session failed for " + wb + ": " + e.stack); }
  }
  fs.mkdirSync("out", { recursive: true });
  fs.writeFileSync("out/tableau.md", out.join("\n"));
})();
