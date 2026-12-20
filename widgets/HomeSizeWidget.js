// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: brown; icon-glyph: home;

// ---- Shared settings (saved on this phone by the Setup script) ----
// Keys and personal settings live in the phone's keychain, not in this file,
// so the file can be shared as is.
function setting(key, fallback) {
  try { if (Keychain.contains(key)) { const v = Keychain.get(key); if (v) return v; } } catch (e) {}
  return fallback;
}


// Home Size for Scriptable
// How big new single-family homes are, by square feet, over time, from the U.S. Census
// Bureau's Characteristics of New Housing: homes completed and sold each year since 1999 in
// Census's six size groups (under 1,400 up to 4,000+), and Census's published medians
// (completed since 1973, sold since 1978). One small Excel file per kind, posted once a year
// around June 1; the phone reads it itself (at most weekly, only when it changed). No keys.
// Small widget: the median new home completed, its trend since 1999, and the latest year by
// size. Tap for the full screen (release schedule, every chart, hold to read a year).
// Share as PDF: two 16:9 slides.

// ---- Update check (every 6 hours; one shared request for all the Housing Widgets) ----
// When GitHub has a newer version of this widget: a thin yellow glow around the
// widget face, and an "Update ready" card in the full view with a Run Installer button.
const UPD_REPO = "r6mjz5hk4v-glitch/housing-widgets";
const UPD_CACHE = "housing-widgets-update-v3.json"; // v3: fingerprints from the title line down, with update notes
const UPD_SKIP = "housing-widgets-skipped.json";
const UPD_EVERY_MS = 6 * 3600e3; // check GitHub at most every 6 hours (one check shared by all the widgets)
function updHash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); }
// the code from the title line down: Scriptable rewrites the icon lines above it, so they don't count
function updBody(src, sig) { const t = src.replace(/\r\n/g, "\n"), i = t.indexOf(sig); return (i >= 0 ? t.slice(i) : t).replace(/\s+$/, ""); }
function updOwnSource() {
  const fms = [FileManager.local()];
  try { fms.push(FileManager.iCloud()); } catch (e) {}
  for (const f of fms) { try { const s = f.readString(module.filename); if (s) return s; } catch (e) {} }
  return "";
}
async function updFetch(fm, p) {
  const r = new Request("https://raw.githubusercontent.com/" + UPD_REPO + "/main/manifest.json?t=" + Date.now());
  r.timeoutInterval = 4; // a slow connection never holds up a widget for long
  const m = await r.loadJSON();
  if (!m || !m.files) throw new Error("no manifest");
  const c = { at: Date.now(), files: m.files.filter((f) => f.sig && f.hash).map((f) => ({ sig: f.sig, hash: f.hash, file: f.file, title: f.title || f.name || "", notes: (f.notes || []).slice(0, 3) })) };
  fm.writeString(p, JSON.stringify(c));
  return c;
}
// "Skip this version": remembered per widget until a newer version appears
function updSkips(fm) { try { const p = fm.joinPath(fm.documentsDirectory(), UPD_SKIP); if (fm.fileExists(p)) return JSON.parse(fm.readString(p)) || {}; } catch (e) {} return {}; }
function updSkip() {
  if (!UPD_INFO) return;
  try { const fm = FileManager.local(), k = updSkips(fm); k[UPD_INFO.file] = UPD_INFO.hash; fm.writeString(fm.joinPath(fm.documentsDirectory(), UPD_SKIP), JSON.stringify(k)); } catch (e) {}
}
async function updCheck(fetchNow) {
  const fm = FileManager.local(), p = fm.joinPath(fm.documentsDirectory(), UPD_CACHE);
  let c = null;
  try { if (fm.fileExists(p)) c = JSON.parse(fm.readString(p)); } catch (e) {}
  if (!c || Date.now() - (c.at || 0) > UPD_EVERY_MS) {
    if (fetchNow) {
      try { c = await updFetch(fm, p); }
      catch (e) { if (c) { c.at = Date.now(); try { fm.writeString(p, JSON.stringify(c)); } catch (e2) {} } } // offline: try again at the next check
    } else updFetch(fm, p).catch(() => {}); // in the app: refresh in the background, use what's saved now
  }
  if (!c || !c.files) return false;
  const src = updOwnSource();
  if (!src) return false;
  const top = src.slice(0, 3000), find = (cc) => cc.files.find((f) => top.includes(f.sig));
  let mine = find(c);
  if (!mine) return false;
  let same = mine.hash === updHash(updBody(src, mine.sig));
  // a mismatch against an older saved list may just mean this widget was installed after it: check GitHub again first
  if (!same && Date.now() - (c.at || 0) > 15 * 60e3) {
    try { const fresh = await updFetch(fm, p); const m2 = find(fresh); if (m2) { mine = m2; same = mine.hash === updHash(updBody(src, mine.sig)); } } catch (e) {}
  }
  if (same) return false;
  if (updSkips(fm)[mine.file] === mine.hash) return false; // skipped by hand
  UPD_INFO = mine;
  return true;
}
let UPD_READY = false, UPD_INFO = null;
try { UPD_READY = await updCheck(config.runsInWidget); } catch (e) {}

// the glow: a hairline at the edge plus fading strokes stepping inward
function updRing(img) {
  if (!UPD_READY) return img;
  try {
    const W = img ? img.size.width : 510, H = img ? img.size.height : 510;
    const dc = new DrawContext();
    dc.size = new Size(W, H);
    dc.opaque = false;
    dc.respectScreenScale = Math.min(W, H) <= 200;
    if (img) dc.drawImageInRect(img, new Rect(0, 0, W, H));
    else for (let y = 0; y < H; y += 3) { const t = y / H; dc.setFillColor(new Color("#" + [44 - 16 * t, 44 - 16 * t, 46 - 16 * t].map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""))); dc.fillRect(new Rect(0, y, W, 3)); }
    const k = Math.min(W, H) / 170, R = 22 * k, core = 0.75 * k, step = 0.8 * k, layers = 10;
    const ring = (i, w, a) => { const p = new Path(), r = Math.max(4 * k, R - i); p.addRoundedRect(new Rect(i + w / 2, i + w / 2, W - 2 * i - w, H - 2 * i - w), r, r); dc.addPath(p); dc.setStrokeColor(new Color("#FFD60A", a)); dc.setLineWidth(w); dc.strokePath(); };
    for (let j = layers; j >= 1; j--) ring(core + (j - 1) * step, Math.max(1, step), (70 / 255) * Math.pow(1 - j / (layers + 1), 1.8));
    ring(0, Math.max(1, core), 0.9);
    return dc.getImage();
  } catch (e) { return img; }
}
// the full view: an "Update ready" card at the top; its button runs the Installer
function updPage(html) {
  // only the main full view (it carries Share as PDF, or is the Reports calendar), never helper pages
  if (!UPD_READY || typeof html !== "string" || (html.indexOf("__takeShare") < 0 && html.indexOf("<title>Reports</title>") < 0)) return html;
  const b = html.indexOf("<body");
  const at = b < 0 ? -1 : html.indexOf(">", b) + 1;
  if (at <= 0) return html;
  const info = UPD_INFO || {}, esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const day = (d) => { try { return new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return d; } };
  const notes = (info.notes || []).map((n) => '<div style="margin-top:12px"><div style="color:#8E8E93;font-size:12px">' + esc(day(n.d)) + '</div><div style="color:#FFFFFF;font-size:14.5px;line-height:1.4;margin-top:2px">' + esc(n.t) + "</div></div>").join("")
    || '<div style="color:#C7C7CC;font-size:14.5px;margin-top:12px">Fixes and improvements.</div>';
  const run = "scriptable:///run/" + encodeURIComponent(setting("hw_installer", "Installer")) + "?only=" + encodeURIComponent(info.file || "");
  const hide = "document.getElementById('hwPanel').style.display='none';";
  const btn = "display:block;text-align:center;border-radius:12px;padding:13px 10px;font-weight:700;font-size:15.5px;text-decoration:none;";
  // a pill floating at the bottom (it never moves the page's own layout); tapping it slides up the notes and choices.
  // class "hint" keeps both out of PDFs
  const ui = '<a id="hwPill" class="hint" href="#" onclick="document.getElementById(\'hwPanel\').style.display=\'flex\';return false;" style="position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;margin:0;display:flex;align-items:center;gap:8px;background:#FFD60A;color:#1C1C1E;border-radius:22px;padding:11px 18px;font:700 14.5px -apple-system,system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.45);white-space:nowrap">Update ready ›</a>'
    + '<div id="hwPanel" class="hint" onclick="if (event.target === this) { ' + hide + ' }" style="display:none;position:fixed;top:0;left:0;right:0;bottom:0;z-index:10000;margin:0;background:rgba(0,0,0,.55);align-items:flex-end;font-family:-apple-system,system-ui,sans-serif">'
    + '<div style="width:100%;box-sizing:border-box;background:#2C2C2E;border-radius:18px 18px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom));max-height:80vh;overflow:auto">'
    + '<div style="color:#FFD60A;font-weight:700;font-size:12.5px;letter-spacing:.05em">UPDATE READY</div>'
    + '<div style="color:#FFFFFF;font-weight:700;font-size:21px;margin-top:3px">' + esc(info.title || "This widget") + "</div>"
    + notes
    + '<a href="' + esc(run) + '" style="' + btn + 'background:#FFD60A;color:#1C1C1E;margin-top:18px">Install this update</a>'
    + '<div style="display:flex;gap:10px;margin-top:10px">'
    + '<a href="hwupdate://skip" onclick="' + hide + "document.getElementById('hwPill').style.display='none';\" style=\"" + btn + 'flex:1;background:#3A3A3C;color:#FFFFFF">Skip this version</a>'
    + '<a href="#" onclick="' + hide + 'return false;" style="' + btn + 'flex:1;background:#3A3A3C;color:#FFFFFF">Not now</a>'
    + "</div>"
    + '<div style="color:#8E8E93;font-size:12px;line-height:1.4;margin-top:12px">Installs only this widget; your keys and settings stay. Close and reopen it afterwards. Skipped versions stay hidden until a newer one comes out.</div>'
    + "</div></div>";
  return html.slice(0, at) + ui + html.slice(at);
}
// ---------- Black-screen guard (shared by every widget with a full view) ----------
// iOS runs each web page in its own process and sometimes kills it (low memory, a cold
// launch from a widget tap): the view keeps its Close button but goes black, and nothing
// tells the script. So while the full view is open, check that the page is alive; if it
// isn't, draw it again (twice at most) and say so in a small gray note (kept out of PDFs).
// tools/page_guard.js is the master copy; tools/sync_page_guard.py puts it in each widget.
let UPD_LAST = null; // the main full view's latest loadHTML arguments
function updArgs(html, base) {
  const a = base === undefined ? [updPage(html)] : [updPage(html), base];
  if (typeof html === "string" && (html.indexOf("__takeShare") >= 0 || html.indexOf("<title>Reports</title>") >= 0)) UPD_LAST = a;
  return a;
}
async function updWatch(wv, isOpen) {
  const nap = (ms) => new Promise((r) => Timer.schedule(ms, false, r));
  let redraws = 0, slow = 0, wait = 3000;
  while (isOpen()) {
    await nap(wait);
    wait = 10000;
    if (!isOpen() || !UPD_LAST) continue;
    // alive: answers, and has drawn something. A page busy for a while (building a PDF)
    // doesn't answer at once: only two slow checks in a row count as dead
    let st = "dead";
    try {
      const r = await Promise.race([wv.evaluateJavaScript("(document.body && document.body.innerText.length > 20) ? 1 : 0"), nap(15000).then(() => "slow")]);
      st = r === "slow" ? "slow" : r === 1 ? "ok" : "dead";
    } catch (e) {}
    if (st === "ok") { slow = 0; continue; }
    if (st === "slow" && ++slow < 2) continue;
    if (!isOpen()) break;
    slow = 0;
    if (redraws >= 2) {
      try { await wv.loadHTML('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:28px 20px;background:#000;color:#FF9F0A;font:16px -apple-system,sans-serif;line-height:1.45"><b>The page keeps going black.</b><br><br>iOS dropped it three times, which usually means the phone is short on memory. Close this, close a few other apps, and open the widget again.</body></html>'); } catch (e) {}
      break;
    }
    redraws++;
    try { await wv.loadHTML(...UPD_LAST); } catch (e) {}
    const note = "iOS dropped this page; redrawn" + (redraws > 1 ? " (" + redraws + "×)" : "");
    try {
      await wv.evaluateJavaScript(`(function () { var b = document.body; if (!b) return 0; var d = document.createElement("div"); d.className = "hint"; d.id = "hwRedrawn"; d.textContent = ${JSON.stringify(note)}; d.style.cssText = "color:#8E8E93;font-size:11.5px;margin:4px 0 6px"; var t = document.querySelector("h1,.ticker,.title"); if (t && t.parentNode) t.parentNode.insertBefore(d, t.nextSibling); else b.insertBefore(d, b.firstChild); return 1; })()`);
    } catch (e) {}
  }
}
// ---------- end black-screen guard ----------
// let the page's Run Installer link open Scriptable
function updWV(wv) {
  try {
    wv.shouldAllowRequest = (req) => {
      const u = String((req && req.url) || "");
      if (/^hwupdate:\/\/skip/i.test(u)) { updSkip(); return false; }
      if (/^scriptable:/i.test(u)) { Safari.open(u); return false; }
      return true;
    };
  } catch (e) {}
  return wv;
}


// ---------- Config ----------
// One source: the U.S. Census Bureau's "Characteristics of New Housing" tables of new
// single-family homes by square feet, one small Excel file for homes completed and one for
// homes sold. Census posts each year's numbers once, around June 1. The phone downloads the
// files at most once a week (and reads them only when Census changed them), in a hidden web
// page with SheetJS. A copy of the numbers is built into this script, so it works offline.
const CHARS_URLS = {
  completed: "https://www.census.gov/construction/chars/xls/squarefeet_cust.xls",
  sold: "https://www.census.gov/construction/chars/xls/soldsquarefeet_cust.xls",
};
const CHARS_PAGE = "https://www.census.gov/construction/chars/current.html";
const SHEETJS = ["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
                 "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"];
const STORE_FILE = "new-home-size-v2.json";
const CHECK_DAYS = 7;           // Census posts once a year; look at most weekly
const WIDGET_CHECK_DAYS = 21;   // the home-screen widget looks itself only if the app hasn't in this long
const PREVIEW_WIDGET_IN_APP = false;
const TZ = "America/Chicago";   // times are shown in Central time

const GRAY = "#98989F";
const AMBER = "#FF9F0A";
const COMPC = "#FFD60A";   // completed
const SOLDC = "#64A8FF";   // sold
// Census's size buckets, smallest first (same colors everywhere)
const LABELS = ["Under 1,400", "1,400–1,799", "1,800–2,399", "2,400–2,999", "3,000–3,999", "4,000+"];
const BUCKET_HEX = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#D2554F", "#B456C6"];

// __BUILTIN__ is replaced with Census's numbers when the script is shipped
const BUILTIN = {"completed":{"rows":[[1999,1270,197,276,370,211,157,59],[2000,1242,178,268,363,208,158,66],[2001,1256,167,261,359,222,172,75],[2002,1325,172,283,375,240,180,76],[2003,1386,179,279,401,251,199,77],[2004,1532,186,311,433,291,219,92],[2005,1636,165,317,467,306,262,119],[2006,1654,164,312,452,326,263,137],[2007,1218,120,220,335,227,202,115],[2008,819,104,146,219,138,127,84],[2009,520,66,106,139,89,72,48],[2010,496,66,96,135,87,75,37],[2011,447,57,84,111,79,76,40],[2012,483,53,83,126,93,88,40],[2013,569,46,89,154,115,110,56],[2014,620,48,87,162,131,127,66],[2015,648,49,87,171,138,132,72],[2016,738,49,114,199,154,143,79],[2017,795,54,121,216,168,156,80],[2018,840,60,132,233,184,157,75],[2019,903,65,152,276,188,150,72],[2020,912,64,165,288,187,139,69],[2021,970,69,167,307,201,157,68],[2022,1022,72,165,325,222,161,78],[2023,999,87,177,304,196,155,80],[2024,1019,101,213,319,188,133,65],[2025,1005,107,209,302,182,135,70]],"med":[[1973,1525,1660],[1974,1560,1695],[1975,1535,1645],[1976,1590,1700],[1977,1610,1720],[1978,1655,1755],[1979,1645,1760],[1980,1595,1740],[1981,1550,1720],[1982,1520,1710],[1983,1565,1725],[1984,1605,1780],[1985,1605,1785],[1986,1660,1825],[1987,1755,1905],[1988,1810,1995],[1989,1850,2035],[1990,1905,2080],[1991,1890,2075],[1992,1920,2095],[1993,1945,2095],[1994,1940,2100],[1995,1920,2095],[1996,1950,2120],[1997,1975,2150],[1998,2000,2190],[1999,2028,2223],[2000,2057,2266],[2001,2103,2324],[2002,2114,2320],[2003,2137,2330],[2004,2140,2349],[2005,2227,2434],[2006,2248,2469],[2007,2277,2521],[2008,2215,2519],[2009,2135,2438],[2010,2169,2392],[2011,2233,2480],[2012,2306,2505],[2013,2384,2598],[2014,2453,2657],[2015,2467,2687],[2016,2422,2640],[2017,2426,2631],[2018,2386,2588],[2019,2301,2509],[2020,2261,2480],[2021,2273,2480],[2022,2299,2509],[2023,2233,2485],[2024,2146,2364],[2025,2142,2378]]},"sold":{"rows":[[1999,880,119,203,269,146,106,37],[2000,877,113,196,260,152,117,40],[2001,908,103,203,271,170,122,40],[2002,973,110,214,286,180,138,45],[2003,1086,118,235,323,203,153,53],[2004,1203,121,249,352,232,179,70],[2005,1283,116,260,365,255,201,85],[2006,1051,88,205,306,204,169,78],[2007,776,63,156,222,146,125,63],[2008,485,38,97,147,90,76,38],[2009,375,30,80,109,73,56,27],[2010,323,23,63,99,65,51,23],[2011,306,21,58,89,61,55,23],[2012,368,17,62,107,79,74,30],[2013,429,17,58,126,96,93,40],[2014,437,17,59,121,98,99,43],[2015,501,16,64,142,119,108,53],[2016,561,17,79,168,129,118,50],[2017,613,21,90,180,141,127,55],[2018,617,21,94,184,152,121,46],[2019,683,24,117,226,151,120,45],[2020,822,30,135,280,188,137,51],[2021,771,30,130,262,174,129,46],[2022,641,19,109,219,150,104,39],[2023,666,23,115,230,155,108,35],[2024,686,29,144,238,144,95,36],[2025,678,29,144,236,134,93,41]],"med":[[1978,1650,1750],[1979,1650,1760],[1980,1570,1700],[1981,1560,1710],[1982,1530,1690],[1983,1580,1740],[1984,1610,1790],[1985,1590,1760],[1986,1650,1810],[1987,1760,1900],[1988,1800,1960],[1989,1860,2000],[1990,1890,2050],[1991,1900,2050],[1992,1900,2060],[1993,1900,2060],[1994,1900,2050],[1995,1880,2050],[1996,1940,2090],[1997,1960,2140],[1998,2000,2170],[1999,2033,2221],[2000,2077,2265],[2001,2099,2282],[2002,2134,2301],[2003,2125,2315],[2004,2169,2366],[2005,2235,2414],[2006,2237,2456],[2007,2235,2479],[2008,2234,2473],[2009,2202,2422],[2010,2255,2457],[2011,2295,2494],[2012,2390,2585],[2013,2478,2662],[2014,2526,2707],[2015,2524,2724],[2016,2466,2650],[2017,2457,2645],[2018,2435,2602],[2019,2322,2518],[2020,2318,2502],[2021,2315,2492],[2022,2328,2503],[2023,2286,2470],[2024,2210,2404],[2025,2194,2409]]}};

// the reader for Census's Excel files (plain browser JavaScript, run in a hidden web page)
const CHARS_PARSE_JS = `// Reads Census's "Characteristics of New Housing" square-feet table (one old-style Excel file
// per kind: homes completed, homes sold). Plain browser JavaScript, run in a hidden web page
// with SheetJS; also run by the tests in node. No backslashes, backticks or dollar-brace: it
// lives inside a template literal.
function charsParse(XLSX, b64) {
  var wb = XLSX.read(b64, { type: "base64" });
  function rowsOf(name) { return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" }); }
  function yearOf(v) { var n = Number(v); return n >= 1900 && n <= 2100 && Math.floor(n) === n ? n : null; }
  function numOf(v) { if (typeof v === "number") return v; var n = Number(String(v).split(",").join("").trim()); return String(v).trim() !== "" && isFinite(n) ? n : null; }
  // 1) the counts by size: the first sheet, its "United States" block, one row per year:
  //    year, total, under 1,400, 1,400-1,799, 1,800-2,399, 2,400-2,999, 3,000-3,999, 4,000+
  var first = rowsOf(wb.SheetNames[0]), us = -1;
  for (var i = 0; i < first.length && us < 0; i++) for (var c = 0; c < 3; c++) if (String(first[i][c]).trim().toLowerCase() === "united states") us = i;
  if (us < 0) throw new Error("no United States block in the size table (sheet " + wb.SheetNames[0] + ")");
  var rows = [];
  for (var r = us + 1; r < first.length; r++) {
    var row = first[r], y = yearOf(row[0]);
    if (y === null) { if (rows.length) break; continue; }
    var v = [];
    for (var k = 1; k <= 7; k++) v.push(numOf(row[k]));
    if (v.indexOf(null) >= 0) break;
    var parts = v.slice(1), tot = 0;
    parts.forEach(function (x) { tot += x; });
    // a check that the columns are what they should be: the sizes add up to the total
    if (Math.abs(tot - v[0]) > Math.max(4, 0.02 * v[0])) throw new Error("the size table changed: in " + y + " the size columns add to " + tot + ", not the total " + v[0]);
    rows.push([y, v[0]].concat(parts));
  }
  if (!rows.length) throw new Error("no year rows in the size table");
  // 2) the medians and averages: the first sheet named ...MedAvg..., columns year, U.S. median
  //    (then the regions), U.S. average; found by the header words, not by position
  var mname = null;
  wb.SheetNames.forEach(function (n) { if (!mname && n.toLowerCase().indexOf("medavg") >= 0) mname = n; });
  var med = [];
  if (mname) {
    var m = rowsOf(mname), mc = -1, ac = -1;
    for (var h = 0; h < Math.min(12, m.length); h++) for (var c2 = 1; c2 < m[h].length; c2++) {
      var t = String(m[h][c2]).toLowerCase();
      if (mc < 0 && t.indexOf("median") >= 0) mc = c2;
      else if (ac < 0 && t.indexOf("average") >= 0) ac = c2;
    }
    if (mc < 1) mc = 1;
    for (var r2 = 0; r2 < m.length; r2++) {
      var y2 = yearOf(m[r2][0]);
      if (y2 === null) { if (med.length) break; continue; }
      var a = numOf(m[r2][mc]), b = ac > 0 ? numOf(m[r2][ac]) : null;
      if (a === null) break;
      med.push([y2, a, b]);
    }
  }
  return { sheet: wb.SheetNames[0], rows: rows, med: med, medSheet: mname };
}
`;

function drawText(ctx, str, rect, font, hex, align) {
  ctx.setFont(font);
  ctx.setTextColor(new Color(hex));
  if (align === "right") ctx.setTextAlignedRight();
  else if (align === "center") ctx.setTextAlignedCenter();
  else ctx.setTextAlignedLeft();
  ctx.drawTextInRect(str, rect);
}
function newCanvas(W, H) {
  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  const top = [0x2c, 0x2c, 0x2e], bottom = [0x1c, 0x1c, 0x1e];
  for (let i = 0; i < 34; i++) {
    const f = i / 33;
    const hex = "#" + top.map((c, j) => Math.round(c + (bottom[j] - c) * f).toString(16).padStart(2, "0")).join("");
    ctx.setFillColor(new Color(hex));
    ctx.fillRect(new Rect(0, (H * i) / 34, W, H / 34 + 1));
  }
  return ctx;
}

// ---------- Saved copy (shared by the widget and the app) ----------
function storePath() {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), STORE_FILE);
}
function readStore() {
  const fm = FileManager.local();
  try {
    const p = storePath();
    if (fm.fileExists(p)) {
      const s = JSON.parse(fm.readString(p));
      if (s && s.data && s.data.completed && s.data.completed.rows) return s;
    }
  } catch (e) {}
  return null;
}
function writeStore(s) {
  try { FileManager.local().writeString(storePath(), JSON.stringify(s)); } catch (e) {}
}
const lastYear = (d) => (d && d.rows && d.rows.length ? d.rows[d.rows.length - 1][0] : 0);
// what's saved, or the built-in copy when it's newer
function current() {
  const s = readStore();
  if (s && lastYear(s.data.completed) >= lastYear(BUILTIN.completed)) return s;
  return { data: BUILTIN, lastModified: (s && s.lastModified) || {}, checked: s ? s.checked : 0, errors: s ? s.errors : null, builtIn: true };
}

// ---------- Reading Census's files ----------
async function parser() {
  const wv = new WebView();
  for (const src of SHEETJS) {
    await wv.loadHTML(`<html><head><script src="${src}"></script></head><body><script>${CHARS_PARSE_JS}</script></body></html>`);
    for (let i = 0; i < 40; i++) {
      if ((await wv.evaluateJavaScript("typeof XLSX !== 'undefined' && typeof charsParse === 'function'").catch(() => false)) === true) return wv;
      await sleep(250);
    }
  }
  throw new Error("couldn't load the spreadsheet reader (SheetJS) from cdnjs or jsDelivr");
}
// Looks at Census's two files and reads the ones that changed. Older numbers never replace
// newer ones. Never throws: what went wrong is kept in s.errors.
async function refresh(force) {
  let s = current();
  const ageDays = (Date.now() - (s.checked || 0)) / 864e5;
  if (!force && ageDays < CHECK_DAYS) return s;
  const errors = {}, data = { ...s.data }, lastModified = { ...(s.lastModified || {}) };
  let wv = null;
  for (const [kind, url] of Object.entries(CHARS_URLS)) {
    try {
      const r = new Request(url);
      r.timeoutInterval = 30;
      r.headers = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" };
      const bytes = await r.load();
      const st = r.response && r.response.statusCode;
      if (st && st !== 200) throw new Error("census.gov answered HTTP " + st);
      const lm = r.response && r.response.headers ? r.response.headers["Last-Modified"] || r.response.headers["last-modified"] : null;
      if (lm && lm === lastModified[kind] && !s.builtIn) continue; // unchanged since we last read it
      if (!wv) wv = await parser();
      const out = await wv.evaluateJavaScript(`JSON.stringify((function () { try { return charsParse(XLSX, ${JSON.stringify(bytes.toBase64String())}); } catch (e) { return { err: String(e && e.message || e) }; } })())`);
      const j = JSON.parse(out);
      if (j.err) throw new Error(j.err);
      if (lastYear(j) < lastYear(data[kind])) throw new Error(`Census's file ends in ${lastYear(j)}, before the saved ${lastYear(data[kind])}; kept the saved numbers`);
      data[kind] = { rows: j.rows, med: j.med.length ? j.med : (data[kind] && data[kind].med) || [] };
      if (lm) lastModified[kind] = lm;
    } catch (e) {
      errors[kind] = String(e.message || e);
    }
  }
  s = { data, lastModified, checked: Date.now(), errors: Object.keys(errors).length ? errors : null };
  writeStore(s);
  return s;
}
async function refreshWithin(seconds, force) {
  let timer;
  const deadline = new Promise((res) => { timer = Timer.schedule(seconds * 1000, false, () => res(null)); });
  const r = await Promise.race([refresh(force), deadline]);
  try { timer.invalidate(); } catch (e) {}
  return r || { ...current(), errors: { census: "census.gov took too long" } };
}

// ---------- Shaping the numbers for the charts ----------
// per kind: years, the six shares (%), the share under 1,800 and at 3,000+, the medians
function shapeKind(d, name) {
  const out = { name, years: [], b: [], small: [], large: [], total: [], medYears: [], med: [], avg: [] };
  (d.rows || []).forEach((r) => {
    const parts = r.slice(2, 8), tot = parts.reduce((a, v) => a + v, 0);
    if (!(tot > 0)) return;
    const b = parts.map((v) => Math.round((1000 * v) / tot) / 10);
    out.years.push(r[0]); out.b.push(b); out.total.push(r[1]);
    out.small.push(Math.round((1000 * (parts[0] + parts[1])) / tot) / 10);
    out.large.push(Math.round((1000 * (parts[4] + parts[5])) / tot) / 10);
  });
  (d.med || []).forEach((m) => { out.medYears.push(m[0]); out.med.push(m[1]); out.avg.push(m[2]); });
  return out;
}
function shape(s) {
  const kinds = [shapeKind(s.data.completed, "Completed"), shapeKind(s.data.sold || {}, "Sold")].filter((k) => k.years.length);
  return { kinds, sched: schedule(s, kinds), errors: s.errors || null, checked: s.checked || 0 };
}

// ---------- Release schedule ----------
const DAY = 864e5;
function ct(ms, withTime) {
  const o = { timeZone: TZ, month: "short", day: "numeric", year: "numeric" };
  if (withTime) { o.hour = "numeric"; o.minute = "2-digit"; }
  return new Date(ms).toLocaleString("en-US", o);
}
function schedule(s, kinds) {
  const y = Math.max(...kinds.map((k) => k.years[k.years.length - 1]));
  // Census posts a year's numbers around June 1 of the next year
  const due = Date.UTC(y + 2, 5, 1, 17), late = Date.now() > due + 21 * DAY;
  const err = s.errors ? Object.values(s.errors)[0] : null;
  return [{
    name: "Census: Characteristics of New Housing",
    latest: String(y),
    next: ct(due),
    every: "yearly, about June 1",
    late, lateBy: late ? Math.round((Date.now() - due) / DAY) : 0, due: ct(due),
    why: err ? "the phone couldn't read Census's file: " + err : "Census hasn't posted the " + (y + 1) + " numbers on its Characteristics of New Housing page yet",
    checked: s.checked ? "last looked " + ct(s.checked, true) : "not looked yet: built-in numbers",
    err: !late && err ? "Last look failed: " + err : "",
  }];
}

// ---------- Widget face ----------
function smallImage(M) {
  const W = 170, ctx = newCanvas(W, W);
  const k = M.kinds[0];
  drawText(ctx, "New Home Size", new Rect(12, 10, 120, 17), Font.semiboldSystemFont(13), "#FFFFFF", "left");
  if (!k) { drawText(ctx, "No data yet", new Rect(12, 70, 146, 17), Font.mediumSystemFont(12), GRAY, "left"); return ctx.getImage(); }
  const late = M.sched.some((r) => r.late);
  drawText(ctx, late ? "late" : "’" + String(k.years[k.years.length - 1]).slice(2), new Rect(W - 52, 12, 40, 14), Font.semiboldSystemFont(10), late ? AMBER : GRAY, "right");
  // the median, completed homes, and its change over 10 years
  const n = k.med.length, m = k.med[n - 1], ago = k.medYears.indexOf(k.medYears[n - 1] - 10);
  drawText(ctx, "Median, completed", new Rect(12, 31, 90, 12), Font.mediumSystemFont(9.5), GRAY, "left");
  drawText(ctx, m.toLocaleString("en-US"), new Rect(12, 41, 90, 30), Font.boldSystemFont(26), COMPC, "left");
  drawText(ctx, "sq ft", new Rect(12 + 14.5 * String(m.toLocaleString("en-US")).length + 4, 52, 40, 16), Font.mediumSystemFont(11), GRAY, "left");
  if (ago >= 0) {
    const d = m - k.med[ago];
    drawText(ctx, (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d).toLocaleString("en-US") + " vs ’" + String(k.medYears[ago]).slice(2), new Rect(W - 82, 31, 70, 12), Font.semiboldSystemFont(9.5), GRAY, "right");
  }
  // the median since 1999
  const i0 = Math.max(0, k.medYears.indexOf(1999)), xs = k.medYears.slice(i0), ys = k.med.slice(i0);
  const lo = Math.min(...ys), hi = Math.max(...ys), x0 = 12, x1 = 158, y0 = 78, y1 = 112;
  const X = (i) => x0 + (i / Math.max(1, xs.length - 1)) * (x1 - x0), Y = (v) => y1 - ((v - lo) / Math.max(1, hi - lo)) * (y1 - y0);
  const p = new Path();
  ys.forEach((v, i) => { const pt = new Point(X(i), Y(v)); if (i) p.addLine(pt); else p.move(pt); });
  ctx.addPath(p); ctx.setStrokeColor(new Color(COMPC)); ctx.setLineWidth(2); ctx.strokePath();
  ctx.setFillColor(new Color(COMPC)); ctx.fillEllipse(new Rect(X(ys.length - 1) - 2.5, Y(ys[ys.length - 1]) - 2.5, 5, 5));
  drawText(ctx, "’" + String(xs[0]).slice(2), new Rect(12, 114, 30, 11), Font.systemFont(8.5), GRAY, "left");
  // the latest year by size: one bar in Census's six buckets
  const b = k.b[k.b.length - 1];
  let x = 12;
  b.forEach((v, j) => {
    const w = (146 * v) / 100;
    ctx.setFillColor(new Color(BUCKET_HEX[j])); ctx.fillRect(new Rect(x, 128, Math.max(0, w - (j < 5 ? 1 : 0)), 9));
    x += w;
  });
  const sm = k.small[k.small.length - 1], lg = k.large[k.large.length - 1];
  drawText(ctx, "<1,800: " + Math.round(sm) + "%", new Rect(12, 141, 80, 14), Font.semiboldSystemFont(10.5), BUCKET_HEX[0], "left");
  drawText(ctx, "3,000+: " + Math.round(lg) + "%", new Rect(84, 141, 74, 14), Font.semiboldSystemFont(10.5), BUCKET_HEX[5], "right");
  return ctx.getImage();
}
function finishWidget(img) {
  const w = new ListWidget();
  w.backgroundImage = updRing(img);
  w.addSpacer();
  w.url = URLScheme.forRunningScript();
  w.refreshAfterDate = new Date(Date.now() + 12 * 3600 * 1000);
  return w;
}
function errorWidget(msg) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [new Color("#2C2C2E"), new Color("#1C1C1E")];
  g.locations = [0, 1];
  w.backgroundGradient = g;
  const t = w.addText("New Home Size");
  t.font = Font.semiboldSystemFont(13);
  t.textColor = new Color("#FFFFFF");
  w.addSpacer(4);
  const m = w.addText(String(msg));
  m.font = Font.systemFont(10);
  m.textColor = new Color(GRAY);
  w.addSpacer();
  w.url = URLScheme.forRunningScript();
  w.refreshAfterDate = new Date(Date.now() + 3600 * 1000);
  return w;
}

// ---------- Sharing the full-screen view as a light, printable PDF ----------
// The page itself builds the PDF: tapping Share downloads two open-source
// tools from cdnjs (html2canvas and jsPDF, falling back to jsDelivr), redraws
// the view in light colors off-screen with smaller headers and shorter charts,
// widened as needed so it fills the full width of one portrait letter page,
// and captures it at up to 3x. This script then saves the PDF and offers
// Email, Preview & share, or Save to Files.
// Note: the page code below avoids backticks, backslashes and dollar-brace
// on purpose, because it lives inside a template literal.
const SHARE_PAGE_JS = `
(function () {
  var LIB_H2C = ["https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
                 "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"];
  var LIB_PDF = ["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
                 "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"];
  // Dark-screen colors and their print versions. Lines that are white or pale
  // on the phone turn dark; the current year in overlays becomes the darkest.
  var MAP = {
    "#FFFFFF": "#111111", "#3A3A3C": "#DDDDDD", "#48484A": "#C8C8C8", "#636366": "#999999",
    "#98989F": "#666666", "#8E8E93": "#777777", "#1C1C1E": "#FFFFFF", "#232325": "#FFFFFF",
    "#2C2C2E": "#F2F2F2", "#E5E5EA": "#333333",
    "#A9CCFF": "#0B3D91", "#CFE2FF": "#0B3D91", "#6A9CE6": "#2F5A93", "#5A8FDB": "#5A86C4",
    "#4377C2": "#7EA2D6", "#2F5A93": "#A3BEE6", "#22406A": "#C6D6EF",
    "#64A8FF": "#0A62D0", "#64D2FF": "#0077C8", "#FFD60A": "#B38600", "#30D5C8": "#12968C",
    "#30D158": "#1E9E45", "#FF453A": "#D70015", "#FF9F0A": "#C26A00", "#BF5AF2": "#8E3BB8",
    "#AC8E68": "#8A6D45"
  };

  var css = "body{position:relative}" +
    "#shareBtn{position:absolute;top:18px;right:16px;display:flex;align-items:center;border:0;border-radius:16px;" +
    "padding:7px 12px;background:#2C2C2E;color:#FFFFFF;font:inherit;font-size:14px;font-weight:600;z-index:5}" +
    "#shareBtn svg{margin-right:6px}" +
    ".ticker,.name{padding-right:104px}" +
    ".print{--bg:#FFFFFF;--fg:#111111;--gray:#666666;--rule:#DDDDDD;background:#FFFFFF;color:#111111}" +
    ".print .ticker,.print .name{padding-right:150px}" +
    ".printHead{position:relative;min-height:40px}" +
    ".printStamp{position:absolute;top:2px;right:0;text-align:right;font-size:9.5px;line-height:1.5;color:#666666}" +
    ".print .ticker{font-size:20px}.print .name{font-size:12px;margin-top:1px}" +
    ".print .valrow{margin-top:8px}.print .value{font-size:32px}.print .change{font-size:14px}" +
    ".print .h2{font-size:15px;margin:16px 0 8px}" +
    ".print .panel,.print .block{margin-top:12px}" +
    ".print .ptitle b{font-size:13px}.print .ptitle .val{font-size:15px}" +
    ".print .head .title{font-size:14px}.print .head .value{font-size:22px}" +
    ".print .month,.print .week{font-size:12px;margin-top:6px}" +
    ".print .note{font-size:10px}" +
    "body.printing svg.chart{height:120px !important}" +
    "body.printing #chart{height:230px !important}" +
    ".printCols{display:flex;align-items:flex-start}" +
    ".printCol{flex:none}" +
    ".printCol + .printCol{margin-left:24px}" +
    ".printFoot .note{margin-top:10px}";
  var style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  var btn = document.createElement("button");
  btn.id = "shareBtn";
  btn.type = "button";
  btn.innerHTML = '<svg width="13" height="15" viewBox="0 0 13 15" aria-hidden="true">' +
    '<path d="M6.5 1v8.5M3 4.3 6.5 1 10 4.3" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M3.5 7H2v7h9V7H9.5" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
    '<span id="shareLabel">Share</span>';
  document.body.appendChild(btn);
  function label(t) { var s = document.getElementById("shareLabel"); if (s) s.textContent = t; }

  function loadScript(urls) {
    return new Promise(function (resolve, reject) {
      var i = 0;
      function next() {
        if (i >= urls.length) { reject(new Error("Couldn't download the PDF tools. Check the connection and try again.")); return; }
        var s = document.createElement("script"), done = false;
        var timer = setTimeout(function () { if (!done) { done = true; next(); } }, 15000);
        s.src = urls[i++];
        s.onload = function () { if (!done) { done = true; clearTimeout(timer); resolve(); } };
        s.onerror = function () { if (!done) { done = true; clearTimeout(timer); next(); } };
        document.head.appendChild(s);
      }
      next();
    });
  }
  // The narrow font for custom layouts, downloaded at share time. If it can't be
  // fetched, the layout falls back to a built-in sans instead of failing.
  var FONT_REG = ["https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsanscondensed/IBMPlexSansCondensed-Regular.ttf",
                  "https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexsanscondensed/IBMPlexSansCondensed-Regular.ttf"];
  var FONT_BOLD = ["https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsanscondensed/IBMPlexSansCondensed-SemiBold.ttf",
                   "https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexsanscondensed/IBMPlexSansCondensed-SemiBold.ttf"];
  var fontCache = null;
  function fetchB64(urls) {
    var i = 0;
    function next() {
      if (i >= urls.length || !window.fetch) return Promise.resolve(null);
      return window.fetch(urls[i++])
        .then(function (r) { return r.ok ? r.arrayBuffer() : Promise.reject(new Error("bad response")); })
        .then(function (buf) {
          var bytes = new Uint8Array(buf), bin = "";
          for (var k = 0; k < bytes.length; k += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 32768));
          return window.btoa(bin);
        })
        .catch(next);
    }
    return next();
  }
  function loadFonts() {
    if (fontCache) return Promise.resolve(fontCache);
    return Promise.all([fetchB64(FONT_REG), fetchB64(FONT_BOLD)]).then(function (r) {
      fontCache = r[0] && r[1] ? { regular: r[0], bold: r[1] } : null;
      return fontCache;
    });
  }
  function readyPdf() {
    return window.jspdf && window.jspdf.jsPDF ? Promise.resolve() : loadScript(LIB_PDF);
  }
  function ready() {
    var p = Promise.resolve();
    if (!window.html2canvas) p = p.then(function () { return loadScript(LIB_H2C); });
    if (!(window.jspdf && window.jspdf.jsPDF)) p = p.then(function () { return loadScript(LIB_PDF); });
    return p;
  }

  function hexOf(c) {
    if (!c) return null;
    c = String(c).trim();
    if (c.charAt(0) === "#") {
      if (c.length === 4) c = "#" + c.charAt(1) + c.charAt(1) + c.charAt(2) + c.charAt(2) + c.charAt(3) + c.charAt(3);
      return c.length === 7 ? c.toUpperCase() : null;
    }
    if (c.indexOf("rgb") === 0) {
      var parts = c.slice(c.indexOf("(") + 1, c.indexOf(")")).split(",");
      var h = "#";
      for (var i = 0; i < 3; i++) {
        var n = Math.max(0, Math.min(255, parseInt(parts[i], 10) || 0)).toString(16).toUpperCase();
        h += n.length < 2 ? "0" + n : n;
      }
      return h;
    }
    return null;
  }
  function recolor(root) {
    var all = root.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var e = all[i], attrs = ["fill", "stroke", "stop-color"];
      for (var a = 0; a < attrs.length; a++) {
        var h = hexOf(e.getAttribute(attrs[a]));
        if (h && MAP[h]) e.setAttribute(attrs[a], MAP[h]);
      }
      if (e.style) {
        var c1 = hexOf(e.style.color); if (c1 && MAP[c1]) e.style.color = MAP[c1];
        var c2 = hexOf(e.style.backgroundColor); if (c2 && MAP[c2]) e.style.backgroundColor = MAP[c2];
      }
    }
  }
  // Copies must not reuse the live page's ids. Inside charts the ids are
  // renamed (gradients and clipping refer to them); elsewhere they're removed.
  function uniquify(root) {
    var all = root.querySelectorAll("[id]");
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e.closest && e.closest("svg")) e.setAttribute("id", "p_" + e.getAttribute("id"));
      else e.removeAttribute("id");
    }
    var refs = root.querySelectorAll("[fill], [stroke], [clip-path]");
    for (var j = 0; j < refs.length; j++) {
      ["fill", "stroke", "clip-path"].forEach(function (a) {
        var v = refs[j].getAttribute(a);
        if (v && v.indexOf("url(#") === 0) refs[j].setAttribute(a, "url(#p_" + v.slice(5));
      });
    }
  }
  function visible(el) {
    var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    return !(cs && cs.display === "none");
  }
  // Copy a block without its touch layers and cursors. Charts keep the exact
  // size they were just drawn at.
  function cleanCopy(el) {
    var c = el.cloneNode(true);
    var live = el.querySelectorAll("svg"), copies = c.querySelectorAll("svg");
    for (var n = 0; n < copies.length && n < live.length; n++) {
      copies[n].style.height = live[n].getBoundingClientRect().height + "px";
      copies[n].style.width = "100%";
    }
    var drop = c.querySelectorAll(".touch, #touch, [id^='cur'], .seg, .hint, button");
    for (var d = 0; d < drop.length; d++) if (drop[d].parentNode) drop[d].parentNode.removeChild(drop[d]);
    return c;
  }
  // The page's title, its content blocks, and its notes, copied from the live view
  function collect() {
    var head = document.createElement("div"), foot = document.createElement("div"), blocks = [];
    head.className = "printHead";
    foot.className = "printFoot";
    var kids = document.body.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i], cl = k.classList;
      if (k.tagName === "SCRIPT" || k.tagName === "STYLE" || k.id === "shareBtn" || !visible(k)) continue;
      if (cl && (cl.contains("hint") || cl.contains("seg") || cl.contains("print"))) continue;
      if (cl && (cl.contains("ticker") || cl.contains("name"))) { head.appendChild(cleanCopy(k)); continue; }
      if (cl && cl.contains("note")) { foot.appendChild(cleanCopy(k)); continue; }
      if (k.id === "panels" || k.id === "blocks") {
        for (var j = 0; j < k.children.length; j++) if (visible(k.children[j])) blocks.push(cleanCopy(k.children[j]));
        continue;
      }
      blocks.push(cleanCopy(k));
    }
    return { head: head, foot: foot, blocks: blocks };
  }
  function sheetFrom(parts, width, info) {
    var sheet = document.createElement("div");
    sheet.className = "print";
    sheet.setAttribute("style", "position:absolute;left:-10000px;top:0;padding:18px 18px 20px;box-sizing:border-box;width:" + width + "px");
    var stamp = document.createElement("div");
    stamp.className = "printStamp";
    stamp.innerHTML = "Data through " + info.asOf + "<br>Snapshot " + new Date().toLocaleString();
    parts.head.appendChild(stamp);
    var col = document.createElement("div");
    col.className = "printCol";
    for (var i = 0; i < parts.blocks.length; i++) col.appendChild(parts.blocks[i]);
    sheet.appendChild(parts.head);
    sheet.appendChild(col);
    sheet.appendChild(parts.foot);
    document.body.appendChild(sheet);
    return sheet;
  }
  // Redraw the live charts with the PDF's chart heights at a given page width
  // (0 = the phone's own width), or put them back.
  function redrawAt(width) {
    document.body.classList.add("printing");
    document.body.style.width = width ? width + "px" : "";
    window.dispatchEvent(new Event("resize"));
  }
  function restore() {
    document.body.classList.remove("printing");
    document.body.style.width = "";
    window.dispatchEvent(new Event("resize"));
  }
  // One portrait page that always fills the page width: measure the view at
  // the phone's width, then widen it just enough that its height fits the page
  // at full width, redraw the charts at that width, and capture.
  var PAGE_W = 540, PAGE_H = 720, MIN_W = 460; // points; letter minus half-inch margins
  function makePdf(info) {
    var phoneW = document.body.clientWidth || 390, sheet = null, W = MIN_W;
    try {
      redrawAt(0);
      var probe = sheetFrom(collect(), phoneW, info);
      var tall = probe.scrollHeight || 800;
      probe.parentNode.removeChild(probe);
      W = Math.max(MIN_W, phoneW, Math.ceil((tall * PAGE_W) / PAGE_H));
      redrawAt(W);
      sheet = sheetFrom(collect(), W, info);
    } finally {
      restore();
    }
    recolor(sheet);
    uniquify(sheet);
    var w = sheet.offsetWidth || W, h = sheet.scrollHeight || 800;
    var scale = Math.max(1.5, Math.min(3, Math.sqrt(16000000 / (w * h)))); // stay under iOS canvas limits
    return window.html2canvas(sheet, { scale: scale, backgroundColor: "#FFFFFF", logging: false, useCORS: true })
      .then(function (canvas) {
        var fit = Math.min(PAGE_W / w, PAGE_H / h);
        var pdf = new window.jspdf.jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", (612 - w * fit) / 2, 36, w * fit, h * fit);
        if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
        return pdf.output("datauristring").split(",")[1];
      }, function (err) {
        if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
        throw err;
      });
  }

  var busy = false;
  window.__shareReq = null;
  btn.addEventListener("click", function () {
    if (busy) return;
    busy = true;
    label("Making PDF…");
    var info = window.shareInfo ? window.shareInfo() : { title: document.title || "Chart", name: "", asOf: "" };
    var custom = typeof window.printPdf === "function";
    (custom
      ? readyPdf().then(loadFonts).then(function (fonts) {
          return window.printPdf(window.jspdf.jsPDF, fonts).output("datauristring").split(",")[1];
        })
      : ready().then(function () { return makePdf(info); }))
      .then(function (b64) {
        window.__shareReq = { title: info.title, name: info.name, asOf: info.asOf, pdf: b64 };
        label("Opening…");
      }, function (e) {
        window.__shareReq = { error: (e && e.message) || "Unknown problem" };
        label("Share");
      })
      .then(function () {
        busy = false;
        setTimeout(function () { label("Share"); }, 5000);
      });
  });
  window.__takeShare = function () {
    var r = window.__shareReq;
    window.__shareReq = null;
    return r ? JSON.stringify(r) : null;
  };
  window.__shareDone = function () { label("Share"); };
})();
`;

const sleep = (ms) => new Promise((r) => Timer.schedule(ms, false, r));

async function handleShare(req) {
  if (req.error) {
    const a = new Alert();
    a.title = "Couldn't make the PDF";
    a.message = req.error;
    a.addAction("OK");
    await a.present();
    return;
  }
  const fm = FileManager.local();
  const name = `${req.title} - ${req.asOf}`.replace(/[\\/:*?"<>|]/g, "-").slice(0, 80);
  const path = fm.joinPath(fm.temporaryDirectory(), `${name}.pdf`);
  fm.write(path, Data.fromBase64String(req.pdf));

  const a = new Alert();
  a.title = "Share as PDF";
  a.message = `${name}.pdf`;
  a.addAction("Email");
  a.addAction("Preview & share…");
  a.addAction("Save to Files");
  a.addCancelAction("Cancel");
  const choice = await a.presentSheet();
  try {
    if (choice === 0) {
      const m = new Mail();
      m.subject = `${req.title}${req.name ? ` (${req.name})` : ""} \u2013 ${req.asOf}`;
      m.body = `${req.title}, data through ${req.asOf}. The PDF is attached; sources are listed at the bottom of the page.`;
      m.addFileAttachment(path);
      await m.send();
    } else if (choice === 1) {
      await QuickLook.present(path, true);
    } else if (choice === 2) {
      await DocumentPicker.exportFile(path);
    }
  } catch (e) {
    // Mail isn't set up, or the preview couldn't open here: save to Files instead
    const b = new Alert();
    b.title = "Couldn't open that here";
    b.message = "Saving the PDF to Files instead, so you can share it from there.";
    b.addAction("OK");
    await b.present();
    try {
      await DocumentPicker.exportFile(path);
    } catch (e2) {}
  }
}

// While the full-screen view is open, pick up Share taps from the page.
// Anything that can't be shown over the open view is shared once it closes.
async function sharePoller(wv, isOpen) {
  const later = [];
  while (isOpen()) {
    await sleep(600);
    if (!isOpen()) break;
    let raw = null;
    try {
      raw = await wv.evaluateJavaScript("window.__takeShare ? window.__takeShare() : null");
    } catch (e) {}
    if (!raw) continue;
    const req = JSON.parse(raw);
    try {
      await handleShare(req);
    } catch (e) {
      later.push(req);
    }
    try {
      await wv.evaluateJavaScript("window.__shareDone && window.__shareDone()");
    } catch (e) {}
  }
  return later;
}

// Present a loaded page with sharing, running `background` alongside
async function presentWithSharing(wv, background) {
  let open = true;
  const closed = wv.present(true).then(() => {
    open = false;
  });
  const sharing = sharePoller(wv, () => open);
  updWatch(wv, () => open); // redraw the page if iOS drops it
  await new Promise((r) => Timer.schedule(2500, false, r)); // let the page draw before the background work starts
  try {
    await background(() => open);
  } catch (e) {}
  const later = await sharing;
  await closed;
  for (const req of later) {
    try {
      await handleShare(req);
    } catch (e) {}
  }
}


// ---------- Full screen ----------
// Note: the page script below avoids backticks, backslashes and dollar-brace
// on purpose, because the whole page lives inside a template literal.
const PAGE_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  :root { --bg:#1C1C1E; --fg:#FFFFFF; --gray:#98989F; --rule:#3A3A3C; }
  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  body { margin:0; padding:20px 18px 36px; background:var(--bg); color:var(--fg);
         font-family:-apple-system,system-ui,sans-serif; -webkit-user-select:none; user-select:none; }
  .ticker { font-size:26px; font-weight:800; letter-spacing:-0.3px; }
  .name { color:var(--gray); font-size:13.5px; font-weight:600; margin-top:3px; line-height:1.35; }
  .hint { color:var(--gray); font-size:12px; margin-top:6px; line-height:1.35; }
  .loading { font-size:15px; margin-top:40px; text-align:center; }
  .err { color:#FF9F0A; font-size:13px; margin-top:24px; line-height:1.4; }
  .err button { display:block; margin-top:10px; border:0; border-radius:10px; padding:9px 16px; background:#2C2C2E; color:#FFFFFF; font:inherit; font-weight:600; }
  .h2 { font-size:12px; font-weight:700; color:var(--gray); letter-spacing:0.4px; margin:24px 0 4px; text-transform:uppercase; }
  .ro { font-size:14px; font-weight:600; min-height:20px; margin-bottom:4px; font-variant-numeric:tabular-nums; }
  .ro span { color:var(--gray); font-weight:500; }
  svg.chart { display:block; width:100%; height:250px; }
  svg.chart.short { height:190px; }
  .wrap { position:relative; }
  .touch { position:absolute; left:0; top:0; right:0; bottom:0; touch-action:pan-y; }
  .note { color:var(--gray); font-size:10.5px; line-height:1.45; margin-top:22px; }
  .regions { display:flex; gap:6px; margin:10px 0 2px; }
  .regions button { flex:none; border:0; border-radius:14px; padding:6px 12px; background:#2C2C2E; color:#FFFFFF; font:inherit; font-size:13px; font-weight:600; }
  .regions button.on { background:#FFFFFF; color:#000000; }
  .bk { display:grid; grid-template-columns:1fr auto 96px; gap:0 10px; font-size:13.5px; padding:5px 0;
        border-bottom:1px solid var(--rule); font-variant-numeric:tabular-nums; align-items:center; }
  .bk:last-child { border-bottom:0; }
  .bk i { display:inline-block; width:10px; height:10px; border-radius:2px; margin-right:8px; vertical-align:-1px; }
  .bk b { font-weight:700; text-align:right; }
  .bk span.c { color:var(--gray); text-align:right; font-size:12.5px; }
  .legend { display:flex; gap:14px; flex-wrap:wrap; font-size:12.5px; font-weight:600; margin-top:8px; align-items:center; }
  .legend i { display:inline-block; width:14px; height:3px; border-radius:2px; margin-right:6px; vertical-align:middle; }
  .sched { margin-top:14px; border-top:1px solid var(--rule); }
  .sr { padding:7px 0; border-bottom:1px solid var(--rule); font-size:12.5px; line-height:1.4; }
  .sr b { display:block; font-size:13px; }
  .sr span { color:var(--gray); }
  .sr.late b { color:#FF9F0A; }
  .sr .why { display:block; color:#FF9F0A; font-style:italic; }
  .schedHead { display:flex; justify-content:space-between; color:var(--gray); font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; margin-top:16px; }
</style>
</head>
<body>
<div class="ticker">New Home Size</div>
<div class="name">New single-family homes by square feet · U.S. Census Bureau</div>
<div class="hint" id="progress"></div>
<div class="hint loading" id="loading">Loading…</div>
<div class="hint err" id="err" style="display:none"></div>
<div id="blocks" style="display:none">
  <div><div class="schedHead"><span>Release schedule</span><span>latest · next update (Central)</span></div><div class="sched" id="sched"></div></div>
  <div>
    <div class="h2">New homes by size</div>
    <div class="regions" id="pick"></div>
    <div class="ro" id="ro1"></div>
    <div class="wrap"><svg class="chart" id="c1"></svg><div class="touch" id="t1"></div></div>
    <div id="bk1" style="margin-top:8px"></div>
  </div>
  <div>
    <div class="h2">Median size, completed vs sold</div>
    <div class="ro" id="ro2"></div>
    <div class="wrap"><svg class="chart short" id="c2"></svg><div class="touch" id="t2"></div></div>
    <div class="legend" id="lg2"></div>
  </div>
  <div>
    <div class="h2">Small vs large</div>
    <div class="ro" id="ro3"></div>
    <div class="wrap"><svg class="chart short" id="c3"></svg><div class="touch" id="t3"></div></div>
    <div class="legend" id="lg3"></div>
  </div>
  <div class="hint">Hold and slide on a chart to read a year</div>
</div>
<div class="note" id="note"></div>
<script>
var D = __DATA__;
var COLORS = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#D2554F", "#B456C6"];
var LABELS = ["Under 1,400", "1,400–1,799", "1,800–2,399", "2,400–2,999", "3,000–3,999", "4,000+"];
var COMPC = "#FFD60A", SOLDC = "#64A8FF";
var state = { k: 0, cur: {} };

function el(id) { return document.getElementById(id); }
function esc(s) { return String(s).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split('"').join("&quot;"); }
function K() { return D.kinds[state.k] || D.kinds[0]; }
function sum(a, k0, k1) { var t = 0; for (var k = k0; k < k1; k++) t += a[k]; return t; }
function pct(v) { return (Math.round(v * 10) / 10).toFixed(1) + "%"; }
function p0(v) { return Math.round(v) + "%"; }
function sq(v) { return Math.round(v).toLocaleString("en-US"); }
function signed(v, unit) { var r = Math.round(v); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toLocaleString("en-US") + (unit || ""); }
function niceStep(range, n) { var raw = range / (n || 5), p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function range(vals, step) {
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  var st = step || niceStep((hi - lo) || 1, 4);
  lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; if (hi <= lo) hi = lo + st;
  return { lo: lo, hi: hi, st: st };
}

// A chart frame on a year axis, y from lo to hi
function frame(svg, x0, x1, lo, hi, st, fmt) {
  var r = svg.getBoundingClientRect(), w = Math.max(240, r.width), h = Math.max(120, r.height);
  var L = 44, R = w - 62, T = 8, B = h - 22;
  var F = { X: function (t) { return L + (x1 > x0 ? (t - x0) / (x1 - x0) : 0.5) * (R - L); }, Y: function (v) { return B - (v - lo) / (hi - lo) * (B - T); }, L: L, R: R, T: T, B: B, x0: x0, x1: x1 };
  svg.__geo = F;
  var s = "";
  for (var v = lo; v <= hi + st / 2; v += st) {
    s += '<line x1="' + L + '" x2="' + R + '" y1="' + F.Y(v) + '" y2="' + F.Y(v) + '" stroke="#3A3A3C" stroke-width="0.6"/>';
    s += '<text x="' + (L - 6) + '" y="' + (F.Y(v) + 3.5) + '" fill="#98989F" font-size="10" text-anchor="end">' + fmt(v) + '</text>';
  }
  var span = x1 - x0, every = span > 30 ? 10 : span > 12 ? 5 : 2;
  for (var y = Math.ceil(x0); y <= Math.floor(x1); y++) {
    if (y % every) continue;
    s += '<text x="' + F.X(y).toFixed(1) + '" y="' + (h - 6) + '" fill="#98989F" font-size="10" text-anchor="middle">' + y + '</text>';
  }
  F.head = s;
  return F;
}
function sideLabels(F, items) {
  items.sort(function (p, q) { return p.y - q.y; });
  for (var k = 1; k < items.length; k++) if (items[k].y - items[k - 1].y < 14) items[k].y = items[k - 1].y + 14;
  var over = items.length ? items[items.length - 1].y - (F.B - 2) : 0;
  if (over > 0) items.forEach(function (it) { it.y -= over; });
  for (var k2 = items.length - 2; k2 >= 0; k2--) if (items[k2 + 1].y - items[k2].y < 14) items[k2].y = items[k2 + 1].y - 14;
  return items.map(function (it) { return '<text x="' + (F.R + 7) + '" y="' + (it.y + 4).toFixed(1) + '" font-size="11.5" font-weight="700" fill="' + it.c + '">' + it.v + '</text>'; }).join("");
}
function cursorAt(F, t) {
  if (t == null) return "";
  var cx = F.X(t);
  return '<line x1="' + cx + '" x2="' + cx + '" y1="' + F.T + '" y2="' + F.B + '" stroke="#FFFFFF" stroke-width="1" stroke-dasharray="3 2"/>';
}
function path(F, xs, ys, color, width, dash) {
  var d = "";
  for (var i = 0; i < xs.length; i++) if (ys[i] != null) d += (d ? "L" : "M") + F.X(xs[i]).toFixed(1) + "," + F.Y(ys[i]).toFixed(1);
  return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' stroke-linejoin="round" stroke-linecap="round"/>';
}
// the year being read on a chart: under the finger, else the newest
function pick(id, xs) {
  var t = state.cur[id];
  if (t == null || !xs.length) return xs.length - 1;
  var best = 0;
  for (var i = 1; i < xs.length; i++) if (Math.abs(xs[i] - t) < Math.abs(xs[best] - t)) best = i;
  return best;
}

// 1. New homes by size: stacked shares by year
function drawSizes() {
  var s = K(), svg = el("c1"), n = s.years.length;
  var F = frame(svg, s.years[0], s.years[n - 1], 0, 100, 20, function (v) { return v + "%"; }), out = F.head;
  for (var k = 5; k >= 0; k--) {
    var d = "";
    for (var i = 0; i < n; i++) d += (i ? "L" : "M") + F.X(s.years[i]).toFixed(1) + "," + F.Y(Math.min(100, sum(s.b[i], 0, k + 1))).toFixed(1);
    for (var j = n - 1; j >= 0; j--) d += "L" + F.X(s.years[j]).toFixed(1) + "," + F.Y(sum(s.b[j], 0, k)).toFixed(1);
    out += '<path d="' + d + 'Z" fill="' + COLORS[k] + '"/>';
  }
  var i0 = pick("c1", s.years), b = s.b[i0], items = [];
  for (var k2 = 0; k2 < 6; k2++) items.push({ y: F.Y(sum(b, 0, k2) + b[k2] / 2), v: p0(b[k2]), c: COLORS[k2] });
  svg.innerHTML = out + cursorAt(F, state.cur.c1 != null ? s.years[i0] : null) + sideLabels(F, items);
  var back = s.years.indexOf(s.years[i0] - 10);
  el("ro1").innerHTML = "Homes " + esc(s.name.toLowerCase()) + " in " + s.years[i0] + " <span>· " + sq(s.total[i0] * 1000) + " homes</span>";
  var h = "";
  for (var k3 = 5; k3 >= 0; k3--) h += '<div class="bk"><span><i style="background:' + COLORS[k3] + '"></i>' + LABELS[k3] + ' sq ft</span><b>' + pct(b[k3]) + '</b><span class="c">' + (back >= 0 ? signed(b[k3] - s.b[back][k3], " pts vs " + s.years[back]) : "") + '</span></div>';
  el("bk1").innerHTML = h;
}
// 2. Census's medians: completed vs sold, every year Census has
function drawMedians() {
  var svg = el("c2"), lines = [], vals = [], x0 = 1e9, x1 = -1e9;
  D.kinds.forEach(function (s, k) { if (s.med.length) lines.push({ name: "Median, " + s.name.toLowerCase(), xs: s.medYears, ys: s.med, c: k ? SOLDC : COMPC }); });
  if (!lines.length) { svg.innerHTML = ""; el("ro2").textContent = "Census's medians didn't come through"; return; }
  lines.forEach(function (l) { x0 = Math.min(x0, l.xs[0]); x1 = Math.max(x1, l.xs[l.xs.length - 1]); vals = vals.concat(l.ys); });
  var R = range(vals, 200), F = frame(svg, x0, x1, R.lo, R.hi, R.st, sq), out = F.head, items = [], t = state.cur.c2, parts = [];
  lines.forEach(function (l) {
    out += path(F, l.xs, l.ys, l.c, 2.2);
    var i = pick("c2", l.xs);
    items.push({ y: F.Y(l.ys[i]), v: sq(l.ys[i]), c: l.c });
    parts.push(l.name.replace("Median, ", "") + " " + sq(l.ys[i]) + " (" + l.xs[i] + ")");
  });
  svg.innerHTML = out + cursorAt(F, t) + sideLabels(F, items);
  el("ro2").innerHTML = "Median sq ft <span>· " + esc(parts.join(" · ")) + "</span>";
  el("lg2").innerHTML = lines.map(function (l) { return '<span><i style="background:' + l.c + '"></i>' + esc(l.name) + '</span>'; }).join("");
}
// 3. The smallest and largest homes: share under 1,800 and at 3,000 or more
function drawSmallLarge() {
  var s = K(), svg = el("c3");
  var R = range(s.small.concat(s.large), 5), F = frame(svg, s.years[0], s.years[s.years.length - 1], R.lo, R.hi, R.st, function (v) { return v + "%"; });
  var i = pick("c3", s.years);
  svg.innerHTML = F.head + path(F, s.years, s.small, COLORS[0], 2.2) + path(F, s.years, s.large, COLORS[5], 2.2) + cursorAt(F, state.cur.c3 != null ? s.years[i] : null) +
    sideLabels(F, [{ y: F.Y(s.small[i]), v: p0(s.small[i]), c: COLORS[0] }, { y: F.Y(s.large[i]), v: p0(s.large[i]), c: COLORS[5] }]);
  el("ro3").innerHTML = "Homes " + esc(s.name.toLowerCase()) + " in " + s.years[i] + " <span>· under 1,800 sq ft " + pct(s.small[i]) + " · 3,000+ " + pct(s.large[i]) + "</span>";
  el("lg3").innerHTML = '<span><i style="background:' + COLORS[0] + '"></i>Under 1,800 sq ft</span><span><i style="background:' + COLORS[5] + '"></i>3,000 sq ft or more</span>';
}
function renderSched() {
  el("sched").innerHTML = (D.sched || []).map(function (r) {
    return '<div class="sr' + (r.late ? ' late' : '') + '"><b>' + esc(r.name) + '</b><span>Latest: ' + esc(r.latest) + " · Next: " + esc(r.next) + " (" + esc(r.every) + ") · " + esc(r.checked) + "</span>" +
      (r.late ? '<span class="why">' + r.lateBy + " days late · was due " + esc(r.due) + " · " + esc(r.why) + "</span>" : r.err ? '<span class="why">' + esc(r.err) + "</span>" : "") + "</div>";
  }).join("");
}
function renderPicker() {
  el("pick").innerHTML = D.kinds.map(function (s, k) { return '<button data-k="' + k + '"' + (k === state.k ? ' class="on"' : '') + '>' + esc(s.name) + '</button>'; }).join("");
}
function renderCharts() { drawSizes(); drawMedians(); drawSmallLarge(); }
function renderAll() {
  renderSched(); renderPicker(); renderCharts();
  el("note").textContent = "Source: U.S. Census Bureau, Characteristics of New Housing (from its Survey of Construction): new single-family homes completed and sold in the U.S. each year, " +
    "by square feet of floor area, in Census’s own size groups (under 1,400; 1,400–1,799; 1,800–2,399; 2,400–2,999; 3,000–3,999; 4,000 or more), and Census’s published medians. " +
    "Shares are worked out from Census’s counts (thousands of homes). Census posts each year’s numbers around June 1; the phone looks at its two files at most once a week and reads them only when they changed.";
  el("progress").textContent = D.progress || "";
  el("progress").style.color = /couldn|took|failed/i.test(D.progress || "") ? "#FF9F0A" : "";
}

// One finger holds and slides to read a year; a vertical swipe still scrolls
var held = null;
function readAt(id, e) {
  var svg = el(id), F = svg.__geo, r = svg.getBoundingClientRect();
  if (!F) return;
  var f = Math.max(0, Math.min(1, (e.clientX - r.left - F.L) / (F.R - F.L)));
  state.cur[id] = F.x0 + f * (F.x1 - F.x0);
  if (id === "c1") drawSizes(); else if (id === "c2") drawMedians(); else drawSmallLarge();
}
["1", "2", "3"].forEach(function (k) {
  var layer = el("t" + k), id = "c" + k;
  layer.addEventListener("pointerdown", function (e) { held = id; readAt(id, e); });
  layer.addEventListener("pointermove", function (e) { if (held === id) readAt(id, e); });
  function up() { if (held === id) { held = null; state.cur[id] = null; renderCharts(); } }
  layer.addEventListener("pointerup", up);
  layer.addEventListener("pointercancel", up);
  layer.addEventListener("pointerleave", up);
});
document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
el("pick").addEventListener("click", function (e) { var t = e.target; if (!t || t.getAttribute("data-k") == null) return; state.k = +t.getAttribute("data-k"); renderPicker(); renderCharts(); });
window.addEventListener("resize", function () { if (D && rendered) renderCharts(); });

// Draw safely: never a silent black screen
var rendered = false, tries = 0;
function showError(msg) {
  el("loading").style.display = "none";
  var e = el("err"); e.style.display = "";
  e.innerHTML = "Couldn’t draw the charts: " + esc(msg) + '<button id="retry">Retry</button>';
  el("retry").onclick = function () { e.style.display = "none"; tries = 0; if (D) safeRender(); else { el("loading").style.display = ""; window.__wantData = true; } };
}
function safeRender() {
  if (!D) { window.__wantData = true; return; }
  if (document.body.clientWidth < 50 && tries++ < 25) { setTimeout(safeRender, 120); return; }
  try {
    el("blocks").style.display = "";
    renderAll();
    el("loading").style.display = "none"; el("err").style.display = "none";
    rendered = true; window.__rendered = true;
  } catch (e) { el("blocks").style.display = "none"; showError((e && e.message) || String(e)); }
}
window.onerror = function (msg) { if (!rendered) showError(String(msg)); };
window.update = function (n) {
  D = n; window.__wantData = false;
  if (state.k >= D.kinds.length) state.k = 0;
  state.cur = {};
  safeRender();
};
window.shareInfo = function () { var s = K(); return { title: "New Home Size", name: s ? s.name : "", asOf: s ? String(s.years[s.years.length - 1]) : "" }; };

// Share as PDF: two 16:9 slides. 1) new homes by size (the kind on screen); 2) the medians,
// completed vs sold, and the small and large shares, side by side. Each headline states the point.
window.printPdf = function (jsPDF, fonts) {
  var W = 792, H = 445.5;
  var doc = new jsPDF({ unit: "pt", format: [W, H], orientation: "landscape" });
  var FACE = "helvetica";
  if (fonts && fonts.regular && fonts.bold) {
    doc.addFileToVFS("Narrow-Regular.ttf", fonts.regular); doc.addFont("Narrow-Regular.ttf", "Narrow", "normal");
    doc.addFileToVFS("Narrow-Bold.ttf", fonts.bold); doc.addFont("Narrow-Bold.ttf", "Narrow", "bold");
    FACE = "Narrow";
  }
  var INK = [28, 28, 30], GRY = [110, 110, 115], RULE = [222, 222, 226];
  var PC = [[52, 128, 196], [50, 128, 62], [196, 152, 30], [214, 118, 60], [196, 64, 58], [146, 62, 170]];
  var CC = [179, 134, 0], CS = [10, 98, 208];
  function font(bold, size, c) { doc.setFont(FACE, bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(c[0], c[1], c[2]); }
  var pages = 2;
  function headline(text) {
    var size = 21, lines;
    do { font(true, size, INK); lines = doc.splitTextToSize(text, W - 72); size -= 1; } while (lines.length > 1 && size > 15);
    doc.text(lines, 36, 42);
    return 42 + (lines.length - 1) * (size + 4);
  }
  function titles(top, title, sub, cx) {
    font(true, 11.5, INK); doc.text(title, cx, top + 30, { align: "center" });
    font(false, 9.5, GRY); doc.text(sub, cx, top + 43, { align: "center" });
  }
  function frameP(top, L, R, x0, x1, lo, hi, st, fmt, bot) {
    var F = { L: L, R: R, T: top + 58, B: bot || H - 92 };
    F.X = function (t) { return F.L + (x1 > x0 ? (t - x0) / (x1 - x0) : 0.5) * (F.R - F.L); };
    F.Y = function (v) { return F.B - (v - lo) / (hi - lo) * (F.B - F.T); };
    doc.setLineWidth(0.5);
    for (var v = lo; v <= hi + st / 2; v += st) {
      doc.setDrawColor(RULE[0], RULE[1], RULE[2]); doc.line(F.L, F.Y(v), F.R, F.Y(v));
      font(false, 8.5, GRY); doc.text(fmt(v), F.L - 6, F.Y(v) + 3, { align: "right" });
    }
    doc.setDrawColor(150, 150, 155); doc.line(F.L, F.B, F.R, F.B);
    var span = x1 - x0, every = span > 30 ? 10 : span > 12 ? 5 : 2;
    for (var y = Math.ceil(x0); y <= Math.floor(x1); y++) {
      if (y % every) continue;
      var x = F.X(y);
      doc.setDrawColor(150, 150, 155); doc.line(x, F.B, x, F.B + 3);
      font(false, 8.5, GRY); doc.text(String(y), x, F.B + 13, { align: "center" });
    }
    return F;
  }
  function poly(pts, c) {
    if (pts.length < 3) return;
    var rel = [];
    for (var k = 1; k < pts.length; k++) rel.push([pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]]);
    doc.setFillColor(c[0], c[1], c[2]);
    doc.lines(rel, pts[0][0], pts[0][1], [1, 1], "F", true);
  }
  function lineP(F, xs, ys, c, w) {
    doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(w); if (doc.setLineJoin) doc.setLineJoin("round");
    for (var i = 1; i < xs.length; i++) doc.line(F.X(xs[i - 1]), F.Y(ys[i - 1]), F.X(xs[i]), F.Y(ys[i]));
  }
  function endLabels(F, items, dx) {
    items.sort(function (p, q) { return p.y - q.y; });
    for (var k = 1; k < items.length; k++) if (items[k].y - items[k - 1].y < 13) items[k].y = items[k - 1].y + 13;
    var ov = items.length ? items[items.length - 1].y - F.B : 0;
    if (ov > 0) items.forEach(function (it) { it.y -= ov; });
    items.forEach(function (it) {
      font(true, 10, it.c); doc.text(it.t, F.R + (dx || 8), it.y + 3.5);
      if (it.r) { var tw = doc.getTextWidth(it.t); font(false, 9, it.c); doc.text(it.r, F.R + (dx || 8) + tw + 4, it.y + 3.5); }
    });
  }
  function legendP(F, items, cx) {
    var y = F.B + 30, total = 0;
    font(false, 9, INK);
    items.forEach(function (it) { it.w = doc.getTextWidth(it.t); total += 22 + it.w + 18; });
    var x = cx - (total - 18) / 2;
    items.forEach(function (it) {
      doc.setLineWidth(2); doc.setDrawColor(it.c[0], it.c[1], it.c[2]); doc.line(x, y - 3, x + 16, y - 3); x += 22;
      font(false, 9, INK); doc.text(it.t, x, y); x += it.w + 18;
    });
  }
  function banner(page, through) {
    var bh = 44, by = H - bh;
    doc.setFillColor(28, 28, 30); doc.rect(0, by, W, bh, "F");
    doc.setFillColor(201, 162, 39); doc.rect(W - 176, by + 6, 2, bh - 12, "F");
    font(false, 7.2, [235, 235, 240]);
    var src = "Source: U.S. Census Bureau, Characteristics of New Housing (Survey of Construction): new single-family homes completed and sold in the U.S., by square feet of floor area, in Census's size groups; medians as published by Census.";
    doc.text(doc.splitTextToSize(src, W - 176 - 40 - 130), 28, by + 15);
    font(false, 7.5, [200, 200, 205]);
    doc.text("Data through " + through, W - 188, by + 20, { align: "right" });
    doc.text(page + " of " + pages, W - 188, by + 31, { align: "right" });
    font(true, 12.5, [255, 255, 255]);
    doc.text("New Home", W - 162, by + 20);
    doc.text("Size", W - 162, by + 34);
  }

  // ---- 1. New homes by size ----
  var s = K(), n = s.years.length, lb = s.b[n - 1], y0 = s.years[0], y1 = s.years[n - 1], k10 = s.years.indexOf(y1 - 10);
  var now = s.small[n - 1], was = k10 >= 0 ? s.small[k10] : null, verb = s.name === "Sold" ? "Sold" : "Completed";
  var top = headline(p0(now) + " of New Homes " + verb + " in " + y1 + " Were Under 1,800 Sq Ft" + (was != null ? ", " + (Math.round(now) > Math.round(was) ? "Up" : Math.round(now) < Math.round(was) ? "Down" : "the Same as") + " from " + p0(was) + " in " + (y1 - 10) : ""));
  titles(top, "New Single-Family Homes " + verb + ", by Size", "Yearly, share of homes by square feet · " + y0 + " to " + y1, W / 2);
  var F = frameP(top, 70, W - 156, y0, y1, 0, 100, 10, function (v) { return v + "%"; }, H - 70);
  for (var k = 5; k >= 0; k--) {
    var pts = [];
    for (var i = 0; i < n; i++) pts.push([F.X(s.years[i]), F.Y(Math.min(100, sum(s.b[i], 0, k + 1)))]);
    for (var j = n - 1; j >= 0; j--) pts.push([F.X(s.years[j]), F.Y(sum(s.b[j], 0, k))]);
    poly(pts, PC[k]);
  }
  var ends = [];
  for (var k2 = 0; k2 < 6; k2++) ends.push({ y: F.Y(sum(lb, 0, k2) + lb[k2] / 2), t: p0(lb[k2]), r: LABELS[k2], c: PC[k2] });
  endLabels(F, ends, 8);
  banner(1, String(y1));

  // ---- 2. Medians, and small vs large ----
  doc.addPage([W, H], "landscape");
  var c = D.kinds[0], cm = c.med[c.med.length - 1], cy = c.medYears[c.medYears.length - 1], pk = 0;
  for (var q = 1; q < c.med.length; q++) if (c.med[q] > c.med[pk]) pk = q;
  var h2 = c.med.length ? "The Median New Home Completed in " + cy + " Was " + sq(cm) + " Sq Ft" + (pk === c.med.length - 1 ? ", a Record" : ", " + sq(c.med[pk] - cm) + " Below the " + c.medYears[pk] + " Peak") : "New Homes by Size";
  top = headline(h2);
  var halves = [{ L: 62, R: W / 2 - 62 }, { L: W / 2 + 46, R: W - 62 }];
  var ML = [];
  D.kinds.forEach(function (x, kk) { if (x.med.length) ML.push({ t: "Median, " + x.name.toLowerCase(), xs: x.medYears, ys: x.med, c: kk ? CS : CC }); });
  if (ML.length) {
    var mv = [], mx0 = 1e9, mx1 = -1e9;
    ML.forEach(function (l) { mv = mv.concat(l.ys); mx0 = Math.min(mx0, l.xs[0]); mx1 = Math.max(mx1, l.xs[l.xs.length - 1]); });
    var RM = range(mv, 200), cxL = (halves[0].L + halves[0].R) / 2;
    titles(top, "Median Size of New Homes", "Yearly, sq ft, as published by Census · " + mx0 + " to " + mx1, cxL);
    var FL = frameP(top, halves[0].L, halves[0].R, mx0, mx1, RM.lo, RM.hi, RM.st, sq);
    var el1 = [];
    ML.forEach(function (l) { lineP(FL, l.xs, l.ys, l.c, 2.2); el1.push({ y: FL.Y(l.ys[l.ys.length - 1]), t: sq(l.ys[l.ys.length - 1]), c: l.c }); });
    endLabels(FL, el1, 6);
    legendP(FL, ML, cxL);
  }
  var cxR = (halves[1].L + halves[1].R) / 2, RS = range(s.small.concat(s.large), 5);
  titles(top, "Small vs Large New Homes " + verb, "Yearly, share of homes · " + y0 + " to " + y1, cxR);
  var FR = frameP(top, halves[1].L, halves[1].R, y0, y1, RS.lo, RS.hi, RS.st, function (v) { return v + "%"; });
  lineP(FR, s.years, s.small, PC[0], 2.2); lineP(FR, s.years, s.large, PC[5], 2.2);
  endLabels(FR, [{ y: FR.Y(s.small[n - 1]), t: p0(s.small[n - 1]), c: PC[0] }, { y: FR.Y(s.large[n - 1]), t: p0(s.large[n - 1]), c: PC[5] }], 6);
  legendP(FR, [{ t: "Under 1,800 sq ft", c: PC[0] }, { t: "3,000 sq ft or more", c: PC[5] }], cxR);
  banner(2, String(Math.max(y1, cy || 0)));
  return doc;
};

if (D) window.update(D); else window.__wantData = true;
</script>
__SHARE__
</body>
</html>`;

function progressOf(s, loading) {
  if (loading) return "Checking Census for new numbers…";
  if (s.errors) return "Couldn't read Census's file (" + Object.values(s.errors)[0] + "); showing the saved numbers.";
  return "";
}
async function openFullScreen(s, check) {
  const wv = updWV(new WebView());
  await wv.loadHTML(...updArgs(PAGE_HTML.replace("__DATA__", () => "null").replace("__SHARE__", () => "<script>" + SHARE_PAGE_JS + "</script>")));
  let json = JSON.stringify({ ...shape(s), progress: progressOf(s, check) });
  const push = async () => { try { await wv.evaluateJavaScript(`window.update(${json})`); } catch (e) {} };
  const ask = async (expr) => { try { return await wv.evaluateJavaScript(expr); } catch (e) { return null; } };
  await presentWithSharing(wv, async (isOpen) => {
    await sleep(250);
    for (let i = 0; i < 8 && isOpen(); i++) {
      await push();
      await sleep(400);
      if ((await ask("window.__rendered === true")) === true) break;
    }
    let checked = !check;
    const t0 = Date.now();
    while (isOpen()) {
      await sleep(700);
      if (!isOpen()) break;
      if ((await ask("window.__wantData === true")) === true) await push();
      if (!checked && Date.now() - t0 > 1200) {
        checked = true;
        const fresh = await refreshWithin(60, false);
        json = JSON.stringify({ ...shape(fresh), progress: progressOf(fresh, false) });
        if (isOpen()) await push();
      }
    }
  });
}

// ---------- Run ----------
if (config.runsInWidget || PREVIEW_WIDGET_IN_APP) {
  let widget;
  try {
    let s = current();
    // the app normally keeps the numbers current; the widget looks itself only when it hasn't in weeks
    if ((Date.now() - (s.checked || 0)) / 864e5 > WIDGET_CHECK_DAYS) s = await refreshWithin(20, false);
    widget = finishWidget(smallImage(shape(s)));
  } catch (e) {
    widget = errorWidget(`Open the script in Scriptable once to load the numbers. (${e.message || e})`);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentSmall();
} else {
  try {
    const s = current();
    await openFullScreen(s, (Date.now() - (s.checked || 0)) / 864e5 >= CHECK_DAYS);
  } catch (e) {
    const a = new Alert();
    a.title = "Couldn't open New Home Size";
    a.message = String(e.message || e);
    a.addAction("OK");
    await a.present();
  }
}
Script.complete();
