
// ---- Shared settings (saved on this phone by the Setup script) ----
// Keys and personal settings live in the phone's keychain, not in this file,
// so the file can be shared as is.
function setting(key, fallback) {
  try { if (Keychain.contains(key)) { const v = Keychain.get(key); if (v) return v; } } catch (e) {}
  return fallback;
}

// SOFR 30-Day Average Widget for Scriptable (small widget, Stocks-style)
// 30-day average SOFR from the New York Fed via FRED (SOFR30DAYAVG, daily,
// percent; FRED posts each business day's value early that morning). It's the
// usual index for adjustable-rate mortgages.
// Colors are inverted from Stocks on purpose: falling = green (cheaper ARMs
// and funding), rising = red. Daily data, so no release countdown.
// Tap the widget for the full-screen chart: range buttons, pinch zoom,
// moving averages, and Share.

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
const FRED_KEY = setting("fred_api_key", ""); // your own free key, saved by Setup

// ---------- FRED: ask only when needed (shared by every FRED widget) ----------
// All widgets share one FRED key and FRED allows 120 requests a minute, so:
// - every answer is saved in one cache all widgets share (Documents/fred-cache);
// - a series is asked again only after its next scheduled release (FRED's own release
//   calendar, re-read weekly); if the new number isn't in yet, at most every 3 hours;
//   daily and month-to-date series at most hourly; anything at least weekly;
// - a shared log keeps everyone under 90 requests a minute; on "429 Too Many Requests"
//   the app waits and tries again, the home-screen widget keeps the saved answer;
// - FRED_FORCE (the Fix panel's Retry now) skips the cache.
// tools/fred_gate.js is the master copy; tools/sync_fred_gate.py puts it in each widget.
let FRED_FORCE = false;
const FRED_DIR = "fred-cache";
function fredFm() { const fm = FileManager.local(), d = fm.joinPath(fm.documentsDirectory(), FRED_DIR); try { if (!fm.fileExists(d)) fm.createDirectory(d, true); } catch (e) {} return { fm, d }; }
function fredRead(name) { try { const { fm, d } = fredFm(), p = fm.joinPath(d, name); return fm.fileExists(p) ? JSON.parse(fm.readString(p)) : null; } catch (e) { return null; } }
function fredWrite(name, o) { try { const { fm, d } = fredFm(); fm.writeString(fm.joinPath(d, name), JSON.stringify(o)); } catch (e) {} }
function fredKeyOf(url) {
  const q = url.replace(/[?&]api_key=[^&]*/, "").replace("https://api.stlouisfed.org/fred/", "");
  let h = 2166136261;
  for (let i = 0; i < q.length; i++) { h ^= q.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return (q.match(/series_id=([A-Za-z0-9_]+)/) || q.match(/release_id=(\d+)/) || ["", "x"])[1] + "-" + h.toString(16) + ".json";
}
// Central time, as "YYYY-MM-DD" and the hour
function fredCT(ms) {
  const t = new Date(ms), p = {};
  try { new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(t).forEach((x) => { p[x.type] = x.value; }); }
  catch (e) { const u = new Date(ms - 6 * 3600e3); return { day: u.toISOString().slice(0, 10), hour: u.getUTCHours() }; }
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour % 24 };
}
// keep under FRED's limit: a request log all widgets share
async function fredSlot() {
  const maxWait = config.runsInWidget ? 3000 : 90000, t0 = Date.now();
  for (;;) {
    const now = Date.now(), log = (fredRead("log.json") || []).filter((t) => now - t < 60000);
    if (log.length < 90 || now - t0 > maxWait) { log.push(now); fredWrite("log.json", log); return; }
    await new Promise((r) => Timer.schedule(Math.min(60000 - (now - log[0]) + 100, 3000), false, r));
  }
}
async function fredFetch(url, secs) {
  for (let attempt = 0; ; attempt++) {
    await fredSlot();
    const r = new Request(url);
    r.timeoutInterval = secs || 20;
    let j = null, failed = null;
    try { j = await r.loadJSON(); } catch (e) { failed = e; }
    const code = (r.response && r.response.statusCode) || 0;
    if (code === 429) {
      if (!config.runsInWidget && attempt < 2) { await new Promise((res) => Timer.schedule(attempt ? 30000 : 15000, false, res)); continue; }
      const e = new Error("api.stlouisfed.org answered HTTP 429: too many requests this minute (all your widgets share one FRED key); try again in a minute");
      e.code = 429; throw e;
    }
    if (failed) throw new Error(`couldn't reach api.stlouisfed.org (${String((failed && failed.message) || failed).slice(0, 60)})`);
    if (code >= 400 && !(j && j.error_message)) throw new Error(`api.stlouisfed.org answered HTTP ${code}`);
    return { j, ok: code < 400 && j && !j.error_message };
  }
}
// a series' release dates (past and scheduled), from FRED's calendar: which release a
// series belongs to is asked once; each release's dates are re-read weekly (series share them)
async function fredReleaseDays(sid, key) {
  const base = `https://api.stlouisfed.org/fred`;
  try {
    let idr = fredRead(`relid-${sid}.json`);
    if (!idr || (idr.id == null && Date.now() - idr.at > 30 * 864e5)) {
      const rel = (await fredFetch(`${base}/series/release?series_id=${sid}&api_key=${key}&file_type=json`)).j;
      idr = { at: Date.now(), id: (rel && rel.releases && rel.releases[0] && rel.releases[0].id) || null };
      fredWrite(`relid-${sid}.json`, idr);
    }
    if (idr.id == null) return null;
    const rk = `reldates-${idr.id}.json`, kept = fredRead(rk);
    if (kept && Date.now() - kept.at < 7 * 864e5) return kept.days;
    try {
      const r = (await fredFetch(`${base}/release/dates?release_id=${idr.id}&api_key=${key}&file_type=json&include_release_dates_with_no_data=true&sort_order=desc&limit=40`)).j;
      const days = ((r && r.release_dates) || []).map((x) => x.date).sort();
      fredWrite(rk, { at: Date.now(), days });
      return days;
    } catch (e) { return kept ? kept.days : null; }
  } catch (e) { return null; }
}
// does this cached answer need asking again?
async function fredDue(url, c) {
  const now = Date.now(), age = now - c.at;
  if (age > 7 * 864e5) return true; // weekly: revisions, missed releases
  if (!/\/series\/observations\?/.test(url)) return age > (/\/release\/dates\?/.test(url) ? 7 * 864e5 : 864e5); // calendars and the like
  const obs = (c.j && c.j.observations) || [], n = obs.length;
  const gap = n > 1 ? (Date.parse(obs[n - 1].date) - Date.parse(obs[n - 2].date)) / 864e5 : 30;
  if (gap < 6 || /[?&]frequency=/.test(url)) return age > 3600e3; // daily, or month-to-date averages
  const sid = (url.match(/series_id=([A-Za-z0-9_]+)/) || [])[1];
  const days = sid ? await fredReleaseDays(sid, (url.match(/api_key=([^&]+)/) || [])[1]) : null;
  if (!days || !days.length) return age > 6 * 3600e3; // no calendar: every 6 hours
  const ct = fredCT(now), fetched = fredCT(c.at);
  // the latest release day that has started (from 7am Central)
  const past = days.filter((d) => d < ct.day || (d === ct.day && ct.hour >= 7));
  const last = past[past.length - 1];
  if (!last) return false;
  if (fetched.day < last || (fetched.day === last && fetched.hour < 7)) return true; // first look after a release
  // released but the new number wasn't there: look again every 3 hours for 5 days
  const daysSince = (Date.parse(ct.day) - Date.parse(last)) / 864e5;
  return (c.changed || 0) < Date.parse(last + "T12:00:00Z") && daysSince <= 5 && age > 3 * 3600e3;
}
// the one way widgets ask FRED: returns FRED's JSON (with error_message when FRED says no)
async function fredJSON(url, secs) {
  const k = fredKeyOf(url), c = fredRead(k);
  if (c && !FRED_FORCE && !(await fredDue(url, c))) return c.j;
  let got;
  try { got = await fredFetch(url, secs); }
  catch (e) { if (c && e.code === 429 && config.runsInWidget) return c.j; throw e; }
  if (got.ok) {
    const lastOf = (j) => { const o = (j && j.observations) || []; return o.length ? o[o.length - 1].date + "=" + o[o.length - 1].value + "#" + o.length : JSON.stringify(j).length; };
    const changed = !c || lastOf(c.j) !== lastOf(got.j) ? Date.now() : c.changed || c.at;
    fredWrite(k, { at: Date.now(), changed, j: got.j });
  }
  return got.j;
}
// ---------- end FRED ----------


// No FRED key on this phone yet: say so instead of failing quietly
if (!FRED_KEY) {
  const msg = "Run the Setup script once to add your free FRED API key.";
  if (config.runsInWidget) {
    const w = new ListWidget();
    w.backgroundColor = new Color("#1C1C1E");
    const t = w.addText(msg);
    t.textColor = new Color("#FF9F0A");
    t.font = Font.semiboldSystemFont(12);
    Script.setWidget(w);
  } else {
    const a = new Alert();
    a.title = "FRED key needed";
    a.message = msg;
    a.addAction("OK");
    await a.present();
  }
  Script.complete();
  return;
}

const DAYS_BACK = 30; // home-screen window: sparkline, dashed line and change all use it

// Detail view: up to 5 years shown, plus enough lookback that the 63-day
// moving average is fully formed at the left edge of the 5Y chart.
const DETAIL_DAYS_BACK = 5 * 365 + 100;
// the full view reaches back to SOFR's start (the NY Fed began publishing it April 2, 2018)
const HISTORY_START = "2018-04-01";
// the Fed's own series go back further: Dec 2008, when its target became a range
const FED_HISTORY_START = "2008-12-01";
const FED_LONG = new Set(["effr", "iorb", "ioer", "lo", "up", "rrp", "res"]);

// Detail chart: the vertical axis is never shorter than this many bps,
// so small wiggles look small. Raise it for a calmer chart, lower it to zoom in.
const MIN_AXIS_SPAN_BPS = 25;

// Shown in the header, Stocks-style. Keep the ticker short.
const TICKER = "SOFR 30D";
const NAME = "30-day avg SOFR";
const CACHE_FILE = "sofr30-v1.json";

// Apple's system green and red for dark backgrounds
const GREEN = "#30D158";
const RED = "#FF453A";
const GRAY = "#98989F";
const REFRESH_HOURS = 6;
// FRED posts the 30-day average SOFR about 7:02 am Central each business day, dated that day.
const POST = { clock: [7, 2], refresh: [7, 15], retryUntil: 12, lagDays: 0 };
const CLOCK_BY_VALUE = false; // true: clock sits left of the big value instead of replacing the name

// Set true to preview the small widget when running in the app,
// instead of opening the full-screen detail view.
const PREVIEW_WIDGET_IN_APP = false;

const MA_NOTE =
  "Moving averages are in trading days: 5 is about a week, 21 a month, 63 three months.";

// ---------- Helpers ----------
const iso = (d) => d.toISOString().slice(0, 10);

function addDays(dateStr, n) {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}

function daysAgo(n) {
  return addDays(iso(new Date()), -n);
}

async function fred(seriesId, start) {
  const url =
    "https://api.stlouisfed.org/fred/series/observations" +
    `?series_id=${seriesId}&api_key=${FRED_KEY}&file_type=json` +
    `&observation_start=${start}`;
  const json = await fredJSON(url);
  if (!json.observations) {
    throw new Error(json.error_message || `No data for ${seriesId}`);
  }
  // FRED uses "." for missing values (holidays etc.)
  return json.observations
    .filter((o) => o.value !== ".")
    .map((o) => ({ date: o.date, value: parseFloat(o.value) }));
}

const byDate = (series) => new Map(series.map((o) => [o.date, o.value]));

// ---------- Saved copy (one copy, shared by the widget and the app) ----------
// The home-screen widget and the full-screen app read and write one saved
// copy in Scriptable's Documents folder, which both can see. (It used to sit
// in the cache folder, which iOS keeps separately for the widget and the app,
// so the two could drift apart.) Whichever last reached FRED keeps it current
// for both, and older data never replaces newer.
function savedPath(file) {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), file);
}
// The newest date in a saved result: its main series' last point, or else
// the newest last point across its series
function latestKey(d) {
  if (!d || typeof d !== "object") return "";
  const lastKey = (arr) => {
    const p = Array.isArray(arr) && arr.length ? arr[arr.length - 1] : null;
    const k = p && typeof p === "object" ? p.date || p.m || p.week || p.key : null;
    return typeof k === "string" ? k : "";
  };
  if (Array.isArray(d.pts) && d.pts.length) return lastKey(d.pts);
  let best = "";
  for (const [k, v] of Object.entries(d)) {
    if (/^(release|next|stale)/i.test(k)) continue;
    const key = lastKey(v);
    if (key > best) best = key;
  }
  return best;
}
// "Oct 20, 2026" or "Sep 2026", for "showing data through …"
function throughLabel(d, short) {
  const k = latestKey(d);
  if (!k) return "the last saved copy";
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const [y, m, dd] = k.split("-");
  if (dd) return short ? `${M[+m - 1]} ${+dd}` : `${M[+m - 1]} ${+dd}, ${y}`;
  return short ? `${M[+m - 1]} ’${y.slice(2)}` : `${M[+m - 1]} ${y}`;
}
// The shared copy, or the old unshared one if it's newer. The first time
// either the widget or the app runs after this update, its old copy is moved
// into the shared one if newer, so the other side sees it too even while
// FRED is down.
function readSaved(file) {
  const fm = FileManager.local();
  let shared = null;
  let old = null;
  try {
    if (fm.fileExists(savedPath(file))) shared = JSON.parse(fm.readString(savedPath(file)));
  } catch (e) {}
  try {
    const p = fm.joinPath(fm.cacheDirectory(), file);
    if (fm.fileExists(p)) old = JSON.parse(fm.readString(p));
  } catch (e) {}
  if (old && (!shared || latestKey(old) > latestKey(shared))) {
    const { stale, ...clean } = old;
    writeSaved(file, clean);
    return clean;
  }
  return shared;
}
// Written to a temporary file and swapped in, so a widget refresh and the app
// opening at the same moment can't catch a half-written copy
function writeSaved(file, data) {
  const fm = FileManager.local();
  const p = savedPath(file);
  const tmp = p + ".tmp";
  try {
    fm.writeString(tmp, JSON.stringify(data));
    if (fm.fileExists(p)) fm.remove(p);
    fm.move(tmp, p);
  } catch (e) {
    try {
      fm.writeString(p, JSON.stringify(data));
    } catch (e2) {}
  }
}

// Run producer(); save its result. If it fails, fall back to the saved copy
// (flagged stale). If FRED answers with older data than the saved copy, keep
// the saved copy.
async function withCache(file, producer) {
  const saved = readSaved(file);
  try {
    const data = await producer();
    if (saved && latestKey(saved) > latestKey(data)) return { ...saved, stale: false };
    writeSaved(file, data);
    return { ...data, stale: false };
  } catch (e) {
    if (saved) return { ...saved, stale: true };
    throw e;
  }
}

// how far ahead the home-screen forecast runs (as far as the history goes back)
const FACE_AHEAD_DAYS = 30;
// The slice of history the home-screen sparkline shows
function recent(pts) {
  const from = daysAgo(DAYS_BACK);
  const r = pts.filter((p) => p.date >= from);
  return r.length >= 2 ? r : pts.slice(-2);
}

// ---------- Data (with offline fallback) ----------
async function getData() {
  return withCache(CACHE_FILE, async () => {
    const s = await fred("SOFR30DAYAVG", HISTORY_START);
    const pts = s.map((o) => ({ date: o.date, v: o.value })); // percent
    if (!pts.length) throw new Error("No SOFR data from FRED");
    return { pts };
  });
}

function widgetSpec(d) {
  const pts = recent(d.pts);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const bps = (last.v - first.v) * 100; // change over the window, in bps
  const up = Math.round(bps) > 0;
  return {
    pts,
    hex: up ? RED : GREEN, // rising = red, falling/flat = green
    triangleUp: up,
    topRight: signedWhole(bps),
    name: NAME,
    staleTag: d.stale ? (CLOCK_BY_VALUE ? "cached" : `cached · ${throughLabel(d, true)}`) : null,
    staleDate: d.stale ? throughLabel(d, true) : null,
    rightSub: "bps",
    value: `${last.v.toFixed(2)}%`,
    ahead: facePath(pts),
    clock: postClock(d),
  };
}

function detailPayload(d) {
  return {
    ticker: TICKER,
    name: "30-Day Average SOFR",
    unit: "%",
    dec: 2,
    chg: { scale: 100, dec: 0, unit: "bps" },
    upIsGood: false,
    zoom: true, // pinch to zoom, two-finger drag to pan, double-tap to reset
    minSpan: MIN_AXIS_SPAN_BPS / 100,
    legs: [],
    pts: d.pts,
    note:
      "The 30-day average SOFR: the compounded average of the Secured Overnight Financing Rate " +
      "over a rolling 30 days, published by the New York Fed. It's the usual index for " +
      "adjustable-rate mortgages. Changes are shown in basis points. Pinch the chart to zoom in time, drag with two fingers to pan, and " +
      "double-tap to go back to the last range button. When the chart ends today, the part right of " +
      "today shows where fed funds futures put the 30-day average over the next eight Fed meetings " +
      "(dashed) and the Fed's median dots (circles), both moved onto SOFR; hold it to read a day. " +
      "Ticks along the bottom are Fed decisions (green cut, red hike, gray hold). Source: FRED." +
      (d.stale ? " Showing cached data; the last fetch failed." : ""),
  };
}

// ---------- Posting schedule: refresh timing and next-post countdown ----------
// POST holds this widget's FRED posting time (Central). The clock on the
// widget counts down to clock; iOS is asked to redraw at refresh, a few
// minutes later. iOS treats that as "no earlier than", so it can land late.
// lagDays: 0 = the value posted today is dated today (SOFR); 1 = it's dated
// the business day before (Treasury yields, Optimal Blue).
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// The date, weekday and time-of-day in Central time for a moment
function centralParts(t) {
  const p = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", hourCycle: "h23", weekday: "short",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(t).forEach((x) => (p[x.type] = x.value));
  return { ymd: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday, hour: +p.hour % 24, minute: +p.minute };
}
// A Central clock time on a given date, as a Date (handles daylight saving)
function centralTime(ymd, hh, mm) {
  const [y, mo, d] = ymd.split("-").map(Number);
  const want = Date.UTC(y, mo - 1, d, hh, mm);
  let t = want + 6 * 3600 * 1000; // start from Central Standard Time
  for (let i = 0; i < 2; i++) {
    const c = centralParts(new Date(t));
    const [cy, cm, cd] = c.ymd.split("-").map(Number);
    t += want - Date.UTC(cy, cm - 1, cd, c.hour, c.minute);
  }
  return new Date(t);
}
function isWeekend(wd) {
  return wd === "Sat" || wd === "Sun";
}
// The weekday before a date (Monday -> Friday)
function prevWeekday(ymd) {
  let t = Date.UTC(...ymd.split("-").map((x, i) => +x - (i === 1 ? 1 : 0)));
  do t -= 24 * 3600 * 1000; while ([0, 6].includes(new Date(t).getUTCDay()));
  return new Date(t).toISOString().slice(0, 10);
}
// True when today's post time has passed, the value still isn't in, and
// it's not too late in the day to keep looking for it
function postIsLate(d, now, h, m) {
  const today = centralParts(now);
  if (isWeekend(today.weekday)) return false;
  if (now < centralTime(today.ymd, h, m) || today.hour >= POST.retryUntil) return false;
  const want = POST.lagDays ? prevWeekday(today.ymd) : today.ymd;
  const latest = d.pts.length ? d.pts[d.pts.length - 1].date : "";
  return latest < want;
}
// The next weekday at a Central time, strictly after now
function nextWeekdayAt(now, [h, m]) {
  for (let add = 0; add < 8; add++) {
    const day = centralParts(new Date(now.getTime() + add * 24 * 3600 * 1000));
    if (isWeekend(day.weekday)) continue;
    const t = centralTime(day.ymd, h, m);
    if (t > now) return t;
  }
  return null;
}
function nextRefresh(d, now = new Date()) {
  const HOUR = 3600 * 1000;
  if (d.stale) return new Date(now.getTime() + HOUR); // the fetch failed: try again in an hour
  if (postIsLate(d, now, ...POST.refresh)) return new Date(now.getTime() + HOUR);
  let t = nextWeekdayAt(now, POST.refresh);
  // Over a weekend the clock shows "Mon 7:02a"; redraw once it's within a
  // day so the live countdown takes over
  const c = postClock(d, now);
  if (c && c.label) {
    const flip = new Date(c.at.getTime() - 24 * HOUR + 60 * 1000);
    if (!t || flip < t) t = flip;
  }
  return t;
}
// { due: true } when today's value is late; otherwise { at } within a day
// (the widget shows a live countdown) or { at, label } like "Mon 7:02a"
function postClock(d, now = new Date()) {
  if (d.stale) return null;
  if (postIsLate(d, now, ...POST.clock)) return { due: true };
  const at = nextWeekdayAt(now, POST.clock);
  if (!at) return null;
  if (at - now <= 24 * 3600 * 1000) return { at };
  const h = at.getHours() % 12 || 12;
  const m = String(at.getMinutes()).padStart(2, "0");
  return { at, label: `${DAY_NAMES[at.getDay()]} ${h}:${m}${at.getHours() >= 12 ? "p" : "a"}` };
}

// ---------- Chart (Stocks-style sparkline) ----------
// Drawn at double size on purpose: the widget then only ever scales the
// image down to fit, which keeps the line sharp on any phone.
const SPARK_SCALE = 2;

function drawChart(pts, w, h, hex, ahead) {
  const S = SPARK_SCALE;
  const W = w * S;
  const H = h * S;
  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const vals = pts.map((p) => p.v);
  if (ahead) ahead.pts.forEach((q) => vals.push(q.v));
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 1e-9) {
    hi += 0.5;
    lo -= 0.5;
  }

  // The line uses nearly the full height, like Apple's; a little room is
  // left underneath so the fill has somewhere to finish fading.
  const top = 2 * S;
  const bottom = H * 0.9;
  // with a part ahead, one calendar scale from the first day shown to the end of the path
  const tOf = (d) => Date.parse(d + "T12:00:00Z"), tA = pts.length ? tOf(pts[0].date) : 0;
  const xt = (t) => S + ((t - tA) * (W - 2 * S)) / Math.max(1, ahead.t1 - tA);
  const x = (i) => (ahead ? xt(tOf(pts[i].date)) : pts.length === 1 ? W / 2 : S + (i * (W - 2 * S)) / (pts.length - 1));
  const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const ys = pts.map((p) => y(p.v)); // history only (vals also holds the part ahead, for the scale)

  // Vertical fade. DrawContext has no gradients, so stack many thin
  // translucent layers: every layer covers the top, fewer reach the bottom.
  // Tuned to Apple's Stocks widget: about 27% strength at the top of the
  // chart, fading evenly to nothing at the bottom.
  const LAYERS = 28;
  const lineTop = Math.min(...ys);
  ctx.setFillColor(new Color(hex, 0.0112));
  for (let k = 1; k <= LAYERS; k++) {
    const level = lineTop + ((H - lineTop) * k) / LAYERS;
    const layer = new Path();
    layer.move(new Point(x(0), level));
    ys.forEach((yy, i) => layer.addLine(new Point(x(i), Math.min(yy, level))));
    layer.addLine(new Point(x(pts.length - 1), level));
    layer.closeSubpath();
    ctx.addPath(layer);
    ctx.fillPath();
  }

  // Dashed baseline at the period's starting value (Stocks' previous close)
  ctx.setStrokeColor(new Color(hex, 0.6));
  ctx.setLineWidth(1 * S);
  for (let dx = 0; dx < (ahead ? x(pts.length - 1) : W); dx += 5 * S) {
    const dash = new Path();
    dash.move(new Point(dx, ys[0]));
    dash.addLine(new Point(Math.min(dx + 3 * S, W), ys[0]));
    ctx.addPath(dash);
    ctx.strokePath();
  }

  // The line, slightly heavier than before
  const line = new Path();
  ys.forEach((yy, i) => {
    const pt = new Point(x(i), yy);
    if (i === 0) line.move(pt);
    else line.addLine(pt);
  });
  ctx.addPath(line);
  ctx.setStrokeColor(new Color(hex));
  ctx.setLineWidth(2.5 * S);
  ctx.strokePath();

  // Round off the corners where segments meet, so the joins look clean
  ctx.setFillColor(new Color(hex));
  const r = 1.25 * S;
  ys.forEach((yy, i) => ctx.fillEllipse(new Rect(x(i) - r, yy - r, 2 * r, 2 * r)));

  if (ahead) {
    // a dotted "today" line, then the futures path, dashed (DrawContext has no dashes: draw them)
    const tx = x(pts.length - 1);
    ctx.setFillColor(new Color("#8E8E93", 0.8));
    for (let yy = 1 * S; yy < H; yy += 4 * S) ctx.fillEllipse(new Rect(tx - 0.6 * S, yy, 1.2 * S, 1.2 * S));
    // the forecast: dotted, in the history line's own color
    const P = [[tx, ys[ys.length - 1]]].concat(ahead.pts.map((q) => [xt(q.t), y(q.v)]));
    ctx.setStrokeColor(new Color(hex, 0.95));
    ctx.setLineWidth(2 * S);
    let on = true, left = 2 * S;
    for (let k = 1; k < P.length; k++) {
      let [ax, ay] = P[k - 1];
      const [bx, by] = P[k];
      let seg = Math.hypot(bx - ax, by - ay);
      while (seg > 0.01) {
        const step = Math.min(left, seg), f = step / seg, nx = ax + (bx - ax) * f, ny = ay + (by - ay) * f;
        if (on) { const d = new Path(); d.move(new Point(ax, ay)); d.addLine(new Point(nx, ny)); ctx.addPath(d); ctx.strokePath(); }
        seg -= step; left -= step; ax = nx; ay = ny;
        if (left <= 0.01) { on = !on; left = (on ? 2 : 2.5) * S; }
      }
    }
  }
  return ctx.getImage();
}

// ---------- Widget ----------
function darkBackground(w) {
  const g = new LinearGradient();
  g.colors = [new Color("#2C2C2E"), new Color("#1C1C1E")];
  g.locations = [0, 1];
  w.backgroundGradient = g;
  if (UPD_READY) w.backgroundImage = updRing(null);
}

// spec: { pts, hex, triangleUp, topRight, name, nameHex, rightSub, value, clock }
// The next-post clock replaces the name on row 2, unless the name carries
// meaning of its own (the ARM verdict): then it sits left of the big value.
function addClock(stack, clock) {
  const icon = stack.addImage(SFSymbol.named("clock").image);
  icon.imageSize = new Size(11, 11);
  icon.tintColor = new Color(GRAY);
  stack.addSpacer(3);
  let t;
  if (clock.due) {
    t = stack.addText("due");
  } else if (clock.label) {
    t = stack.addText(clock.label);
  } else {
    t = stack.addDate(clock.at);
    t.applyTimerStyle();
  }
  t.font = Font.semiboldSystemFont(12);
  t.textColor = new Color(GRAY);
  t.lineLimit = 1;
  t.leftAlignText();
}

// Shown in place of the name (or beside the big value) when FRED couldn't be
// reached: an amber "cached" tag with the date of the newest data on hand
function addStaleTag(stack, text) {
  const amber = new Color("#FF9F0A");
  const icon = stack.addImage(SFSymbol.named("exclamationmark.triangle.fill").image);
  icon.imageSize = new Size(10, 10);
  icon.tintColor = amber;
  stack.addSpacer(3);
  const t = stack.addText(text);
  t.font = Font.semiboldSystemFont(11);
  t.textColor = amber;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.75;
}

function renderWidget(spec) {
  const white = new Color("#FFFFFF");
  const color = new Color(spec.hex);
  const clockOnNameRow = spec.clock && !CLOCK_BY_VALUE;

  const w = new ListWidget();
  darkBackground(w);
  w.setPadding(16, 17, 9, 17);

  // Row 1: triangle + ticker, change on the right
  const r1 = w.addStack();
  r1.centerAlignContent();
  const tri = r1.addText(spec.triangleUp ? "▲" : "▼");
  tri.font = Font.systemFont(13);
  tri.textColor = color;
  r1.addSpacer(3);
  const ticker = r1.addText(TICKER);
  ticker.font = Font.semiboldSystemFont(14);
  ticker.textColor = white;
  ticker.lineLimit = 1;
  ticker.minimumScaleFactor = 0.7;
  r1.addSpacer();
  const chg = r1.addText(spec.topRight);
  chg.font = Font.semiboldSystemFont(12);
  chg.textColor = color;
  chg.lineLimit = 1;

  // Row 2: name (or the clock) on the left, secondary figure on the right
  const r2 = w.addStack();
  r2.centerAlignContent();
  if (spec.staleTag && !CLOCK_BY_VALUE) {
    addStaleTag(r2, spec.staleTag);
  } else if (clockOnNameRow) {
    addClock(r2, spec.clock);
  } else {
    const name = r2.addText(spec.name);
    name.font = Font.semiboldSystemFont(12);
    name.textColor = new Color(spec.nameHex || GRAY);
    name.lineLimit = 1;
  }
  r2.addSpacer(4);
  r2.addSpacer();
  const sub = r2.addText(spec.rightSub);
  sub.font = Font.semiboldSystemFont(12);
  sub.textColor = color;
  sub.lineLimit = 1;

  // A small fixed gap, so the chart is the only stretchy thing in the column
  // and iOS lets it take the full content width instead of shrinking it.
  w.addSpacer(5);

  const img = w.addImage(drawChart(spec.pts, 136, 66, spec.hex, spec.ahead));
  img.centerAlignImage();

  // Big value, right-aligned (with the clock bottom-left when it lives here)
  const r3 = w.addStack();
  if (spec.staleTag && CLOCK_BY_VALUE) {
    // the name row carries the verdict here, so the tag sits beside the value
    r3.bottomAlignContent();
    const c = r3.addStack();
    c.layoutVertically();
    const top = c.addStack();
    top.centerAlignContent();
    addStaleTag(top, spec.staleTag);
    const when = c.addText(spec.staleDate || "");
    when.font = Font.semiboldSystemFont(11);
    when.textColor = new Color("#FF9F0A");
    when.lineLimit = 1;
    r3.addSpacer(4);
  } else if (spec.clock && CLOCK_BY_VALUE) {
    r3.bottomAlignContent();
    const c = r3.addStack();
    c.centerAlignContent();
    addClock(c, spec.clock);
    r3.addSpacer(4);
  }
  r3.addSpacer();
  const value = r3.addText(spec.value);
  value.font = Font.mediumSystemFont(40);
  value.textColor = white;
  value.lineLimit = 1;
  value.minimumScaleFactor = 0.6;

  // Tapping the widget runs this script in the app, which opens the detail view
  w.url = URLScheme.forRunningScript();

  w.refreshAfterDate = new Date(Date.now() + REFRESH_HOURS * 3600 * 1000);
  return w;
}

function errorWidget(msg) {
  const w = new ListWidget();
  darkBackground(w);
  const t = w.addText(TICKER + " widget error");
  t.font = Font.semiboldSystemFont(11);
  t.textColor = new Color("#FFFFFF");
  w.addSpacer(4);
  const m = w.addText(String(msg));
  m.font = Font.systemFont(9);
  m.textColor = new Color(GRAY);
  return w;
}

// Whole-number text with a plain hyphen for negatives, and no "-0"
function whole(v) {
  const r = Math.round(v);
  return (r < 0 ? "-" : "") + Math.abs(r);
}
function signedWhole(v) {
  const r = Math.round(v);
  return (r > 0 ? "+" : r < 0 ? "-" : "") + Math.abs(r);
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
// ---------- Fix panel: script side (shared) ----------
// The release schedule's Fix panel asks through window.__takeFix (Retry now, Copy
// report) and window.__takeOpen (Open the source). Each widget's full view sets
// FIX_RETRY to a function that refreshes everything and updates the page; while it
// runs, FIX_FORCE (and FRED_FORCE, where a widget asks FRED) skip "checked recently".
// tools/fix_kit_script.js is the master copy; tools/sync_fix_kit.py puts it in each widget.
let FIX_FORCE = false;
let FIX_RETRY = null;
// the publisher's page for a schedule row, by its name (FRED rows carry their own)
const FIX_PAGES = [
  [/^NY Fed household debt/, "https://www.newyorkfed.org/microeconomics/hhdc"],
  [/^Freddie Mac delinquency/, "https://www.freddiemac.com/investors/financials/monthly-volume-summaries"],
  [/^MBA forecast/, "https://www.mba.org/news-and-research/forecasts-and-commentary"],
  [/^MBA weekly/, "https://www.mba.org/news-and-research/newsroom"],
  [/^NY Fed housing survey/, "https://www.newyorkfed.org/microeconomics/sce/housing"],
  [/^NY Fed survey: job/, "https://www.newyorkfed.org/microeconomics/sce/labor"],
  [/^Pro forecasters/, "https://www.philadelphiafed.org/surveys-and-data/real-time-data-research/survey-of-professional-forecasters"],
  [/^Closings \(Zillow\)/, "https://www.zillow.com/research/data/"],
  [/^Treasury yields/, "https://www.federalreserve.gov/releases/h15/"],
  [/^Layoffs in the news/, "https://www.gdeltproject.org/"],
  [/^Optimal Blue/, "https://fred.stlouisfed.org/series/OBMMIC30YF"],
  [/^Freddie Mac 30-yr/, "https://fred.stlouisfed.org/series/MORTGAGE30US"],
  [/^MOVE index/, "https://finance.yahoo.com/quote/%5EMOVE/"],
  [/^For-sale starts/, "https://www.census.gov/construction/nrc/index.html"],
  [/^Stock prices|^Market caps/, "https://finance.yahoo.com/"],
  [/^Shares outstanding/, "https://www.sec.gov/edgar/search/"],
];
function fixPages(rows) {
  (rows || []).forEach((r) => {
    if (r.page) return;
    if (r.series) { r.page = "https://fred.stlouisfed.org/series/" + r.series; return; }
    const hit = FIX_PAGES.find((p) => p[0].test(r.name || ""));
    if (hit) r.page = hit[1];
  });
  return rows;
}
// one look at the page: answer a Fix request or an Open-the-source tap
async function fixPoll(wv) {
  let fx = null;
  try { fx = await wv.evaluateJavaScript("window.__takeFix ? window.__takeFix() : null"); } catch (e) {}
  if (fx) {
    let req = {};
    try { req = JSON.parse(fx); } catch (e) {}
    let res = { key: req.key, ok: true };
    if (req.action === "copy") { Pasteboard.copyString(String(req.text || "").replace("__FIX_NAME__", () => Script.name())); res.msg = "Copied. Paste it to Claude."; }
    else if (req.action === "retry") {
      if (!FIX_RETRY) res = { key: req.key, ok: false, msg: "Retry works once the page has finished its first load; try again in a moment." };
      else {
        FIX_FORCE = true;
        try { FRED_FORCE = true; } catch (e) {}
        try { await FIX_RETRY(); res.after = true; }
        catch (e) { res = { key: req.key, ok: false, msg: "Retry failed: " + String((e && e.message) || e).slice(0, 160) }; }
        finally { FIX_FORCE = false; try { FRED_FORCE = false; } catch (e) {} }
      }
    }
    try { await wv.evaluateJavaScript(`window.fixDone && window.fixDone(${JSON.stringify(res)});0`); } catch (e) {}
  }
  let u = null;
  try { u = await wv.evaluateJavaScript("window.__takeOpen ? window.__takeOpen() : null"); } catch (e) {}
  if (u) { try { await Safari.openInApp(u, false); } catch (e) { try { Safari.open(u); } catch (e2) {} } }
}
// ---------- end Fix panel (script) ----------
async function sharePoller(wv, isOpen) {
  const later = [];
  while (isOpen()) {
    await sleep(600);
    if (!isOpen()) break;
    await fixPoll(wv);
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

// ---------- Detail view (shown when the script runs in the app) ----------
// Note: the page script below avoids backticks, backslashes and dollar-brace
// on purpose, because the whole page lives inside a template literal.
const PRINT_PAGE_JS = `
// Share as PDF: 16:9 slides for the dates on screen. 1) the 30-day average with FOMC
// decisions and, when the chart ends today, the futures path and the Fed's dots, with
// tables beside it; 2) SOFR inside the Fed's range; 3) repo stress, two charts side by side.
// Each has a headline that states the point and a dark banner crediting the sources.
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
  var CPATH = [90, 90, 96], CPINK = [214, 60, 130], CCYAN = [0, 140, 200], CGOLD = [196, 140, 0], CORNG = [222, 120, 0], CPURP = [140, 64, 196], CTEAL = [0, 150, 160], CBAND = [94, 92, 230];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var AP = String.fromCharCode(8217);
  function font(bold, size, c) { doc.setFont(FACE, bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(c[0], c[1], c[2]); }
  function longDate(iso) { var p = iso.split("-"); return MON[+p[1] - 1] + " " + (+p[2]) + ", " + p[0]; }
  function my(iso) { return MON[+iso.slice(5, 7) - 1] + " " + AP + iso.slice(2, 4); }
  var P = pts.slice(), first = P[0], last = P[P.length - 1], n = P.length;
  var endsNow = last.date === D.pts[D.pts.length - 1].date;
  var days = (Date.parse(last.date) - Date.parse(first.date)) / 86400000;
  var custom = !document.querySelector("#seg button.on");
  var period = !endsNow ? "From " + longDate(first.date) + " to " + longDate(last.date)
    : custom ? "Over the Period Shown"
    : days <= 10 ? "Over the Past Week" : days <= 45 ? "Over the Past Month" : days <= 120 ? "Over the Past 3 Months" : days <= 240 ? "Over the Past 6 Months" : days <= 500 ? "Over the Past Year" : days <= 1900 ? "Over the Past 5 Years" : "Since " + longDate(first.date).slice(-4);
  var w0 = typeof winT === "function" ? isoOf(winT()[0]) : first.date, wFirst = w0 < first.date ? w0 : first.date;
  var span = longDate(wFirst) + " to " + longDate(last.date);
  var t0 = tOf(wFirst), t1 = tOf(last.date), tSofr = tOf(D.pts[0].date);
  // before SOFR existed (Max reaches back to Dec 2008 for the Fed's charts): shaded, labeled
  function preShade(F) {
    if (tSofr <= t0 + 30 * DAY) return;
    var xa = F.X(t0), xb = F.X(tSofr);
    doc.setFillColor(238, 238, 241); doc.rect(xa, F.T, xb - xa, F.B - F.T, "F");
    if (xb - xa > 70) { font(false, 8.5, [142, 142, 147]); doc.text("SOFR starts " + my(D.pts[0].date).split(AP).join("20"), (xa + xb) / 2, (F.T + F.B) / 2, { align: "center" }); }
  }
  var hasX = !!(X && XB.on && XB.on.k.length);
  var hasRange = hasX && XB.lo.k.length && XB.iorb.k.length, hasRepo = hasX && XB.iorb.k.length && (XB.res.k.length || XB.rrp.k.length);
  var pages = 1 + (hasRange ? 1 : 0) + (hasRepo ? 2 : 0);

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
  function nice(range, target) {
    var raw = range / (target || 5), p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  }
  function scale(vals, minSpan) {
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi - lo < minSpan) { var mid = (hi + lo) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
    var st = nice(hi - lo, 5); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; if (hi === lo) hi = lo + st;
    return { lo: lo, hi: hi, st: st };
  }
  // a chart box on calendar time: grid, left-axis labels, month or year ticks
  function tframe(top, L, R, a, b, sc, fmt, xOf, lift) {
    var F = { L: L, R: R, T: top + 58, B: H - 92 - (lift || 0) };
    F.X = xOf || function (t) { return L + (t - a) / Math.max(1, b - a) * (R - L); };
    F.Y = function (v) { return F.B - (v - sc.lo) / (sc.hi - sc.lo) * (F.B - F.T); };
    doc.setLineWidth(0.5);
    for (var v = sc.lo; v <= sc.hi + sc.st / 2; v += sc.st) {
      var zero = Math.abs(v) < sc.st / 1000;
      if (zero) doc.setDrawColor(150, 150, 155); else doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
      doc.line(F.L, F.Y(v), F.R, F.Y(v));
      font(false, 8.5, GRY); doc.text(fmt(v), F.L - 6, F.Y(v) + 3, { align: "right" });
    }
    doc.setDrawColor(150, 150, 155); doc.line(F.L, F.B, F.R, F.B);
    return F;
  }
  function dateTicks(F, a, b, minGap) {
    var months = (b - a) / (30.4 * DAY), lastX = -99, d = new Date(a);
    d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 12));
    var stepM = months > 30 ? 12 : months > 14 ? 3 : 1;
    if (stepM === 12) d = new Date(Date.UTC(d.getUTCFullYear() + (d.getUTCMonth() ? 1 : 0), 0, 1, 12));
    for (; d.getTime() <= b; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + stepM, 1, 12))) {
      if (stepM === 3 && d.getUTCMonth() % 3) continue;
      var x = F.X(d.getTime());
      if (x - lastX < (minGap || 40) || x < F.L + 8 || x > F.R - 8) continue;
      var lab = stepM === 12 ? String(d.getUTCFullYear()) : MON[d.getUTCMonth()] + (d.getUTCMonth() === 0 || months > 10 ? " " + AP + String(d.getUTCFullYear()).slice(2) : "");
      doc.setDrawColor(150, 150, 155); doc.line(x, F.B, x, F.B + 3);
      font(false, 8.5, GRY); doc.text(lab, x, F.B + 13, { align: "center" }); lastX = x;
    }
  }
  function tline(F, arr, c, w, dash) {
    doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(w); if (doc.setLineJoin) doc.setLineJoin("round");
    if (dash) doc.setLineDashPattern(dash, 0);
    for (var i = 1; i < arr.length; i++) doc.line(F.X(arr[i - 1][0]), F.Y(arr[i - 1][1]), F.X(arr[i][0]), F.Y(arr[i][1]));
    if (dash) doc.setLineDashPattern([], 0);
  }
  function endLabels(F, items, dx) {
    items.sort(function (p, q) { return p.y - q.y; });
    for (var k = 1; k < items.length; k++) if (items[k].y - items[k - 1].y < 13) items[k].y = items[k - 1].y + 13;
    items.forEach(function (it) { font(true, 10, it.c); doc.text(it.t, F.R + (dx || 8), it.y + 3.5); });
  }
  function legend(F, items, cx) {
    var y = F.B + 30, total = 0;
    font(false, 9, INK);
    items.forEach(function (it) { it.w = doc.getTextWidth(it.t); total += 22 + it.w + 22; });
    var x = cx - (total - 22) / 2;
    items.forEach(function (it) {
      if (it.fill) { doc.setFillColor(it.fill[0], it.fill[1], it.fill[2]); doc.rect(x + 2, y - 7, 12, 8, "F"); }
      else { doc.setLineWidth(it.lw || 2); doc.setDrawColor(it.c[0], it.c[1], it.c[2]); if (it.dash) doc.setLineDashPattern(it.dash, 0); doc.line(x, y - 3, x + 16, y - 3); doc.setLineDashPattern([], 0); }
      font(false, 9, INK); doc.text(it.t, x + 22, y); x += 22 + it.w + 22;
    });
  }
  // a plain-language line under a chart, below its legend
  function plain(F, P, cx, w) {
    var fix = function (t) { return t.split(String.fromCharCode(8217)).join("'").split(String.fromCharCode(8722)).join("-"); };
    font(false, 8.6, INK);
    var ls = doc.splitTextToSize(fix("Why: " + P.why + " For your lines: " + P.you), w);
    if (ls.length > 3) ls = doc.splitTextToSize(fix("For your lines: " + P.you), w).slice(0, 3);
    doc.text(ls, cx, F.B + 46, { align: "center", lineHeightFactor: 1.25 });
  }
  function banner(page, src) {
    var bh = 44, by = H - bh;
    doc.setFillColor(28, 28, 30); doc.rect(0, by, W, bh, "F");
    doc.setFillColor(201, 162, 39); doc.rect(W - 176, by + 6, 2, bh - 12, "F");
    font(false, 7.2, [235, 235, 240]);
    doc.text(doc.splitTextToSize(src, W - 176 - 40 - 110), 28, by + 13);
    font(false, 7.5, [200, 200, 205]);
    doc.text("Data through " + longDate(last.date), W - 188, by + 20, { align: "right" });
    doc.text(page + " of " + pages, W - 188, by + 31, { align: "right" });
    font(true, 12.5, [255, 255, 255]);
    doc.text("SOFR", W - 162, by + 20);
    doc.text("30-Day Average", W - 162, by + 34);
  }
  function bpsW(v) { var r = Math.round(v); return Math.abs(r) + " bps"; }
  function series(src, f) {
    var out = [];
    src.k.forEach(function (d) { var t = tOf(d); if (t < t0 - 8 * DAY || t > t1) return; var v = f ? f(d, src.o[d]) : src.o[d]; if (v != null && isFinite(v)) out.push([Math.max(t, t0), v]); });
    return out;
  }
  var whiteTxt = function (txt, x, y, c, align) { font(true, 9.5, c); var tw = doc.getTextWidth(txt), x0 = align === "right" ? x - tw : x; doc.setFillColor(255, 255, 255); doc.rect(x0 - 2, y - 9, tw + 4, 12, "F"); doc.text(txt, x0, y); };

  // ---- 1. The 30-day average, FOMC decisions, and where futures and the Fed put it ----
  var FU = endsNow ? FUTC || futModel() : null, lastV = last.v;
  var top, chg = Math.round((last.v - first.v) * 100);
  if (FU) {
    var lp = FU.pts[FU.pts.length - 1], d1 = Math.round((lp[1] - lastV) * 100), dotEnd = FU.dots.length ? FU.dots[FU.dots.length - 1] : null;
    var hl1 = "Futures Put 30-Day SOFR at " + lp[1].toFixed(2) + "% by " + my(isoOf(lp[0])) + ", " + (d1 === 0 ? "Even With" : bpsW(d1) + (d1 < 0 ? " Below" : " Above")) + " Today" +
      (dotEnd ? "; the Fed" + AP + "s End-" + AP + dotEnd.y.slice(2) + " Median Dot Implies " + dotEnd.v.toFixed(2) + "%" : "");
    font(true, 16, INK); // the smallest size headline() tries: if it still wraps, say it shorter
    if (dotEnd && doc.splitTextToSize(hl1, W - 72).length > 1) hl1 = "Futures Put 30-Day SOFR at " + lp[1].toFixed(2) + "% by " + my(isoOf(lp[0])) + "; the Fed" + AP + "s End-" + AP + dotEnd.y.slice(2) + " Dot Implies " + dotEnd.v.toFixed(2) + "%";
    top = headline(hl1);
  } else top = headline("30-Day SOFR at " + lastV.toFixed(2) + "%, " + (chg === 0 ? "Unchanged " : (chg > 0 ? "Up " : "Down ") + Math.abs(chg) + " bps ") + period);
  var withTab = !!(FU && X.path);
  var L1 = 70, R1 = withTab ? W - 262 : W - 110;
  titles(top, "30-Day Average SOFR" + (FU ? " and the Path Ahead" : ""), "Daily, % · " + span + (FU ? " · then fed funds futures as SOFR to " + my(isoOf(FU.t1)) : "") + " · ticks: FOMC decisions", (L1 + R1) / 2);
  var v1 = P.map(function (p) { return p.v; });
  if (FU) { FU.pts.forEach(function (q) { v1.push(q[1]); }); FU.dots.forEach(function (q) { v1.push(q.v); }); }
  v1.push(Math.min.apply(null, v1) - 0.04); // room under the lowest point for its label and the meeting ticks
  var sc1 = scale(v1, 0.3), hW = FU ? (R1 - L1) * (t1 - t0) / Math.max(DAY, FU.t1 - t0) : R1 - L1;
  var x1 = function (t) { return t <= t1 ? L1 + (t - t0) / Math.max(1, t1 - t0) * hW : L1 + hW + (t - t1) / (FU.t1 - t1) * (R1 - L1 - hW); };
  var F1 = tframe(top, L1, R1, t0, FU ? FU.t1 : t1, sc1, function (v) { return v.toFixed(2) + "%"; }, x1);
  preShade(F1);
  dateTicks({ X: function (t) { return t <= t1 ? x1(t) : -999; }, L: L1, R: L1 + hW, B: F1.B }, t0, t1, 40);
  // decisions
  DEC.forEach(function (dc) { var t = tOf(dc.date) + DAY; if (t < t0 || t > t1) return; var c = dc.move > 0 ? [214, 48, 40] : dc.move < 0 ? [30, 160, 70] : [120, 120, 126]; doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(dc.move ? 2 : 1.4); doc.line(F1.X(t), F1.B - (dc.move ? 10 : 7), F1.X(t), F1.B); });
  tline(F1, P.map(function (p) { return [tOf(p.date), p.v]; }), INK, 2.2);
  var lx1 = F1.X(t1), ly1 = F1.Y(lastV);
  if (FU) {
    doc.setDrawColor(150, 150, 155); doc.setLineWidth(0.6); doc.setLineDashPattern([2, 2], 0); doc.line(lx1, F1.T, lx1, F1.B); doc.setLineDashPattern([], 0);
    font(false, 8, GRY); doc.text("Ahead", lx1 + 4, F1.T + 8);
    FU.meets.forEach(function (mt) { var xx = F1.X(tOf(mt.date)); doc.setDrawColor(160, 160, 165); doc.setLineWidth(1); doc.line(xx, F1.B - 5, xx, F1.B); });
    tline(F1, [[t1, lastV]].concat(FU.pts.filter(function (q, k) { return k % 8 === 0 || k === FU.pts.length - 1; }).map(function (q) { return [q[0], q[1]]; })), CPATH, 1.8, [4, 3]);
    font(false, 8.5, GRY); doc.text(my(isoOf(FU.t1)), F1.R, F1.B + 13, { align: "right" });
    var ex1 = F1.X(lp[0]), ey1 = F1.Y(lp[1]);
    doc.setFillColor(CPATH[0], CPATH[1], CPATH[2]); doc.circle(ex1, ey1, 2.4, "F");
    whiteTxt("Futures " + lp[1].toFixed(2) + "%", ex1, ey1 + (lp[1] < lastV ? 15 : -8), CPATH, "right");
    // dot labels: under the dot, running away from today so they don't sit on today's value
    FU.dots.forEach(function (dt) { var xx = F1.X(dt.t), yy = F1.Y(dt.v), early = xx - lx1 < (F1.R - lx1) / 2; doc.setDrawColor(CPINK[0], CPINK[1], CPINK[2]); doc.setLineWidth(1.6); doc.setFillColor(255, 255, 255); doc.circle(xx, yy, 3.4, "FD"); whiteTxt("Fed " + AP + dt.y.slice(2) + " " + dt.v.toFixed(2) + "%", early ? xx + 2 : xx - 2, yy + 15, CPINK, early ? "left" : "right"); });
  }
  doc.setDrawColor(INK[0], INK[1], INK[2]); doc.setLineWidth(1.6); doc.setFillColor(255, 255, 255); doc.circle(lx1, ly1, 3.4, "FD");
  whiteTxt(lastV.toFixed(2) + "%", lx1 - 7, ly1 - 8, INK, "right");
  if (!FU) font(false, 8.5, GRY);
  legend(F1, [{ t: "30-day average", c: INK, lw: 2.2 }].concat(FU ? [{ t: "Futures, as SOFR", c: CPATH, lw: 1.8, dash: [4, 3] }, { t: "Fed dot, as SOFR", c: CPINK, lw: 1.6 }] : [])
    .concat([{ t: "FOMC ticks: cut green, hike red, hold gray", c: [120, 120, 126], lw: 1.4 }]), W / 2);
  if (withTab) {
    var tl = R1 + 34, tr = W - 34, ty = F1.T - 6, cw = 44;
    font(true, 10.5, INK); doc.text("Futures by Meeting", tl, ty);
    font(false, 8, GRY); doc.text("Overnight SOFR after each meeting, %", tl, ty + 11);
    ty += 26;
    ["Now", "vs 1 mo"].forEach(function (hd, j) { font(true, 8.5, GRY); doc.text(hd, tr - (1 - j) * cw, ty, { align: "right" }); });
    doc.setDrawColor(RULE[0], RULE[1], RULE[2]); doc.setLineWidth(0.6); doc.line(tl, ty + 4, tr, ty + 4);
    X.path.meetings.forEach(function (m, k) {
      var yy = ty + 16 + k * 13.5, dv = m.mo == null ? null : Math.round((m.sofr - m.mo) * 100);
      font(k === 0, 9.2, INK); doc.text(my(m.date), tl, yy);
      doc.text(m.sofr.toFixed(2), tr - cw, yy, { align: "right" });
      font(false, 9.2, dv == null ? GRY : dv > 0 ? [214, 48, 40] : dv < 0 ? [30, 140, 60] : GRY);
      doc.text(dv == null ? "-" : (dv > 0 ? "+" : dv < 0 ? "-" : "") + Math.abs(dv), tr, yy, { align: "right" });
    });
    ty += 16 + X.path.meetings.length * 13.5 + 14;
    if (X.dots && X.dots.length) {
      var y0 = +(X.today || "2026").slice(0, 4), yrs = [String(y0), String(y0 + 1)], rounds = X.dots.slice(-3).reverse();
      font(true, 10.5, INK); doc.text("Fed" + AP + "s Median Dot", tl, ty);
      font(false, 8, GRY); doc.text("Fed funds at year-end, %, by round", tl, ty + 11);
      ty += 26;
      yrs.forEach(function (y, j) { font(true, 8.5, GRY); doc.text("End " + AP + y.slice(2), tr - (1 - j) * cw, ty, { align: "right" }); });
      doc.setDrawColor(RULE[0], RULE[1], RULE[2]); doc.line(tl, ty + 4, tr, ty + 4);
      rounds.forEach(function (r, k) {
        var yy = ty + 16 + k * 13.5, c = k ? [170, 110, 140] : CPINK;
        font(!k, 9.2, c); doc.text(my(r.asOf), tl, yy);
        yrs.forEach(function (y, j) { var v = r.vals[y]; doc.text(v == null ? "-" : v.toFixed(2), tr - (1 - j) * cw, yy, { align: "right" }); });
      });
    }
  }
  banner(1, "Sources: 30-day average SOFR (SOFR30DAYAVG), Federal Reserve Bank of New York via FRED; FOMC decisions from the Fed" + AP + "s target range (DFEDTARU) and meeting calendar." +
    (FU ? " Path: CBOT 30-day fed funds futures (prices via Yahoo, " + (X.path.day ? longDate(X.path.day) : "") + "), meeting by meeting as in CME FedWatch, plus SOFR" + AP + "s 20-day average gap to the effective fed funds rate (" + (X.path.spread >= 0 ? "+" : "") + Math.round(X.path.spread * 100) + " bps), averaged over 30 days. Dots: FOMC Summary of Economic Projections median (FEDTARMD), plus SOFR" + AP + "s recent gap to the range midpoint." : ""));

  // ---- 2. SOFR inside the Fed's range ----
  var pg = 1;
  if (hasRange) {
    doc.addPage([W, H], "landscape"); pg++;
    var onL = onOrBefore(XB.on.o, XB.on.k, last.date), loL = onOrBefore(XB.lo.o, XB.lo.k, last.date), upL = onOrBefore(XB.up.o, XB.up.k, last.date), ioL = onOrBefore(XB.iorb.o, XB.iorb.k, last.date);
    if (onL && loL && upL && ioL) {
      var pos = (onL.v - loL.v) / Math.max(0.01, upL.v - loL.v), dI = Math.round((onL.v - ioL.v) * 100);
      var where = onL.v > upL.v ? "Above the Fed" + AP + "s " : onL.v < loL.v ? "Below the Fed" + AP + "s " : pos >= 0.75 ? "in the Top Quarter of the Fed" + AP + "s " : pos >= 0.5 ? "in the Upper Half of the Fed" + AP + "s " : pos >= 0.25 ? "in the Lower Half of the Fed" + AP + "s " : "in the Bottom Quarter of the Fed" + AP + "s ";
      top = headline("Overnight SOFR at " + onL.v.toFixed(2) + "%, " + (dI === 0 ? "Even With IORB" : bpsW(dI) + (dI > 0 ? " Above" : " Below") + " IORB") + ", " + where + loL.v.toFixed(2) + "–" + upL.v.toFixed(2) + "% Range");
    } else top = headline("SOFR Inside the Fed" + AP + "s Target Range");
    titles(top, "SOFR Inside the Fed" + AP + "s Range", "Daily, % · " + span, W / 2);
    var sOn = series(XB.on), sIo = series(XB.iorb), s30 = P.map(function (p) { return [tOf(p.date), p.v]; }), sLo = series(XB.lo), vals2 = [];
    sOn.concat(sIo, s30, sLo).forEach(function (q) { vals2.push(q[1]); });
    XB.up.k.forEach(function (d) { var t = tOf(d); if (t >= t0 && t <= t1) vals2.push(XB.up.o[d]); });
    var F2 = tframe(top, 70, W - 110, t0, t1, scale(vals2, 0.3), function (v) { return v.toFixed(2) + "%"; });
    dateTicks(F2, t0, t1, 40);
    // the band, as daily slivers
    doc.setFillColor(220, 220, 248);
    for (var i2 = 1; i2 < sLo.length; i2++) { var u2 = onOrBefore(XB.up.o, XB.up.k, isoOf(sLo[i2 - 1][0])); if (!u2) continue; var xa = F2.X(sLo[i2 - 1][0]), xb = F2.X(sLo[i2][0]); doc.rect(xa, F2.Y(u2.v), Math.max(0.6, xb - xa + 0.3), F2.Y(sLo[i2 - 1][1]) - F2.Y(u2.v), "F"); }
    tline(F2, sIo, CGOLD, 1.4, [4, 3]);
    tline(F2, sOn, CCYAN, 1);
    tline(F2, s30, INK, 2.2);
    var e2 = [];
    if (sIo.length) e2.push({ y: F2.Y(sIo[sIo.length - 1][1]), t: "IORB " + sIo[sIo.length - 1][1].toFixed(2) + "%", c: CGOLD });
    if (sOn.length) e2.push({ y: F2.Y(sOn[sOn.length - 1][1]), t: sOn[sOn.length - 1][1].toFixed(2) + "%", c: CCYAN });
    e2.push({ y: F2.Y(lastV), t: lastV.toFixed(2) + "%", c: INK });
    endLabels(F2, e2, 8);
    legend(F2, [{ t: "Fed" + AP + "s target range", fill: [220, 220, 248] }, { t: "IORB", c: CGOLD, lw: 1.4, dash: [4, 3] }, { t: "Overnight SOFR", c: CCYAN, lw: 1 }, { t: "30-day average", c: INK, lw: 2.2 }], W / 2);
    banner(pg, "Sources: Federal Reserve Bank of New York (SOFR, SOFR30DAYAVG) and Board of Governors (target range DFEDTARL/DFEDTARU, interest on reserve balances IORB; before Jul 29, 2021, IOER), via FRED. IORB is what the Fed pays banks on reserves; overnight SOFR above it means repo cash is scarce enough that lending it beats parking it at the Fed.");
  }

  // ---- 3 and 4. Repo stress, one slide per chart, each with its own glyph key ----
  // the key column: glyphs drawn small, today's pattern outlined, a short line each
  function keyColumn(topY, title, items, nowK, isCash, foot) {
    var kx = W - 236, kw = W - 30 - kx, ky = topY + 30;
    font(true, 11, INK); doc.text(title, kx, ky); ky += 16;
    items.forEach(function (Pt) {
      var on = Pt.k === nowK, gx = kx + 2, gy = ky, gw = 40, gh = 22;
      if (on) { doc.setDrawColor(201, 162, 39); doc.setLineWidth(1.2); doc.roundedRect(kx - 4, ky - 4, kw + 8, gh + 8, 3, 3, "S"); }
      if (isCash) {
        doc.setDrawColor(150, 150, 155); doc.setLineWidth(0.5); doc.setLineDashPattern([1.5, 1.5], 0); doc.line(gx, gy + gh, gx + gw, gy + gh); doc.setLineDashPattern([], 0);
        var gpl = function (arr, c, lw) { doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(lw); for (var j = 1; j < 7; j++) doc.line(gx + (j - 1) * gw / 6, gy + arr[j - 1] * gh, gx + j * gw / 6, gy + arr[j] * gh); };
        gpl(Pt.tea, CTEAL, 1.6);
        if (Pt.arrow) {
          var ar = function (x, y, dx, dy) { doc.setDrawColor(CPURP[0], CPURP[1], CPURP[2]); doc.setFillColor(CPURP[0], CPURP[1], CPURP[2]); doc.setLineWidth(1.1); doc.line(x, y, x + dx, y + dy); var L = Math.sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L; doc.triangle(x + dx + ux * 2.5, y + dy + uy * 2.5, x + dx - uy * 2, y + dy + ux * 2, x + dx + uy * 2, y + dy - ux * 2, "F"); };
          if (Pt.arrow === "u") ar(gx + 4, gy + 13, 0, -8); else { ar(gx + 1, gy + 7, 6, 0); ar(gx + 13, gy + 3, 0, 7); }
          font(true, 5.8, CPURP); doc.text("reserves", Pt.arrow === "u" ? gx + 10 : gx + 18, gy + 9);
        }
      } else {
        var Yk = function (v) { return gy + 1 + (42 - v) / 58 * (gh - 2); }, Xk = function (i) { return gx + i * gw / 6; };
        doc.setDrawColor(CGOLD[0], CGOLD[1], CGOLD[2]); doc.setLineWidth(1); doc.setLineDashPattern([2.5, 1.5], 0); doc.line(gx, Yk(0), gx + gw, Yk(0));
        doc.setDrawColor(150, 150, 155); doc.setLineWidth(0.5); doc.setLineDashPattern([1, 1.5], 0);
        if (Pt.q != null) doc.line(Xk(Pt.q), gy, Xk(Pt.q), gy + gh);
        doc.setLineDashPattern([], 0);
        doc.setDrawColor(CORNG[0], CORNG[1], CORNG[2]); doc.setLineWidth(0.9); for (var i5 = 1; i5 < 7; i5++) doc.line(Xk(i5 - 1), Yk(Pt.o[i5 - 1]), Xk(i5), Yk(Pt.o[i5]));
        doc.setDrawColor(CCYAN[0], CCYAN[1], CCYAN[2]); doc.setLineWidth(1.5); for (var i6 = 1; i6 < 7; i6++) doc.line(Xk(i6 - 1), Yk(Pt.b[i6 - 1]), Xk(i6), Yk(Pt.b[i6]));
        font(true, 5.6, CGOLD); doc.text("IORB", gx + gw, Yk(0) + (Pt.b[6] < -5 ? -1.5 : 5.5), { align: "right" });
      }
      font(true, 9, on ? [150, 110, 0] : INK); doc.text(Pt.n + (on ? "  (now)" : ""), gx + gw + 8, ky + 8);
      font(false, 7.6, INK); doc.text(doc.splitTextToSize(Pt.s, kw - gw - 10).slice(0, 2), gx + gw + 8, ky + 18);
      ky += gh + 12;
    });
    font(false, 7, GRY); doc.text(doc.splitTextToSize(foot, kw), kx, ky + 2);
  }
  if (hasRepo) {
    var io = function (d) { var r = onOrBefore(XB.iorb.o, XB.iorb.k, d); return r ? r.v : null; };
    var sSp = series(XB.on, function (d, v) { var i = io(d); return i == null ? null : (v - i) * 100; });
    var s99 = series(XB.p99, function (d, v) { var i = io(d); return i == null ? null : (v - i) * 100; });
    var sRes = series(XB.res, function (d, v) { return v / 1000; }), sRrp = series(XB.rrp);
    var spNow = sSp.length ? sSp[sSp.length - 1][1] : null, rrpNow = sRrp.length ? sRrp[sRrp.length - 1][1] : null, resNow = sRes.length ? sRes[sRes.length - 1][1] : null;
    var PN = priceNow(), CN = cashNow(), CR = W - 290, longV = t1 - t0 > 400 * DAY;

    // 3. The price of cash
    doc.addPage([W, H], "landscape"); pg++;
    var RG = regimeNow();
    var hl3 = PN ? "Overnight Cash: " + PN.n + (RG ? " (Fed Regime: " + RG.n + ")" : "") + ". " + PN.why.charAt(0).toUpperCase() + PN.why.slice(1) : spNow != null ? "Overnight Cash Trades " + bpsW(spNow) + (spNow >= 0 ? " Over" : " Under") + " What the Fed Pays Banks" : "The Price of Cash";
    font(true, 16, INK);
    if (PN && doc.splitTextToSize(hl3, W - 72).length > 2) hl3 = "Overnight Cash: " + PN.n + (RG ? " (Fed Regime: " + RG.n + ")" : "");
    top = headline(hl3.split(String.fromCharCode(8722)).join("-"));
    titles(top, "Is Overnight Cash Cheap or Tight?", "Above zero, cash is getting scarce, and your banks get pickier about lending it.", (64 + CR) / 2);
    var SC3 = spikeCap([{ p: sSp, c: CCYAN, k: "SOFR" }, { p: s99, c: CORNG, k: "99th pct" }], t0, t1);
    var v3 = [0]; sSp.concat(s99).forEach(function (q) { if (!SC3 || q[1] <= SC3.cap) v3.push(q[1]); });
    if (SC3) v3.push(SC3.cap);
    var F3 = tframe(top, 64, CR, t0, t1, scale(v3, 10), function (v) { return String(Math.round(v)); }, null, 34);
    preShade(F3);
    var cl3 = function (arr) { return SC3 ? arr.map(function (q) { return [q[0], Math.min(q[1], SC3.cap)]; }) : arr; };
    dateTicks(F3, t0, t1, 46);
    // month-ends: dotted lines on short views, small axis marks on long ones (quarter-ends taller)
    for (var mt3 = new Date(Date.UTC(new Date(t0).getUTCFullYear(), new Date(t0).getUTCMonth() + 1, 0, 12)); mt3.getTime() < t1; mt3 = new Date(Date.UTC(mt3.getUTCFullYear(), mt3.getUTCMonth() + 2, 0, 12))) {
      var tq = mt3.getTime(); if (tq <= t0) continue;
      var isQ = mt3.getUTCMonth() % 3 === 2;
      if (longV) { if (!isQ) continue; doc.setDrawColor(150, 150, 155); doc.setLineWidth(1); doc.line(F3.X(tq), F3.B - 4, F3.X(tq), F3.B); }
      else { doc.setDrawColor(isQ ? 170 : 205, isQ ? 170 : 205, isQ ? 175 : 210); doc.setLineWidth(0.5); doc.setLineDashPattern([1.5, 2.5], 0); doc.line(F3.X(tq), F3.T, F3.X(tq), F3.B); doc.setLineDashPattern([], 0); }
    }
    doc.setDrawColor(CGOLD[0], CGOLD[1], CGOLD[2]); doc.setLineWidth(1.2); doc.setLineDashPattern([4, 3], 0); doc.line(F3.L, F3.Y(0), F3.R, F3.Y(0)); doc.setLineDashPattern([], 0);
    font(true, 7.5, CGOLD); doc.text("= IORB", F3.L - 6, F3.Y(0) + 10, { align: "right" });
    tline(F3, cl3(s99), CORNG, 0.9);
    tline(F3, cl3(sSp), CCYAN, 1.8);
    if (SC3) SC3.spikes.forEach(function (q) {
      var xx = F3.X(q.t), yt = F3.Y(SC3.cap);
      doc.setFillColor(q.c[0], q.c[1], q.c[2]); doc.triangle(xx - 3.5, yt + 3, xx, yt - 3, xx + 3.5, yt + 3, "F");
      font(true, 8.5, q.c); doc.text(MON[new Date(q.t).getUTCMonth()] + " " + new Date(q.t).getUTCDate() + ", " + new Date(q.t).getUTCFullYear() + ": " + q.txt, xx + 6, yt + 9);
    });
    var e3 = [];
    if (s99.length) e3.push({ y: F3.Y(s99[s99.length - 1][1]), t: (s99[s99.length - 1][1] >= 0 ? "+" : "-") + Math.abs(Math.round(s99[s99.length - 1][1])), c: CORNG });
    if (spNow != null) e3.push({ y: F3.Y(spNow), t: (spNow >= 0 ? "+" : "-") + Math.abs(Math.round(spNow)), c: CCYAN });
    endLabels(F3, e3, 6);
    legend(F3, [{ t: "IORB, what the Fed pays banks (zero)", c: CGOLD, lw: 1.2, dash: [4, 3] }, { t: "SOFR - IORB, bps", c: CCYAN, lw: 1.8 }, { t: "Costliest borrowers - IORB", c: CORNG, lw: 0.9 }], (64 + CR) / 2);
    var RPn = PN && RP.filter(function (x) { return x.k === PN.k; })[0];
    if (RPn) plain(F3, RPn, (64 + CR) / 2, CR - 64);
    keyColumn(top, "For a Warehouse Line", RP, PN && PN.k, false, "Gold dashed = IORB, the Fed's rate on reserves; blue = SOFR; orange = costliest borrowers; gray dotted = month-end. $100M held: 10 bp spike for 5 days = about $1,400; 25 bp margin at renewal = about $250K a year.");
    banner(pg, "Sources: Federal Reserve Bank of New York (SOFR; SOFR 99th percentile, SOFR99) and Board of Governors (interest on reserve balances, IORB), via FRED. Tag: Cash crunch if SOFR is 10+ bps over IORB on 3 of the last 10 days or 15+ away from a month-end; otherwise by the 20-day average (month-end pops are normal): above 0 tight, -5 to 0 normal, below -5 cash everywhere. Before Jul 29, 2021 the Fed's rate on reserves was IOER (spliced in as IORB).");

    // 4. How much excess liquidity is left
    doc.addPage([W, H], "landscape"); pg++;
    var hl4 = CN ? "Excess Liquidity: " + CN.n + ". " + CN.why.charAt(0).toUpperCase() + CN.why.slice(1) : "Excess Liquidity";
    font(true, 16, INK);
    if (CN && doc.splitTextToSize(hl4, W - 72).length > 2) hl4 = "Excess Liquidity: " + CN.n;
    top = headline(hl4.split(String.fromCharCode(8722)).join("-"));
    titles(top, "How Much Excess Liquidity Is Left?", "No excess liquidity = potential for whiplash in overnight rates and your banks' appetite.", (64 + CR) / 2);
    var v4 = sRes.map(function (q) { return q[1]; });
    var F4 = tframe(top, 64, CR - 40, t0, t1, scale(v4.length ? v4 : [0, 1], 50), function (v) { return "$" + (v / 1000).toFixed(2) + "T"; }, null, 34);
    var r4 = sRrp.map(function (q) { return q[1]; }), sr4 = scale([0, 250].concat(r4), 1); sr4.lo = 0;
    var Y4r = function (v) { return F4.B - (v - sr4.lo) / (sr4.hi - sr4.lo) * (F4.B - F4.T); };
    for (var g4 = 0; g4 <= sr4.hi + sr4.st / 2; g4 += sr4.st) { font(false, 8.5, CTEAL); doc.text(g4 >= 1000 ? "$" + (g4 / 1000).toFixed(g4 % 1000 ? 1 : 0) + "T" : "$" + (g4 % 1 ? g4.toFixed(1) : String(g4)) + "B", F4.R + 6, Y4r(g4) + 3); }
    dateTicks(F4, t0, t1, 46);
    tline(F4, sRes, CPURP, 2);
    tline({ X: F4.X, Y: Y4r }, sRrp, CTEAL, 1.6);
    if (resNow != null) { doc.setDrawColor(CPURP[0], CPURP[1], CPURP[2]); doc.setFillColor(255, 255, 255); doc.setLineWidth(1.4); doc.circle(F4.X(t1), F4.Y(resNow), 2.6, "FD"); whiteTxt("$" + (resNow / 1000).toFixed(2) + "T", F4.X(t1) - 6, F4.Y(resNow) - 6, CPURP, "right"); }
    if (rrpNow != null) { doc.setDrawColor(CTEAL[0], CTEAL[1], CTEAL[2]); doc.setFillColor(255, 255, 255); doc.setLineWidth(1.4); doc.circle(F4.X(t1), Y4r(rrpNow), 2.6, "FD"); whiteTxt("$" + (rrpNow >= 100 ? Math.round(rrpNow) : rrpNow.toFixed(1)) + "B", F4.X(t1) - 6, Y4r(rrpNow) + (Y4r(rrpNow) > F4.B - 14 ? -6 : 13), CTEAL, "right"); }
    legend(F4, [{ t: "Bank reserves, $T (left)", c: CPURP, lw: 2 }, { t: "Excess liquidity: money funds' cash parked at the Fed (reverse repo), $B (right)", c: CTEAL, lw: 1.6 }], (64 + CR) / 2);
    var RCn = CN && RPC.filter(function (x) { return x.k === CN.k; })[0];
    if (RCn) plain(F4, RCn, (64 + CR) / 2, CR - 64);
    keyColumn(top, "For a Warehouse Line", RPC, CN && CN.k, true, "Teal = excess liquidity, money funds' cash parked at the Fed (reverse repo), against $0 (dashed). Purple arrows = which way bank reserves are heading, which matters once teal is empty. On the chart the scales differ: read direction, not which line is on top.");
    banner(pg, "Sources: Federal Reserve Bank of New York (overnight reverse repo, RRPONTSYD) and Board of Governors (reserve balances with Federal Reserve Banks, week average WRESBAL, H.4.1), via FRED. Tag on 4-week averages vs 3 months earlier ($50B = a real move): excess liquidity (reverse repo) rising, steady or falling picks the pattern; under $50B it is empty, and then Reserves refilling if reserves are up, else No excess liquidity left.");
  }
  return doc;
};
`;

const DETAIL_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  :root { --bg:#1C1C1E; --fg:#FFFFFF; --gray:#98989F; --rule:#3A3A3C; }
  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  body { margin:0; padding:20px 18px 32px; background:var(--bg); color:var(--fg);
         font-family:-apple-system,system-ui,sans-serif;
         -webkit-user-select:none; user-select:none; }
  .ticker { font-size:28px; font-weight:700; }
  .name { color:var(--gray); font-size:15px; font-weight:600; margin-top:2px; }
  .valrow { display:flex; align-items:baseline; margin-top:14px; }
  .value { font-size:46px; font-weight:600; font-variant-numeric:tabular-nums; }
  .unit { color:var(--gray); font-size:15px; font-weight:600; margin-left:8px; }
  .change { font-size:17px; font-weight:600; margin-left:auto; font-variant-numeric:tabular-nums; }
  .sub { color:var(--gray); font-size:13px; margin-top:2px; min-height:18px;
         font-variant-numeric:tabular-nums; }
  .seg { display:flex; background:#2C2C2E; border-radius:9px; padding:2px; margin:18px 0 12px; }
  .seg button { flex:1; border:0; background:transparent; color:var(--fg); font:inherit;
                font-size:14px; font-weight:600; padding:7px 0; border-radius:7px; }
  .seg button.on { background:#636366; }
  .legend { display:flex; flex-wrap:wrap; margin:0 0 8px; font-size:13px; font-weight:600;
            font-variant-numeric:tabular-nums; }
  .legend i { display:inline-block; width:14px; height:4px; border-radius:2px;
              vertical-align:middle; margin-right:5px; }
  .legend > span { margin:2px 16px 2px 0; }
  .legend span span { color:var(--gray); font-weight:500; margin-left:4px; }
  .legend > span[data-k] { padding:5px 0; }
  .legend > span.off { opacity:0.35; text-decoration:line-through; }
  #chartWrap { position:relative; }
  #chart { display:block; width:100%; height:300px; touch-action:none; }
  #touch { position:absolute; left:0; top:0; right:0; bottom:0; touch-action:none; }
  .stats { display:grid; grid-template-columns:1fr 1fr; gap:0 24px; margin-top:14px; }
  .stat { display:flex; justify-content:space-between; padding:9px 0;
          border-bottom:1px solid var(--rule); font-size:14px;
          font-variant-numeric:tabular-nums; }
  .stat span:first-child { color:var(--gray); }
  .h2 { font-size:20px; font-weight:700; margin:28px 0 10px; }
  .bar { display:flex; height:14px; border-radius:7px; overflow:hidden; margin-bottom:10px; }
  .mixrow { display:grid; grid-template-columns:1fr 64px 64px 64px; padding:9px 0;
            border-bottom:1px solid var(--rule); font-size:14px;
            font-variant-numeric:tabular-nums; }
  .mixrow span { text-align:right; }
  .mixrow span:first-child { text-align:left; }
  .mixrow.head { color:var(--gray); font-size:12px; font-weight:600; }
  .mixrow.total { font-weight:700; border-bottom:0; }
  .dot { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:7px; }
  .note { color:var(--gray); font-size:11px; line-height:1.45; margin-top:16px; }
  .xp { color:#C7C7CC; font-size:13px; line-height:1.5; margin:12px 0 22px; }
  .xp p { margin:0 0 8px; }
  .xp b { color:#FFFFFF; }
  .xp .src { color:var(--gray); font-size:11px; }
  #sched { margin:10px 0 4px; border:1px solid #2C2C2E; border-radius:12px; padding:8px 10px 6px; background:#232325; }
  .schedHead { display:flex; justify-content:space-between; align-items:baseline; font-size:12.5px; margin-bottom:3px; }
  .schedHead span { color:#8E8E93; font-size:10.5px; }
  .schedRow { display:flex; gap:8px; align-items:baseline; font-size:12px; padding:3px 0; border-top:1px solid #2C2C2E; }
  .schedRow:first-of-type { border-top:none; }
  .schedName { flex:1; color:#E5E5EA; line-height:1.25; }
  .schedName i { display:block; font-style:normal; color:#8E8E93; font-size:10.5px; }
  .schedLast { color:#98989F; white-space:nowrap; font-size:11.5px; }
  .schedNext { color:#FFFFFF; font-weight:700; white-space:nowrap; min-width:92px; text-align:right; font-variant-numeric:tabular-nums; }
  .schedNext i { display:block; font-style:normal; font-weight:500; color:#98989F; font-size:10.5px; }
  .schedName i.schedWhy { color:#FFB35C; margin-top:2px; }
  .schedMore { color:#64A8FF; font-size:12px; font-weight:700; text-align:center; padding:5px 0 1px; cursor:pointer; }
  .howBtn { font-size:12.5px; font-weight:700; color:#64A8FF; border:1px solid #64A8FF; border-radius:10px; padding:4px 9px; cursor:pointer; white-space:nowrap; }
  .howWrap { display:none; position:fixed; left:0; top:0; right:0; bottom:0; background:rgba(0,0,0,0.6); z-index:50; overflow-y:auto; -webkit-overflow-scrolling:touch; }
  .howWrap.on { display:block; }
  .howSheet { background:#1C1C1E; margin:40px 10px 30px; border-radius:16px; padding:18px 16px 20px; border:1px solid #3A3A3C; }
  .howSheet h3 { margin:0; font-size:20px; } .howSheet .sub2 { color:#98989F; font-size:12.5px; margin:4px 0 8px; font-weight:400; }
  .howSheet .it { display:flex; gap:10px; margin-top:12px; align-items:flex-start; padding:6px; border-radius:10px; border:1px solid transparent; } .howSheet .gl { flex:0 0 72px; }
  .howSheet .it.now { border-color:#FFD60A; background:rgba(255,214,10,0.06); }
  .howSheet .it b { display:block; font-size:14.5px; color:#FFFFFF; } .howSheet .it span { display:block; color:#C7C7CC; font-size:13px; line-height:1.4; } .howSheet .it span.mn { color:#98989F; font-weight:600; margin:1px 0 3px; }
  .howSheet .done { display:block; text-align:center; margin-top:18px; padding:10px; border-radius:10px; background:#2C2C2E; font-weight:700; color:#64A8FF; cursor:pointer; }
  .nowTag { font-size:13px; font-weight:600; color:#FFD60A; margin-left:6px; }
  .fcrev { margin:10px 0 4px; font-size:13px; font-variant-numeric:tabular-nums; }
  .fcrevT { color:#98989F; font-weight:600; margin-bottom:4px; }
  .fcrev table { border-collapse:collapse; width:100%; }
  .fcrev th { color:#98989F; font-weight:600; text-align:right; padding:3px 2px 3px 6px; border-bottom:1px solid #3A3A3C; }
  .fcrev td { text-align:right; padding:4px 2px 4px 6px; color:var(--rc, #64A8FF); opacity:0.6; }
  .fcrev td:first-child, .fcrev th:first-child { text-align:left; padding-left:0; }
  .fcrev tr.new td { color:var(--rn, #FFFFFF); opacity:1; font-weight:700; }
  .ro { font-size:13px; color:#E5E5EA; min-height:36px; margin:2px 0 6px; font-variant-numeric:tabular-nums; line-height:1.4; }
  .cw { position:relative; }
  .xc { display:block; width:100%; height:190px; }
  .xt { position:absolute; left:0; top:0; right:0; bottom:0; touch-action:pan-y; } /* one finger scrolls the page; two pinch */
  .sub2 { color:#98989F; font-size:13px; font-weight:600; margin:14px 0 2px; }
  html, body { -webkit-text-size-adjust:100%; text-size-adjust:100%; }
  @media (max-width: 360px) {
    body { padding:16px 12px 28px; }
    .ticker { font-size:24px; }
    .value { font-size:38px; }
    .seg button { font-size:12px; }
    .stats { gap:0 14px; }
    .stat { font-size:13px; }
    .mixrow { grid-template-columns:1fr 52px 52px 52px; font-size:13px; }
  }
</style>
</head>
<body>
  <div class="ticker" id="ticker"></div>
  <div class="name" id="name"></div>
  <div id="staleNote" style="display:none;color:#FF9F0A;font-size:13px;font-weight:600;margin-top:6px"></div>
  <div id="sched" style="display:none"></div>
  <div class="valrow">
    <span class="value" id="value"></span><span class="unit" id="unit"></span>
    <span class="change" id="change"></span>
  </div>
  <div class="sub" id="sub"></div>

  <div class="seg" id="seg">
    <button data-r="1W">1W</button>
    <button data-r="1M">1M</button>
    <button data-r="3M">3M</button>
    <button data-r="6M">6M</button>
    <button data-r="1Y">1Y</button>
    <button data-r="5Y">5Y</button>
    <button data-r="Max">Max</button>
  </div>

  <div class="seg" id="viewSeg" style="display:none; margin-top:-4px">
    <button data-v="change" class="on">Change</button>
    <button data-v="levels">Levels</button>
  </div>

  <div class="legend" id="legend"></div>

  <div id="chartWrap">
    <svg id="chart" xmlns="http://www.w3.org/2000/svg"></svg>
    <div id="touch"></div>
  </div>
  <div class="legend" id="aheadKey" style="display:none;margin-top:6px"></div>

  <div class="stats" id="stats"></div>

  <div id="mix" style="display:none">
    <div class="h2">Market mix</div>
    <div class="bar" id="mixBar"></div>
    <div id="mixRows"></div>
    <div class="note" id="mixNote"></div>
  </div>

  <div id="callBox" style="display:none">
    <div class="h2">How the call has moved</div>
    <div id="calls"></div>
    <div class="note" id="callNote"></div>
  </div>

  <div id="rangeBox" style="display:none">
    <div class="h2">SOFR inside the Fed’s range</div>
    <div class="ro" id="ro2"></div>
    <div class="cw"><svg class="xc" id="c2"></svg><div class="xt" id="t2"></div></div>
    <div class="legend" id="lg2" style="margin-top:6px"></div>
    <div class="xp" id="n2"></div>
  </div>

  <div id="repoBox" style="display:none">
    <div class="h2">Is overnight cash cheap or tight?</div>
    <div class="note" style="margin:2px 0 4px">Above zero, cash is getting scarce, and your banks get pickier about lending it. (SOFR minus what the Fed pays banks on reserves, IORB, in bps.)</div>
    <div style="margin:4px 0 2px;display:flex;align-items:center;gap:10px"><span class="howBtn" id="priceHow">How to read</span><span class="nowTag" id="priceNow" style="margin-left:0"></span></div>
    <div class="nowTag" id="regimeNow" style="margin:2px 0 2px;color:#E5E5EA;font-weight:600"></div>
    <div class="ro" id="ro3"></div>
    <div class="cw"><svg class="xc" id="c3"></svg><div class="xt" id="t3"></div></div>
    <div class="legend" id="lg3" style="margin-top:6px"></div>
    <div class="xp" id="n3"></div>
    <div class="h2">How much excess liquidity is left?</div>
    <div class="note" style="margin:2px 0 4px">No excess liquidity = potential for whiplash in overnight rates and your banks’ appetite.</div>
    <div style="margin:4px 0 2px;display:flex;align-items:center;gap:10px"><span class="howBtn" id="cashHow">How to read</span><span class="nowTag" id="cashNow" style="margin-left:0"></span></div>
    <div class="ro" id="ro4"></div>
    <div class="cw"><svg class="xc" id="c4"></svg><div class="xt" id="t4"></div></div>
    <div class="legend" id="lg4" style="margin-top:6px"></div>
    <div class="xp" id="n4"></div>
  </div>

  <div class="note" id="note"></div>
  <div class="howWrap" id="howWrap"><div class="howSheet" id="howSheet"></div></div>

<script>
var D = __DATA__;
var GREEN = "#5FC663", RED = "#EB4D3D";
var MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var DAYS = { "1W": 7, "1M": 30, "3M": 91, "6M": 182, "1Y": 365, "5Y": 1826, "Max": 99999 };
// No moving averages on this chart: the 30-day average is already an average
var MAS = [];
var UNIT_SUFFIX = D.unit === "%" ? "%" : " " + D.unit;
var svg = document.getElementById("chart");
var pts = [], mas = [], geo = null, color = GREEN;

function el(id) { return document.getElementById(id); }
// "Oct 2", plus the year when it differs from the latest point's year
var LAST_YEAR = D.pts[D.pts.length - 1].date.slice(0, 4);
function fmtDate(s) {
  var p = s.split("-");
  return MONTHS[+p[1] - 1] + " " + (+p[2]) + (p[0] !== LAST_YEAR ? ", " + p[0] : "");
}
function shiftDate(s, days) {
  var d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
// Value in the chart's own units, plain hyphen for negatives, never "-0"
function fmtV(v) {
  var s = Math.abs(v).toFixed(D.dec);
  return (v < 0 && parseFloat(s) !== 0 ? "-" : "") + s;
}
// A change between two values, in the change units (bps)
function fmtC(delta) {
  var c = delta * D.chg.scale;
  var s = Math.abs(c).toFixed(D.chg.dec);
  var zero = parseFloat(s) === 0;
  return (zero ? "" : c > 0 ? "+" : "-") + s + " " + D.chg.unit;
}
function colorFor(delta) {
  var bad = D.upIsGood ? delta < 0 : delta > 0;
  return bad ? RED : GREEN;
}

// Simple moving average over the full history; null until n points exist.
function sma(values, n) {
  var out = [], sum = 0;
  for (var i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    out.push(i >= n - 1 ? sum / n : null);
  }
  return out;
}
var ALL_VALS = D.pts.map(function (p) { return p.v; });

// What gets drawn over the main line: the payload's own lines (one per
// product) when it has them, otherwise the three moving averages.
var LINE_MODE = !!(D.lines && D.lines.length);
// Band mode: two rate lines on a left axis with the gap between them shaded,
// and the main value (the gap itself) as a line on the right axis.
var BAND = D.band || null;
// Band mode has two views of the rates on the left axis:
//   "change": both rates as bps change since the start of the range, so the
//             gap that opens between them is the change in the spread
//   "levels": the actual rate levels, in percent
var bandView = BAND && BAND.view ? BAND.view : "change"; // the payload picks the opening view
var OVERLAYS = BAND
  ? []
  : LINE_MODE
  ? D.lines.map(function (l) {
      return {
        label: l.label,
        color: l.color,
        all: D.pts.map(function (p) {
          var v = p[l.key];
          return v === undefined || v === null ? null : v;
        })
      };
    })
  : MAS.map(function (m) {
      return { label: m.label, color: m.color, all: sma(ALL_VALS, m.n) };
    });
// Lines switched off by tapping their legend entry. Resets each time the chart opens.
var HIDDEN = OVERLAYS.map(function () { return false; });
// In line mode the main line is bold white so it stands apart from the colored lines.
var MAIN_WHITE = "#FFFFFF";

function legend(i) {
  var html = "";
  if (BAND) {
    var bp = pts[i];
    var tail = function (key) {
      if (bandView !== "change") return "";
      var c = Math.round((bp[key] - pts[0][key]) * 100);
      return " (" + (c > 0 ? "+" : c < 0 ? "-" : "") + Math.abs(c) + ")";
    };
    var items = [
      [BAND.top.color, BAND.top.label, bp[BAND.top.key].toFixed(2) + tail(BAND.top.key)],
      [BAND.bottom.color, BAND.bottom.label, bp[BAND.bottom.key].toFixed(2) + tail(BAND.bottom.key)],
      [color, BAND.label, fmtV(bp.v)]
    ];
    for (var b = 0; b < items.length; b++) {
      html += '<span><i style="background:' + items[b][0] + '"></i>' + items[b][1] +
              '<span>' + items[b][2] + '</span></span>';
    }
    el("legend").innerHTML = html;
    return;
  }
  for (var k = 0; k < OVERLAYS.length; k++) {
    var v = mas[k][i];
    html += '<span data-k="' + k + '"' + (HIDDEN[k] ? ' class="off"' : '') +
            '><i style="background:' + OVERLAYS[k].color + '"></i>' + OVERLAYS[k].label +
            '<span>' + (v === null ? "n/a" : fmtV(v)) + '</span></span>';
  }
  el("legend").innerHTML = html;
  el("legend").style.display = html ? "" : "none";
}

// Header shows the latest point, or the point under your finger while scrubbing.
function header(i) {
  if (i === null) i = pts.length - 1;
  var p = pts[i];
  legend(i);
  var delta = p.v - pts[0].v;
  el("value").textContent = fmtV(p.v);
  el("change").textContent = fmtC(delta);
  el("change").style.color = colorFor(delta);
  var sub = fmtDate(p.date);
  var dn = typeof decNear === "function" ? decNear(p.date) : null;
  if (dn) sub += "  ·  " + decText(dn);
  for (var k = 0; k < D.legs.length; k++) {
    var lv = p[D.legs[k].key];
    var txt = (lv === undefined || lv === null) ? "n/a" : lv.toFixed(2) + "%";
    if (D.legs.length <= 2) sub += "  ·  " + D.legs[k].label + " " + txt;
    el("leg" + k).textContent = txt;
  }
  el("sub").textContent = sub;
}

// The chart shows a window of the full history: D.pts[win.a .. win.b].
// Range buttons set it; pinching (where enabled) reshapes it freely.
var N = D.pts.length;
var win = { a: 0, b: N - 1 };
// Business days before SOFR existed, back to Dec 2008 (when the Fed's target became a range).
// With the Fed's longer series loaded, the window can reach into them (negative indexes):
// the main chart shades that stretch, and the Fed's charts below fill it.
var PRE = [];
(function () {
  var t = Date.parse("2008-12-01T12:00:00Z"), end = Date.parse(D.pts[0].date + "T12:00:00Z");
  for (; t < end; t += 864e5) { var wd = new Date(t).getUTCDay(); if (wd && wd < 6) PRE.push(new Date(t).toISOString().slice(0, 10)); }
})();
function LO() {
  if (!X || !XB || !XB.lo || !XB.lo.k || !XB.lo.k.length || XB.lo.k[0] >= D.pts[0].date) return 0;
  var k = 0; while (k < PRE.length && PRE[k] < XB.lo.k[0]) k++; // from the first day the Fed's range is on hand
  return -(PRE.length - k);
}
function dateAt(i) { return i >= 0 ? D.pts[Math.min(i, N - 1)].date : PRE[Math.max(0, PRE.length + i)]; }
var curRange = "3M";
var MIN_WIN_SPAN = 4; // never zoom in past five points, about a week

function highlight(r) {
  var btns = document.querySelectorAll("#seg button");
  for (var b = 0; b < btns.length; b++) {
    btns[b].className = btns[b].getAttribute("data-r") === r ? "on" : "";
  }
}

function applyWindow(a, b) {
  a = Math.max(LO(), Math.round(a));
  b = Math.max(1, Math.min(N - 1, Math.round(b))); // always at least two SOFR days in view
  if (b - a < 1) a = b - 1;
  win.a = a; win.b = b;
  pts = D.pts.slice(Math.max(0, a), b + 1);
  mas = OVERLAYS.map(function (o) { return o.all.slice(Math.max(0, a), b + 1); });

  var vals = pts.map(function (p) { return p.v; });
  var hi = Math.max.apply(null, vals), lo = Math.min.apply(null, vals);
  var avg = vals.reduce(function (s, v) { return s + v; }, 0) / vals.length;
  var delta = pts[pts.length - 1].v - pts[0].v;
  color = colorFor(delta);

  el("sHigh").textContent = fmtV(hi) + UNIT_SUFFIX;
  el("sLow").textContent = fmtV(lo) + UNIT_SUFFIX;
  el("sAvg").textContent = fmtV(avg) + UNIT_SUFFIX;
  el("sChg").textContent = fmtC(delta);
  el("sChg").style.color = color;

  render();
  header(null);
  // the charts below follow the same dates (redrawn once a pinch settles)
  clearTimeout(window.__xTimer);
  if (X && XLIVE) renderXCharts(); // a pinch on one of them: redraw as it goes
  else window.__xTimer = setTimeout(function () { if (X) renderXCharts(); }, 120);
}
var XLIVE = false;

function select(r) {
  curRange = r;
  var lastDate = D.pts[N - 1].date;
  var from = shiftDate(lastDate, DAYS[r]);
  var start = 0;
  while (start < N - 2 && D.pts[start].date < from) start++;
  if (r === "Max") start = LO(); // as far back as the Fed's charts go
  highlight(r);
  applyWindow(start, N - 1);
}

function render() {
  var w = svg.clientWidth || 340, h = svg.clientHeight || 300;
  // Scale to fit if the real width turns out different, until refit redraws
  svg.setAttribute("viewBox", "0 0 " + w + " " + h);
  svg.setAttribute("preserveAspectRatio", "xMinYMin meet");
  var m = { l: BAND ? 38 : 4, r: 40, t: 10, b: 24 };
  // where SOFR is headed: drawn to the right of today when the chart ends at the latest day
  FUTC = !BAND && win.b === N - 1 && typeof futModel === "function" ? futModel() : null;
  var vals = pts.map(function (p) { return p.v; });
  if (FUTC) { FUTC.pts.forEach(function (q) { vals.push(q[1]); }); FUTC.dots.forEach(function (q) { vals.push(q.v); }); }
  // Scale to the main line and every overlay line in view
  for (var a = 0; a < mas.length; a++) {
    if (HIDDEN[a]) continue; // hidden lines don't stretch the axis
    for (var j = 0; j < mas[a].length; j++) {
      if (mas[a][j] !== null) vals.push(mas[a][j]);
    }
  }
  var hi = Math.max.apply(null, vals), lo = Math.min.apply(null, vals);
  var pad = (hi - lo) * 0.1; hi += pad; lo -= pad;
  // Enforce the minimum axis height, centered on the data
  if (hi - lo < D.minSpan) {
    var mid = (hi + lo) / 2;
    hi = mid + D.minSpan / 2;
    lo = mid - D.minSpan / 2;
  }
  // history and the part ahead share one calendar scale (business days spread evenly on the left)
  var t0w = tOf(dateAt(win.a)), plotW = w - m.l - m.r, histW = FUTC ? Math.round(plotW * (FUTC.t0 - t0w) / Math.max(DAY, FUTC.t1 - t0w)) : plotW;
  var off = Math.max(0, -win.a), slots = Math.max(1, win.b - win.a); // window slots before SOFR's first day
  var x = function (i) { return m.l + (i + off) * histW / slots; };
  var y = function (v) { return m.t + (hi - v) / (hi - lo) * (h - m.t - m.b); };
  var xf = FUTC ? function (t) { return m.l + histW + (t - FUTC.t0) / (FUTC.t1 - FUTC.t0) * (plotW - histW); } : null;
  geo = { x: x, y: y, w: w, h: h, m: m, hw: histW, xf: xf, off: off, slots: slots };

  var s = "";
  if (off > 0) {
    // before SOFR existed: shaded, labeled
    var sx = x(0);
    s += '<rect x="' + m.l + '" y="' + m.t + '" width="' + Math.max(0, sx - m.l).toFixed(1) + '" height="' + (h - m.t - m.b) + '" fill="#2C2C2E"/>';
    if (sx - m.l > 90) s += '<text x="' + ((m.l + sx) / 2).toFixed(1) + '" y="' + ((h - m.b + m.t) / 2).toFixed(1) + '" fill="#8E8E93" font-size="11" text-anchor="middle">SOFR starts ' + MONTHS[+D.pts[0].date.slice(5, 7) - 1] + " " + D.pts[0].date.slice(0, 4) + "</text>";
  }
  s += '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
       '<stop offset="0" stop-color="' + color + '" stop-opacity="0.12"/>' +
       '<stop offset="1" stop-color="' + color + '" stop-opacity="0"/>' +
       '</linearGradient></defs>';

  // Gridlines on round numbers, labels on the right like Stocks.
  // Steps are in bps; a percent chart uses the same steps divided by 100.
  var u = D.unit === "%" ? 0.01 : 1;
  var span = (hi - lo) / u;
  var step = (span <= 60 ? 10 : span <= 150 ? 25 : span <= 300 ? 50 : 100) * u;
  // Band mode: right-axis numbers take the main line's color and get no
  // gridlines of their own, so the grid belongs to the left axis only.
  for (var k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) {
    var v = k * step, gy = y(v);
    if (!BAND) {
      s += '<line x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + gy + '" y2="' + gy +
           '" stroke="#3A3A3C" stroke-width="1"/>';
    }
    s += '<text x="' + (w - m.r + 6) + '" y="' + (gy + 4) + '" fill="' +
         (BAND ? color : "#98989F") + '" font-size="11">' + fmtV(v) + '</text>';
  }

  // Left axis for the two rates: percent levels, or bps change since the
  // start of the range, depending on the view
  var yr = null, bandTop = [], bandBot = [];
  if (BAND) {
    var chgView = bandView === "change";
    var t0 = pts[0][BAND.top.key], b0 = pts[0][BAND.bottom.key];
    var rhi = -Infinity, rlo = Infinity;
    for (var ri = 0; ri < pts.length; ri++) {
      var tv = pts[ri][BAND.top.key], bv0 = pts[ri][BAND.bottom.key];
      if (chgView) { tv = (tv - t0) * 100; bv0 = (bv0 - b0) * 100; }
      bandTop.push(tv); bandBot.push(bv0);
      rhi = Math.max(rhi, tv, bv0);
      rlo = Math.min(rlo, tv, bv0);
    }
    var rpad = (rhi - rlo) * 0.08; rhi += rpad; rlo -= rpad;
    var rmin = chgView ? 20 : 0.2; // never zoom in past 20 bps of height
    if (rhi - rlo < rmin) {
      var rmid = (rhi + rlo) / 2;
      rhi = rmid + rmin / 2; rlo = rmid - rmin / 2;
    }
    yr = function (v) { return m.t + (rhi - v) / (rhi - rlo) * (h - m.t - m.b); };
    var ru = chgView ? 1 : 0.01;
    var rspan = (rhi - rlo) / ru;
    var rstep = (rspan <= 60 ? 10 : rspan <= 150 ? 25 : rspan <= 300 ? 50 : 100) * ru;
    for (var rk = Math.ceil(rlo / rstep - 1e-9); rk * rstep <= rhi + 1e-9; rk++) {
      var rv = rk * rstep, rgy = yr(rv);
      var isZero = chgView && rk === 0;
      var rlabel = chgView
        ? (rk > 0 ? "+" : rk < 0 ? "-" : "") + Math.abs(Math.round(rv))
        : rv.toFixed(2);
      s += '<line x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + rgy + '" y2="' + rgy +
           '" stroke="' + (isZero ? "#8E8E93" : "#3A3A3C") + '" stroke-width="1"/>';
      s += '<text x="' + (m.l - 6) + '" y="' + (rgy + 4) +
           '" fill="#98989F" font-size="11" text-anchor="end">' + rlabel + '</text>';
    }
  }

  // Optional labeled threshold lines (only drawn when inside the axis range)
  var bands = D.bands || [];
  for (var bi = 0; bi < bands.length; bi++) {
    var bv = bands[bi].v;
    if (bv <= lo || bv >= hi) continue;
    var bgy = y(bv);
    s += '<line x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + bgy + '" y2="' + bgy +
         '" stroke="' + bands[bi].color + '" stroke-opacity="0.7" stroke-width="1" stroke-dasharray="2 4"/>';
    s += '<text x="' + (m.l + 2) + '" y="' + (bgy - 4) + '" fill="' + bands[bi].color +
         '" font-size="10" font-weight="600">' + bands[bi].label + '</text>';
  }

  var d = "";
  for (var i = 0; i < pts.length; i++) {
    d += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(pts[i].v).toFixed(1) + " ";
  }
  var base = h - m.b;
  var mainColor = LINE_MODE ? MAIN_WHITE : color;

  // Overlay lines, skipping any gaps
  var over = "";
  for (var k2 = 0; k2 < OVERLAYS.length; k2++) {
    if (HIDDEN[k2]) continue;
    var md = "", pen = false;
    for (var q = 0; q < pts.length; q++) {
      var mv = mas[k2][q];
      if (mv === null) { pen = false; continue; }
      md += (pen ? "L" : "M") + x(q).toFixed(1) + " " + y(mv).toFixed(1) + " ";
      pen = true;
    }
    if (md) {
      over += '<path d="' + md + '" fill="none" stroke="' + OVERLAYS[k2].color +
              '" stroke-width="' + (LINE_MODE ? 1.5 : 2.5) +
              '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
  }

  // Dashed baseline at the range's starting value
  var by = y(pts[0].v);
  var baseline = '<line x1="' + m.l + '" x2="' + (m.l + histW) + '" y1="' + by + '" y2="' + by +
       '" stroke="' + mainColor + '" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="4 3"/>';

  if (BAND) {
    // Shaded gap between the two rates, the rates themselves, then the
    // gap as its own line against the right axis.
    var topD = "", botD = "", backD = "";
    for (var bq = 0; bq < pts.length; bq++) {
      var bx = x(bq).toFixed(1);
      topD += (bq ? "L" : "M") + bx + " " + yr(bandTop[bq]).toFixed(1) + " ";
      botD += (bq ? "L" : "M") + bx + " " + yr(bandBot[bq]).toFixed(1) + " ";
    }
    for (var br = pts.length - 1; br >= 0; br--) {
      backD += "L" + x(br).toFixed(1) + " " + yr(bandBot[br]).toFixed(1) + " ";
    }
    s += '<path d="' + topD + backD + 'Z" fill="' + color + '" fill-opacity="0.14"/>';
    s += '<path d="' + topD + '" fill="none" stroke="' + BAND.top.color +
         '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    s += '<path d="' + botD + '" fill="none" stroke="' + BAND.bottom.color +
         '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    s += baseline;
    s += '<path d="' + d + '" fill="none" stroke="' + color +
         '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
  } else if (LINE_MODE) {
    // Product lines underneath, bold white weighted average on top
    s += baseline + over;
    s += '<path d="' + d + '" fill="none" stroke="' + mainColor +
         '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';
  } else {
    // Faint fill under the 30-day average, the line itself in full color
    s += '<path d="' + d + "L" + x(pts.length - 1).toFixed(1) + " " + base +
         " L" + x(0).toFixed(1) + " " + base + ' Z" fill="url(#g)"/>';
    s += baseline;
    s += '<path d="' + d + '" fill="none" stroke="' + color +
         '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
    s += over;
  }

  // Date labels: start and end of the range
  s += '<text x="' + m.l + '" y="' + (h - 6) + '" fill="#98989F" font-size="11">' +
       fmtDate(dateAt(win.a)) + '</text>';
  s += '<text x="' + (m.l + histW) + '" y="' + (h - 6) +
       '" fill="#98989F" font-size="11" text-anchor="end">' +
       fmtDate(pts[pts.length - 1].date) + '</text>';
  if (typeof mainExtras === "function") s += mainExtras(x, y, w, h, m, histW, xf, base, d, mainColor);

  // Scrub cursor, hidden until touched
  s += '<g id="cur" visibility="hidden">' +
       '<line id="curLine" y1="' + m.t + '" y2="' + base + '" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="1"/>' +
       '<circle id="curDot" r="5" fill="' + mainColor + '" stroke="#1C1C1E" stroke-width="2"/></g>';

  svg.innerHTML = s;
}

function scrub(clientX) {
  if (!geo) return;
  var rect = svg.getBoundingClientRect();
  var px = clientX - rect.left;
  if (geo.xf && px > geo.m.l + geo.hw + 2) { scrubFuture(px); return; }
  var span = geo.hw;
  var i = Math.round((px - geo.m.l) / span * geo.slots) - geo.off;
  i = Math.max(0, Math.min(pts.length - 1, i));
  var cx = geo.x(i), cy = geo.y(pts[i].v);
  el("cur").setAttribute("visibility", "visible");
  el("curLine").setAttribute("x1", cx);
  el("curLine").setAttribute("x2", cx);
  el("curDot").setAttribute("cx", cx);
  el("curDot").setAttribute("cy", cy);
  header(i);
}
function endScrub() {
  var c = el("cur");
  if (c) c.setAttribute("visibility", "hidden");
  header(null);
}

// ---------- Extras: the path ahead, FOMC decisions, the Fed's range, repo stress ----------
// D.x arrives with the page (what was saved) and again from window.setExtras once the
// script has read FRED, the Fed's calendar and the futures. Every chart follows the range
// buttons and pinch on the main chart.
var X = null, DEC = [], FUTC = null, XB = {};
var DAY = 86400000, PINK = "#FF6FA8", PATHC = "#E5E5EA", CYAN = "#64D2FF", GOLDC = "#FFD60A", PURP = "#BF5AF2", TEALC = "#30B0C7", ORNG = "#FF9F0A";
function tOf(iso) { return Date.parse(iso + "T12:00:00Z"); }
function isoOf(t) { return new Date(t).toISOString().slice(0, 10); }
function byOf(arr) { var o = {}; (arr || []).forEach(function (p) { o[p[0]] = p[1]; }); return o; }
function sortedKeys(o) { return Object.keys(o).sort(); }
// the value on a day, or the last one before it (weekends, holidays; weekly series)
function onOrBefore(o, keys, d) {
  var lo = 0, hi = keys.length - 1, best = -1;
  while (lo <= hi) { var mid = (lo + hi) >> 1; if (keys[mid] <= d) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  return best < 0 ? null : { d: keys[best], v: o[keys[best]] };
}
function mShort(iso) { return MONTHS[+iso.slice(5, 7) - 1] + " " + (+iso.slice(8, 10)); }
function mYr(iso) { return MONTHS[+iso.slice(5, 7) - 1] + " " + String.fromCharCode(8217) + iso.slice(2, 4); }
function pct(v) { return v.toFixed(2) + "%"; }
function bpsS(v) { var r = Math.round(v); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r) + " bps"; }
function fmtB(v) { return "$" + (v >= 100 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1)) + "B"; }
function xEsc(t) { return String(t).split("&").join("&amp;").split("<").join("&lt;"); }

function buildX() {
  X = D.x || null;
  XB = {};
  if (!X || !X.ser) { DEC = []; return; }
  ["on", "p99", "effr", "iorb", "lo", "up", "rrp", "res"].forEach(function (k) { var o = byOf(X.ser[k]); XB[k] = { o: o, k: sortedKeys(o) }; });
  // before July 29, 2021 the Fed's rate on reserves was IOER: splice it in under IORB
  if (X.ser.ioer && X.ser.ioer.length) {
    var first = XB.iorb.k.length ? XB.iorb.k[0] : "9999";
    X.ser.ioer.forEach(function (q) { if (q[0] < first) XB.iorb.o[q[0]] = q[1]; });
    XB.iorb.k = sortedKeys(XB.iorb.o);
  }
  // FOMC decisions: each meeting on the Fed's calendar, plus any move in the target range
  // (moves come from the range itself, so years the calendar page no longer lists still show)
  var up = XB.up, moves = [];
  for (var i = 1; i < up.k.length; i++) { var a = up.o[up.k[i - 1]], b = up.o[up.k[i]]; if (Math.abs(b - a) > 0.001) moves.push({ eff: up.k[i], move: Math.round((b - a) * 100) }); }
  var meets = (X.meetings || []).map(function (m) { return m.end; }).filter(function (d) { return d < (X.today || "9"); });
  DEC = meets.map(function (d) { return { date: d, move: 0 }; });
  moves.forEach(function (mv) {
    // the decision behind a move: the meeting that ended within a few days before it took effect
    var hit = null;
    DEC.forEach(function (x) { var gap = (tOf(mv.eff) - tOf(x.date)) / DAY; if (gap >= 0 && gap <= 4) hit = x; });
    if (hit) hit.move = mv.move; else DEC.push({ date: isoOf(tOf(mv.eff) - DAY), move: mv.move, offCal: true });
  });
  DEC.sort(function (p, q) { return p.date < q.date ? -1 : 1; });
  DEC.forEach(function (x) {
    var lo = onOrBefore(XB.lo.o, XB.lo.k, isoOf(tOf(x.date) + 2 * DAY)), hi = onOrBefore(up.o, up.k, isoOf(tOf(x.date) + 2 * DAY));
    x.range = lo && hi ? lo.v.toFixed(2) + "–" + hi.v.toFixed(2) + "%" : "";
  });
}
function decText(x) {
  var m = x.move, q = Math.abs(m) === 25 ? "¼" : Math.abs(m) === 50 ? "½" : Math.abs(m) === 75 ? "¾" : Math.abs(m) + " bps";
  return "FOMC " + mShort(x.date) + ": " + (m > 0 ? "hike " + q : m < 0 ? "cut " + q : "hold") + (x.range ? " (" + x.range + ")" : "");
}
function decColor(x) { return x.move > 0 ? "#FF453A" : x.move < 0 ? "#30D158" : "#8E8E93"; }
function decNear(date) {
  var t = tOf(date), best = null;
  DEC.forEach(function (x) { var g = Math.abs(t - tOf(x.date)) / DAY; if (g <= 2 && (!best || g < best.g)) best = { x: x, g: g }; });
  return best ? best.x : null;
}

// ---- the path ahead: futures (as SOFR) turned into an expected 30-day average, day by day,
// and the Fed's median dot (fed funds) moved onto SOFR by SOFR's recent gap to the range midpoint
function midGap() {
  if (!XB.on || !XB.on.k.length) return null;
  var ks = XB.on.k.slice(-20), s = 0, n = 0;
  ks.forEach(function (d) { var lo = onOrBefore(XB.lo.o, XB.lo.k, d), up = onOrBefore(XB.up.o, XB.up.k, d); if (lo && up) { s += XB.on.o[d] - (lo.v + up.v) / 2; n++; } });
  return n ? s / n : null;
}
function futModel() {
  if (!X || !X.path || !XB.on || !XB.on.k.length) return null;
  var last = D.pts[N - 1], lastT = tOf(last.date);
  var meets = X.path.meetings.filter(function (m) { return m.date >= last.date; });
  // the newest meeting that has happened: a step of its own if the data hasn't caught up with it,
  // and today's rate averages only the days after it
  var lm = X.path.last && X.path.last.date ? X.path.last : null;
  var recent = XB.on.k.filter(function (d) { return d <= last.date; });
  if (lm && lm.date >= last.date) meets = [lm].concat(meets);
  else if (lm) { var aft = recent.filter(function (d) { return d > lm.date; }); if (aft.length) recent = aft; }
  recent = recent.slice(-5);
  if (!meets.length) return null;
  var cur = recent.reduce(function (t, d) { return t + XB.on.o[d]; }, 0) / Math.max(1, recent.length);
  // the part ahead covers as much time as the history on screen, up to a year: one calendar scale
  var histSpan = lastT - tOf(dateAt(win.a)), endT = lastT + Math.max(7 * DAY, Math.min(365 * DAY, histSpan));
  meets = meets.filter(function (m) { return tOf(m.date) <= endT; });
  var rateOn = function (t) {
    if (t <= lastT) { var a = onOrBefore(XB.on.o, XB.on.k, isoOf(t)); return a ? a.v : cur; }
    var r = cur;
    meets.forEach(function (m) { if (t > tOf(m.date)) r = m.sofr; });
    return r;
  };
  var avgAt = function (t) { var s = 0; for (var k = 0; k < 30; k++) s += rateOn(t - k * DAY); return s / 30; };
  var off = last.v - avgAt(lastT), pts = [];
  for (var t = lastT + DAY; t <= endT; t += DAY) pts.push([t, avgAt(t) + off, rateOn(t)]);
  var gap = midGap(), dots = [];
  var R = X.dots && X.dots.length ? X.dots[X.dots.length - 1] : null;
  if (R && gap != null) Object.keys(R.vals).forEach(function (y) { var t = tOf(y + "-12-31"); if (t > lastT && t <= endT) dots.push({ t: t, y: y, ff: R.vals[y], v: R.vals[y] + gap }); });
  return { t0: lastT, t1: endT, pts: pts, meets: meets, dots: dots, gap: gap, cur: cur, round: R };
}
function futAt(F, t) {
  var best = null;
  F.pts.forEach(function (p) { if (!best || Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p; });
  return best;
}

// ---- "How the call has moved": futures by meeting, and the Fed's dots by round
function renderCalls() {
  var box = el("callBox");
  if (!X || (!X.path && !(X.dots && X.dots.length))) { box.style.display = "none"; return; }
  box.style.display = "";
  var s = "";
  if (X.path) {
    var P = X.path, ch = function (a, b) { if (a == null || b == null) return "<td>–</td>"; var r = Math.round((a - b) * 100); return '<td style="color:' + (r > 0 ? "#FF453A" : r < 0 ? "#30D158" : "#98989F") + '">' + (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r) + "</td>"; };
    s += '<div class="fcrev" style="--rc:#E5E5EA"><div class="fcrevT">Fed funds futures, as overnight SOFR after each meeting (%) · change in bps</div><table><tr><th>Meeting</th><th>Now</th><th>vs 1 wk</th><th>vs 1 mo</th></tr>' +
      P.meetings.map(function (m) { return '<tr class="new"><td>' + mYr(m.date) + "</td><td>" + m.sofr.toFixed(2) + "</td>" + ch(m.sofr, m.wk) + ch(m.sofr, m.mo) + "</tr>"; }).join("") + "</table></div>";
  }
  if (X.dots && X.dots.length) {
    var rounds = X.dots.slice().reverse(), yrs = [], y0 = +(X.today || "2026").slice(0, 4);
    for (var y = y0; y <= y0 + 2; y++) yrs.push(String(y));
    s += '<div class="fcrev" style="--rc:' + PINK + '"><div class="fcrevT">The Fed' + String.fromCharCode(8217) + 's median dot, fed funds at year-end (%), by projection round</div><table><tr><th>Round</th>' + yrs.map(function (y) { return "<th>End " + String.fromCharCode(8217) + y.slice(2) + "</th>"; }).join("") + "</tr>" +
      rounds.map(function (r, k) { return "<tr" + (k === 0 ? ' class="new"' : "") + "><td>" + mYr(r.asOf) + "</td>" + yrs.map(function (y) { var v = r.vals[y]; return "<td>" + (v == null ? "–" : v.toFixed(2)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div>";
  }
  var errs = [X.pathErr ? "futures: " + X.pathErr : "", X.dotsErr ? "dots: " + X.dotsErr : ""].filter(Boolean);
  el("callNote").innerHTML = (errs.length ? '<span style="color:#FF9F0A">Not updated: ' + xEsc(errs.join("; ")) + ".</span> " : "") +
    "Futures: CBOT 30-day fed funds futures (prices from Yahoo" + (X.path && X.path.day ? ", " + mShort(X.path.day) : "") + "), worked out meeting by meeting the way CME" + String.fromCharCode(8217) + "s FedWatch does, then moved onto SOFR by SOFR" + String.fromCharCode(8217) + "s average gap to the effective fed funds rate over the last " + (X.path ? X.path.spreadDays : 20) + " days (" + (X.path ? bpsS(X.path.spread * 100) : "") + "). " +
    "On the chart the dashed line is the 30-day average those overnight rates would make. Dots: the median of FOMC participants" + String.fromCharCode(8217) + " year-end fed funds projections; on the chart, moved onto SOFR by SOFR" + String.fromCharCode(8217) + "s recent gap to the middle of the Fed" + String.fromCharCode(8217) + "s range.";
  el("calls").innerHTML = s;
}

// ---- small dated charts under the main one (the main chart's dates, by calendar time)
function winT() { return [tOf(dateAt(win.a)), tOf(pts[pts.length - 1].date)]; }
function niceStep(range, target) { var raw = range / (target || 4), p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
// spec: { lines: [{ k (XB key) or o/keys, f (value -> plotted), color, w, dash, label }], band: [loKey, upKey],
//         fmt (axis), minSpan, zero: label, qEnds: true }
// one extreme day (Sep 17, 2019: about +315 bps) would flatten years of history. When the top
// reading in view is more than 3x the highest one away from it (more than 5 days apart), cap
// the axis just above that (60 bps at least) and mark each day beyond it with its value.
function spikeCap(lists, a, b) {
  var all = [];
  lists.forEach(function (o) { o.p.forEach(function (q) { if (q[0] >= a && q[0] <= b) all.push({ t: q[0], v: q[1], c: o.c, k: o.k }); }); });
  if (all.length < 10) return null;
  var top = all.reduce(function (m, q) { return q.v > m.v ? q : m; }, all[0]);
  var rest = all.filter(function (q) { return Math.abs(q.t - top.t) > 5 * DAY; });
  var next = rest.length ? Math.max.apply(null, rest.map(function (q) { return q.v; })) : 0;
  if (top.v <= 3 * Math.max(next, 10)) return null;
  var cap = Math.max(60, Math.ceil(next * 1.2 / 10) * 10), spikes = [];
  // one arrow per episode; its label gives each line's peak, the main line first
  all.filter(function (q) { return q.v > cap; }).sort(function (p1, p2) { return p2.v - p1.v; }).forEach(function (q) {
    var g = spikes.filter(function (x) { return Math.abs(x.t - q.t) <= 5 * DAY; })[0];
    if (!g) spikes.push(g = { t: q.t, v: q.v, c: q.c, by: [] });
    if (!g.by.some(function (x) { return x.k === q.k; })) g.by.push(q);
  });
  spikes.forEach(function (g) {
    g.by.sort(function (p1, p2) { return lists.findIndex(function (o) { return o.k === p1.k; }) - lists.findIndex(function (o) { return o.k === p2.k; }); });
    g.c = g.by[0].c;
    g.txt = g.by.map(function (q, i) { return (g.by.length > 1 ? q.k + " " : "") + (q.v >= 0 ? "+" : "-") + Math.abs(Math.round(q.v)) + (i === g.by.length - 1 ? " bps" : ""); }).join(", ");
  });
  return { cap: cap, spikes: spikes };
}
function dchart(id, spec) {
  var svg2 = el("c" + id), w = svg2.clientWidth || 340, h = svg2.clientHeight || 190, dual = spec.lines.some(function (l) { return l.ax === "r"; });
  var m = { l: dual ? 44 : 4, r: dual ? 52 : 46, t: 10, b: 22 };
  svg2.setAttribute("viewBox", "0 0 " + w + " " + h);
  var T = winT(), a = T[0], b = T[1];
  var X2 = function (t) { return m.l + (t - a) / Math.max(DAY, b - a) * (w - m.l - m.r); };
  var vals = { l: [], r: [] }, near = { l: [], r: [] }, L = [];
  spec.lines.forEach(function (ln) {
    var src = ln.src || XB[ln.k];
    if (!src) return;
    var p = [], side = ln.ax === "r" ? "r" : "l";
    src.k.forEach(function (d) { var t = tOf(d); if (t < a - 8 * DAY || t > b) return; var v = ln.f ? ln.f(d, src.o[d]) : src.o[d]; if (v == null || !isFinite(v)) return; p.push([t, v]); near[side].push(v); if (t >= a) vals[side].push(v); });
    L.push({ ln: ln, p: p, side: side });
  });
  if (spec.band) { var bl = XB[spec.band[0]], bu = XB[spec.band[1]]; bl.k.forEach(function (d) { var t = tOf(d); if (t >= a && t <= b) { vals.l.push(bl.o[d]); var u = onOrBefore(bu.o, bu.k, d); if (u) vals.l.push(u.v); } }); }
  if (spec.zero != null) vals.l.push(0);
  if (dual) vals.r.push(0); // the right axis (reverse repo) starts at zero
  if (dual && spec.floorR) vals.r.push(spec.floorR); // and never shrinks so far that a near-empty tank looks full
  var SC = spec.capSpike ? spikeCap(L.map(function (o) { return { p: o.p, c: o.ln.color, k: o.ln.short || o.ln.label, w: o.ln.w }; }).sort(function (p1, p2) { return p2.w - p1.w; }), a, b) : null;
  if (SC) { vals.l = vals.l.filter(function (v) { return v <= SC.cap; }); vals.l.push(SC.cap); }
  if (vals.l.length + vals.r.length < 2) { svg2.innerHTML = '<text x="8" y="24" fill="#8E8E93" font-size="12">No data in this range yet</text>'; return null; }
  var fit = function (v, minSpan, padTop) {
    if (!v.length) return null;
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), pad = (hi - lo) * 0.08 || 0.05; lo -= pad; hi += pad * (padTop || 1);
    if (hi - lo < (minSpan || 0)) { var mid = (hi + lo) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
    return { lo: lo, hi: hi };
  };
  // a weekly series can have no reading inside a short window: scale it on the one just before
  if (!vals.l.length) vals.l = near.l.slice(-1);
  var SL = fit(vals.l, spec.minSpan) || { lo: 0, hi: 1 }, SR = dual ? fit(vals.r, spec.minSpanR || 1) : null;
  if (SR) SR.lo = 0;
  var Yof = function (S) { return function (v) { return m.t + (S.hi - v) / (S.hi - S.lo) * (h - m.t - m.b); }; };
  var Y2 = Yof(SL), YR = SR ? Yof(SR) : null;
  var s = "", st = niceStep(SL.hi - SL.lo, 4), colL = dual ? spec.colorL : "#98989F";
  for (var g = Math.ceil(SL.lo / st - 1e-9) * st; g <= SL.hi + 1e-9; g += st) {
    s += '<line x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + Y2(g).toFixed(1) + '" y2="' + Y2(g).toFixed(1) + '" stroke="' + (Math.abs(g) < st / 1000 && spec.zero != null ? "#8E8E93" : "#3A3A3C") + '"/>';
    s += dual
      ? '<text x="' + (m.l - 6) + '" y="' + (Y2(g) + 4).toFixed(1) + '" fill="' + colL + '" font-size="11" text-anchor="end">' + spec.fmt(g) + "</text>"
      : '<text x="' + (w - m.r + 6) + '" y="' + (Y2(g) + 4).toFixed(1) + '" fill="#98989F" font-size="11">' + spec.fmt(g) + "</text>";
  }
  if (SR) {
    var sr = niceStep(SR.hi - SR.lo, 4);
    for (var g2 = 0; g2 <= SR.hi + 1e-9; g2 += sr) s += '<text x="' + (w - m.r + 6) + '" y="' + (YR(g2) + 4).toFixed(1) + '" fill="' + spec.colorR + '" font-size="11">' + spec.fmtR(g2) + "</text>";
  }
  // the zero line's name sits in the axis column, beside its 0 (gold when it is IORB)
  if (spec.zeroColor) s += '<line x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + Y2(0).toFixed(1) + '" y2="' + Y2(0).toFixed(1) + '" stroke="' + spec.zeroColor + '" stroke-width="1.3" stroke-dasharray="5 3"/>';
  if (spec.zero) s += '<text x="' + (w - m.r + 6) + '" y="' + (Y2(0) + 15).toFixed(1) + '" fill="' + (spec.zeroColor || "#98989F") + '" font-size="9" font-weight="700">= ' + spec.zero + "</text>";
  // quarter-ends, where repo pressure tends to show
  // quarter-ends: full-height dotted lines up to a year of history; beyond that, small marks on the date axis
  var longView = b - a > 400 * DAY;
  if (spec.qEnds) for (var yy = +isoOf(a).slice(0, 4); yy <= +isoOf(b).slice(0, 4); yy++) ["03-31", "06-30", "09-30", "12-31"].forEach(function (md) { var t = tOf(yy + "-" + md); if (t > a && t < b) s += longView
    ? '<line x1="' + X2(t).toFixed(1) + '" x2="' + X2(t).toFixed(1) + '" y1="' + (h - m.b - 5) + '" y2="' + (h - m.b) + '" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.5"/>'
    : '<line x1="' + X2(t).toFixed(1) + '" x2="' + X2(t).toFixed(1) + '" y1="' + m.t + '" y2="' + (h - m.b) + '" stroke="#FFFFFF" stroke-opacity="0.16" stroke-dasharray="2 3"/>'; });
  if (spec.band) {
    var bl2 = XB[spec.band[0]], bu2 = XB[spec.band[1]], top = "", bot = [];
    bl2.k.forEach(function (d) { var t = tOf(d); if (t < a - 8 * DAY || t > b) return; var u = onOrBefore(bu2.o, bu2.k, d); if (!u) return; var xx = Math.max(m.l, X2(t)).toFixed(1); top += (top ? "L" : "M") + xx + "," + Y2(u.v).toFixed(1); bot.push(xx + "," + Y2(bl2.o[d]).toFixed(1)); });
    if (top) s += '<path d="' + top + "L" + bot.reverse().join("L") + 'Z" fill="#5E5CE6" fill-opacity="0.22"/>';
  }
  var drawn = [];
  L.forEach(function (o) {
    var Yy = o.side === "r" ? YR : Y2, d = "", pl = [];
    o.p.forEach(function (q, j) { var xx = Math.max(m.l, X2(q[0])), yv = Yy(SC && o.side !== "r" ? Math.min(q[1], SC.cap) : q[1]); d += (j ? "L" : "M") + xx.toFixed(1) + "," + yv.toFixed(1); pl.push([xx, yv]); });
    if (d) s += '<path d="' + d + '" fill="none" stroke="' + o.ln.color + '" stroke-width="' + (o.ln.w || 1.6) + '"' + (o.ln.dash ? ' stroke-dasharray="' + o.ln.dash + '"' : "") + ' stroke-linejoin="round"/>';
    drawn.push(pl);
  });
  // the newest value of each line, at its end, where it crosses nothing
  var taken = [], P = [m.l, w - m.r - 2, m.t, h - m.b];
  // days cut off by the cap: an arrow at the top with the date and value
  if (SC) SC.spikes.forEach(function (q) {
    var xx = X2(q.t), yt = Y2(SC.cap), txt = mShort(isoOf(q.t)) + ", " + isoOf(q.t).slice(0, 4) + ": " + q.txt, tw = txt.length * 6 + 4;
    s += '<path d="M' + (xx - 4).toFixed(1) + "," + (yt + 3).toFixed(1) + " L" + xx.toFixed(1) + "," + (yt - 3).toFixed(1) + " L" + (xx + 4).toFixed(1) + "," + (yt + 3).toFixed(1) + 'Z" fill="' + q.c + '"/>';
    var lx2 = Math.min(Math.max(m.l, xx + 6), w - m.r - tw);
    s += '<text x="' + lx2.toFixed(1) + '" y="' + (yt + 12).toFixed(1) + '" fill="' + q.c + '" font-size="10.5" font-weight="700">' + txt + "</text>";
    taken.push([lx2, yt + 2, lx2 + tw, yt + 14]);
  });
  L.forEach(function (o) {
    if (!o.p.length || o.ln.noEnd) return;
    var Yy = o.side === "r" ? YR : Y2, q = o.p[o.p.length - 1], xx = X2(q[0]), yv = Yy(q[1]), txt = o.ln.endFmt ? o.ln.endFmt(q[1]) : spec.fmt(q[1]), tw = txt.length * 6.2 + 4;
    s += '<circle cx="' + xx.toFixed(1) + '" cy="' + yv.toFixed(1) + '" r="3.5" fill="#1C1C1E" stroke="' + o.ln.color + '" stroke-width="1.8"/>';
    var bx = endSpot(xx, yv, tw, 13, P, drawn, taken);
    s += '<text x="' + (bx[0] + 2).toFixed(1) + '" y="' + (bx[1] + 10.5).toFixed(1) + '" fill="' + o.ln.color + '" font-size="11" font-weight="700">' + txt + "</text>";
  });
  // dates
  s += '<text x="' + m.l + '" y="' + (h - 6) + '" fill="#98989F" font-size="11">' + fmtDate(dateAt(win.a)) + "</text>";
  s += '<text x="' + (w - m.r) + '" y="' + (h - 6) + '" fill="#98989F" font-size="11" text-anchor="end">' + fmtDate(pts[pts.length - 1].date) + "</text>";
  s += '<line id="cur' + id + '" x1="-9" x2="-9" y1="' + m.t + '" y2="' + (h - m.b) + '" stroke="#FFFFFF" stroke-opacity="0.5"/>';
  svg2.innerHTML = s;
  return { X: X2, a: a, b: b, m: m, w: w, L: L };
}
var DG = {};
function rangeSpec() {
  return { fmt: function (v) { return v.toFixed(2); }, minSpan: 0.3, band: ["lo", "up"], lines: [
    { k: "iorb", color: GOLDC, w: 1.4, dash: "4 3", label: "IORB", endFmt: pct },
    { k: "on", color: CYAN, w: 1.1, label: "Overnight SOFR", endFmt: pct },
    { src: { o: byOf(D.pts.map(function (p) { return [p.date, p.v]; })), k: D.pts.map(function (p) { return p.date; }) }, color: "#FFFFFF", w: 2.2, label: "30-day average", endFmt: pct },
  ] };
}
function iorbOn(d) { var r = onOrBefore(XB.iorb.o, XB.iorb.k, d); return r ? r.v : null; }
function repoSpec() {
  return { fmt: function (v) { return String(Math.round(v)); }, minSpan: 10, zero: "IORB", zeroColor: GOLDC, qEnds: true, capSpike: true, lines: [
    { k: "p99", f: function (d, v) { var i = iorbOn(d); return i == null ? null : (v - i) * 100; }, color: ORNG, w: 1, label: "99th percentile − IORB", short: "99th pct", endFmt: bpsS },
    { k: "on", f: function (d, v) { var i = iorbOn(d); return i == null ? null : (v - i) * 100; }, color: CYAN, w: 1.8, label: "SOFR − IORB", short: "SOFR", endFmt: bpsS },
  ] };
}
// two axes: reserves (left, $T, fitted to their own moves) and reverse repo (right, $B, from zero)
function liqSpec() {
  return { fmt: function (v) { return "$" + (v / 1e6).toFixed(2) + "T"; }, minSpan: 50000, colorL: PURP, colorR: TEALC,
    fmtR: function (v) { return v >= 1000 ? "$" + (v / 1000).toFixed(v % 1000 ? 1 : 0) + "T" : "$" + (v % 1 ? v.toFixed(1) : String(v)) + "B"; }, minSpanR: 1, floorR: 250, lines: [
    { k: "res", color: PURP, w: 2, label: "Bank reserves (cash banks hold at the Fed), left", endFmt: function (v) { return "$" + (v / 1e6).toFixed(2) + "T"; } },
    { k: "rrp", ax: "r", color: TEALC, w: 1.6, label: "Excess liquidity: money funds’ cash parked at the Fed (reverse repo), right", endFmt: fmtB },
  ] };
}
function legendHtml(spec, extra) {
  return spec.lines.map(function (l) { return '<span><i style="background:' + l.color + '"></i>' + l.label + "</span>"; }).join("") + (extra || "");
}
function renderXCharts() {
  var ok = X && X.ser && XB.on && XB.on.k.length;
  el("rangeBox").style.display = ok && XB.lo.k.length ? "" : "none";
  el("repoBox").style.display = ok && XB.iorb.k.length ? "" : "none";
  if (!ok) return;
  DG.c2 = dchart("2", rangeSpec());
  el("lg2").innerHTML = legendHtml(rangeSpec(), '<span><i style="background:#5E5CE6;opacity:0.5;height:8px"></i>Fed' + String.fromCharCode(8217) + "s target range</span>");
  DG.c3 = dchart("3", repoSpec());
  el("lg3").innerHTML = legendHtml(repoSpec(), '<span><i style="background:repeating-linear-gradient(90deg,' + GOLDC + ' 0 5px,transparent 5px 8px)"></i>IORB (zero)</span>' + '<span><i style="background:repeating-linear-gradient(180deg,rgba(255,255,255,0.55) 0 2px,transparent 2px 4px);width:2px;height:12px;border-radius:0"></i>quarter-ends</span>');
  DG.c4 = dchart("4", liqSpec());
  el("lg4").innerHTML = legendHtml(liqSpec());
  xReadouts(null);
}
function xVal(src, d) { var r = onOrBefore(src.o, src.k, d); return r ? r.v : null; }
function xReadouts(d) {
  if (!X || !XB.on) return;
  var day = d || pts[pts.length - 1].date, ds = mShort(day) + (day.slice(0, 4) !== LAST_YEAR ? ", " + day.slice(0, 4) : "");
  var p30 = null; D.pts.forEach(function (p) { if (p.date <= day) p30 = p.v; });
  var on = xVal(XB.on, day), io = xVal(XB.iorb, day), lo = xVal(XB.lo, day), up = xVal(XB.up, day), p99 = xVal(XB.p99, day), rrp = xVal(XB.rrp, day), res = xVal(XB.res, day);
  el("ro2").innerHTML = ds + (p30 != null ? " · 30-day <b>" + pct(p30) + "</b>" : "") + (on != null ? ' · <span style="color:' + CYAN + '">overnight ' + pct(on) + "</span>" : "") + (io != null ? ' · <span style="color:' + GOLDC + '">IORB ' + pct(io) + "</span>" : "") + (lo != null ? " · range " + lo.toFixed(2) + "–" + up.toFixed(2) + "%" : "");
  el("ro3").innerHTML = ds + (on != null && io != null ? ' · <span style="color:' + CYAN + '">SOFR − IORB <b>' + bpsS((on - io) * 100) + "</b></span>" : "") + (p99 != null && io != null ? ' · <span style="color:' + ORNG + '">99th pct ' + bpsS((p99 - io) * 100) + "</span>" : "");
  el("ro4").innerHTML = ds + (res != null ? ' · <span style="color:' + PURP + '">reserves <b>$' + (res / 1e6).toFixed(2) + "T</b></span>" : "") + (rrp != null ? ' · <span style="color:' + TEALC + '">excess liquidity (reverse repo) ' + fmtB(rrp) + "</span>" : "");
}
// hold any of the small charts to read a day (all three follow the finger); pinch or
// two-finger drag on any of them to zoom or pan every chart together; double-tap resets
["2", "3", "4"].forEach(function (id) {
  var layer = el("t" + id), F2 = {}, P2 = null, lock2 = false, tap2 = null;
  var ids2 = function () { return Object.keys(F2); };
  var frac2 = function (cx) { var G = DG["c" + id]; if (!G) return 0.5; var r = el("c" + id).getBoundingClientRect(); return Math.max(0, Math.min(1, (cx - r.left - G.m.l) / (G.w - G.m.l - G.m.r))); };
  var two2 = function () { var k = ids2(), p = F2[k[0]], q = F2[k[1]], dx = p.x - q.x, dy = p.y - q.y; return { dist: Math.max(Math.sqrt(dx * dx + dy * dy), 10), mid: (p.x + q.x) / 2 }; };
  var down2 = function (e) {
    F2[e.pointerId] = { x: e.clientX, y: e.clientY };
    var n = ids2().length;
    if (n === 2 && D.zoom) { var st = two2(), span = win.b - win.a; P2 = { dist: st.dist, span: span, anchor: win.a + frac2(st.mid) * span }; lock2 = true; tap2 = null; XLIVE = true; off(); return; }
    if (n === 1 && !lock2) {
      var now = Date.now();
      if (tap2 && now - tap2.t < 320 && Math.abs(e.clientX - tap2.x) < 30) { tap2 = null; XLIVE = false; select(curRange); return; }
      tap2 = { t: now, x: e.clientX };
      at(e);
    }
  };
  var move2 = function (e) {
    if (!F2[e.pointerId]) { if (e.buttons || e.pointerType === "touch") at(e); return; }
    F2[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (P2 && ids2().length >= 2) {
      var st = two2(), lo0 = LO(), full = N - 1 - lo0;
      var span = Math.max(Math.min(MIN_WIN_SPAN, full), Math.min(full, P2.span * P2.dist / st.dist));
      var a = P2.anchor - frac2(st.mid) * span, b = a + span;
      if (a < lo0) { b += lo0 - a; a = lo0; }
      if (b > N - 1) { a -= b - (N - 1); b = N - 1; }
      scheduleWindow(Math.max(lo0, a), b);
    } else if (!lock2) at(e);
  };
  var up2 = function (e) {
    delete F2[e.pointerId];
    var n = ids2().length;
    if (n < 2) P2 = null;
    if (n === 0) { if (lock2) { XLIVE = false; if (X) renderXCharts(); } lock2 = false; off(); }
  };
  var at = function (e) {
    var G = DG["c" + id]; if (!G) return;
    var r = el("c" + id).getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left - G.m.l) / (G.w - G.m.l - G.m.r)));
    var t = G.a + f * (G.b - G.a), d = isoOf(t);
    ["2", "3", "4"].forEach(function (j) { var H2 = DG["c" + j], c = el("cur" + j); if (H2 && c) { var xx = H2.X(t).toFixed(1); c.setAttribute("x1", xx); c.setAttribute("x2", xx); } });
    xReadouts(d);
  };
  var off = function () { ["2", "3", "4"].forEach(function (j) { var c = el("cur" + j); if (c) { c.setAttribute("x1", -9); c.setAttribute("x2", -9); } }); xReadouts(null); };
  layer.addEventListener("pointerdown", down2); layer.addEventListener("pointermove", move2);
  layer.addEventListener("pointerup", up2); layer.addEventListener("pointercancel", up2); layer.addEventListener("pointerleave", up2);
});

// ---- How to read repo stress, for a warehouse line. Two questions, two sets of glyphs:
// the price of overnight cash (top chart: SOFR and its 99th percentile vs IORB), and how much
// excess liquidity is left (bottom chart: reserves and reverse repo). "Now" answers both, in words.
var Q = String.fromCharCode(8217);
var RP = [
  { k: "glut", n: "Cash everywhere", w: "2021–22", b: [-12, -12, -13, -12, -12, -13, -12], o: [-4, -3, -4, -3, -4, -3, -3],
    see: "Blue sits well under the gold IORB line, flat.",
    what: "There" + Q + "s more cash around than safe places to put it, so lending it out overnight pays less than the Fed does.",
    why: "The Fed" + Q + "s balance sheet is huge (after QE), and banks and money funds are flooded with deposits.",
    you: "Banks have idle cash and want your balances: more room on your lines, softer margins, easy over-limits.",
    s: "Banks want your balances; softer terms" },
  { k: "bal", n: "Normal", b: [-1, 0, -1, 0, 1, 0, -1], o: [3, 3, 6, 3, 3, 3, 3], q: 2,
    see: "Blue rides the gold IORB line; orange a little above it, popping for a day at month-ends (gray dotted).",
    what: "Cash supply matches demand, so lending it out overnight pays about what the Fed pays. Brief pops around month-ends, biggest at quarter- and year-end, are part of normal.",
    why: "Reserves are where the Fed aims to keep them (“ample”): enough that everyday swings don" + Q + "t move rates.",
    you: "Your cost is SOFR plus your margin, and it moves only when the Fed moves rates. Month-ends still bring pay-down requests and tight over-limits as your closings peak.",
    s: "Cost = SOFR + margin; moves with the Fed" },
  { k: "scarce", n: "Cash getting tight", b: [4, 5, 5, 6, 5, 6, 6], o: [12, 13, 14, 13, 15, 14, 15],
    see: "Blue stays a few bps above the gold IORB line for weeks; orange higher still.",
    what: "Overnight cash costs more than the Fed pays banks, for weeks, not just a day.",
    why: "Bank reserves are thinning, so a bank earns more lending its cash out overnight than leaving it at the Fed.",
    you: "Your line now competes with repo for the bank" + Q + "s cash. Expect firmer margins, non-use fees and haircuts at renewal, and less room for pipeline surges.",
    s: "Your line competes with repo; firmer renewals" },
  { k: "squeeze", n: "Cash crunch", w: "Sep 2019 (SOFR hit 5.25% vs about 2.2%), fall 2025", b: [3, 12, 18, 22, 15, 12, 5], o: [10, 25, 30, 40, 28, 22, 12],
    see: "Blue and orange both high above the gold IORB line, several days in a row.",
    what: "Too many borrowers and too few lenders on the same days, so overnight rates jump and stay up.",
    why: "Reserves run short and a big drain hits at once: a tax date, a Treasury settlement or a quarter-end. In Sep 2019 it was a tax date and a settlement on the same day.",
    you: "Daily-SOFR lines cost more for those days, and banks get stingy with room and over-limits.",
    s: "Overnight rates spike for days; banks pull back" },
];
// excess liquidity: how bank reserves (purple) and excess liquidity (teal: money funds' cash parked at
// the Fed, reverse repo) move together. Glyph shapes: 7 points each, 0 = top, 1 = bottom ($0 at 0.94)
var Z = 0.94;
// excess-liquidity patterns, set by teal (excess liquidity: rising, steady, falling, empty); reserves'
// direction (arrow: "u" up, "fd" flat or falling) matters only once teal is empty
var GT = { r: [0.75, 0.65, 0.55, 0.45, 0.37, 0.3, 0.25], s: [0.35, 0.36, 0.34, 0.35, 0.36, 0.35, 0.35], f: [0.25, 0.35, 0.47, 0.58, 0.69, 0.8, 0.88], e: [Z, Z, Z, Z, Z, Z, Z] };
var RPC = [
  { k: "r", n: "Excess liquidity building", w: "2021–22", tea: GT.r,
    s: "Cash piling up at the Fed; banks chase balances",
    see: "Teal climbing.",
    what: "Money funds are parking more and more cash at the Fed instead of lending it out; the idle pile grows.",
    why: "Too few Treasury bills to buy and private repo paying less than the Fed, so the Fed is the best place for spare cash. In 2021 it was QE cash; in 2022, deposits moving from banks into money funds.",
    you: "Cash everywhere: banks chase balances and offer the softest terms and the most room." },
  { k: "s", n: "Excess liquidity on hand", tea: GT.s,
    s: "Idle cash ready; surges get absorbed",
    see: "Teal steady, well above zero.",
    what: "Plenty of idle cash sits ready to move to whoever needs it on a tax day or month-end.",
    why: "The Fed" + Q + "s rate is as good as anything else money funds can get, so they keep a big pile parked there.",
    you: "Surges get absorbed smoothly, before they reach overnight rates or your banks" + Q + " appetite." },
  { k: "f", n: "Excess liquidity draining", w: "2023–25", tea: GT.f,
    s: "Idle cash leaving the Fed; watch how fast",
    see: "Teal falling toward zero.",
    what: "Idle cash is leaving the Fed for Treasury bills and private repo; the pile is shrinking.",
    why: "The Treasury sold lots of new bills after the 2023 debt-ceiling deal, and bills and repo started paying more than the Fed, while QT kept draining. As long as teal is above zero, the drain comes out of the idle pile instead of banks.",
    you: "No pressure while the pile lasts. Watch how fast teal is falling: as it nears zero, renewal pricing and month-end pay-down pressure start to firm." },
  { k: "eu", n: "Reserves refilling", w: "late 2019", tea: GT.e, arrow: "u",
    s: "None left, but reserves are rising",
    see: "Teal flat at zero; reserves (purple) climbing.",
    what: "No excess liquidity, but bank reserves are rising.",
    why: "That cash comes from the Fed buying Treasury bills, the Treasury spending down its account at the Fed, or both; this chart can" + Q + "t tell which. Rises from Treasury spending can reverse on the next tax day.",
    you: "Whiplash risk eases while reserves climb, but with no idle cash, month-ends and tax days can still spike." },
  { k: "ef", n: "No excess liquidity left", w: "2019, late 2025", tea: GT.e, arrow: "fd",
    s: "Potential for whiplash",
    see: "Teal flat at zero; reserves (purple) flat or falling.",
    what: "No idle cash is waiting, and reserves aren" + Q + "t growing, so any surge in demand for cash comes straight out of banks" + Q + " reserves.",
    why: "Every dollar money funds have is already lent out in the market. With reserves falling too, it" + Q + "s the September 2019 setup, when a tax date and a Treasury settlement on the same day sent overnight SOFR to 5.25%. Teal may blip up for a day at quarter-ends, when banks trim their balance sheets.",
    you: "Potential for whiplash: calm overnight rates can jump fast. Watch tax days, Treasury settlements and month-ends, the dates your closings already crowd." },
];
var RP_DOLLARS = "On $100M held: a 10 bp SOFR spike for 5 days costs about $1,400; a 25 bp margin bump at renewal costs about $250,000 a year. The spikes rarely hurt directly; they" + Q + "re the warning light for how much balance sheet your banks will give you, and at what price.";
var RP_WHY = "Why it bunches up: the cash banks lend is one shared pool (reserves), and the things that drain it land on fixed dates for everyone at once: corporate tax days (Apr, Jun, Sep, Dec 15), Treasury settlements (mid- and month-end), and the month-, quarter- and year-end balance-sheet snapshots. Mortgage closings bunch at month-end too, so you need the most balance sheet on the days banks least want to give it.";
function rpGlyph(P, w, h, labels) {
  var s = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">';
  if (P.tea) {
    var pl = function (arr, c, sw) { return '<path d="' + arr.map(function (f, i) { return (i ? "L" : "M") + (2 + i * (w - 4) / 6).toFixed(1) + "," + (2 + f * (h - 4)).toFixed(1); }).join("") + '" fill="none" stroke="' + c + '" stroke-width="' + sw + '" stroke-linejoin="round"/>'; };
    s += '<line x1="0" x2="' + w + '" y1="' + (2 + Z * (h - 4) + 1.5).toFixed(1) + '" y2="' + (2 + Z * (h - 4) + 1.5).toFixed(1) + '" stroke="#8E8E93" stroke-dasharray="2 2"/>';
    s += pl(P.tea, TEALC, 2.2);
    if (P.arrow) s += '<text x="' + (w / 2) + '" y="' + (h * 0.5) + '" fill="' + PURP + '" font-size="' + (labels ? 11 : 9) + '" font-weight="700" text-anchor="middle">' + (P.arrow === "u" ? "↑" : "→ ↓") + " reserves</text>";
    if (labels) s += '<text x="1" y="' + (h - 6) + '" fill="#8E8E93" font-size="8">$0</text>';
    return s + "</svg>";
  }
  var Yg = function (v) { return 3 + (42 - v) / 58 * (h - 6); }, Xg = function (i) { return 3 + i * (w - 6) / 6; };
  s += '<line x1="0" x2="' + w + '" y1="' + Yg(0).toFixed(1) + '" y2="' + Yg(0).toFixed(1) + '" stroke="' + GOLDC + '" stroke-width="1.4" stroke-dasharray="4 2"/>';
  if (P.q != null) s += '<line x1="' + Xg(P.q) + '" x2="' + Xg(P.q) + '" y1="0" y2="' + h + '" stroke="#FFFFFF" stroke-opacity="0.35" stroke-dasharray="2 2"/>';
  var line = function (arr, c, sw) { return '<path d="' + arr.map(function (v, i) { return (i ? "L" : "M") + Xg(i).toFixed(1) + "," + Yg(v).toFixed(1); }).join("") + '" fill="none" stroke="' + c + '" stroke-width="' + sw + '" stroke-linejoin="round"/>'; };
  s += line(P.o, ORNG, 1.4) + line(P.b, CYAN, 2.2);
  if (labels) {
    s += '<text x="' + (w - 1) + '" y="' + (Yg(0) + (P.b[6] < -5 ? -3 : 10)).toFixed(1) + '" fill="' + GOLDC + '" font-size="9" font-weight="700" text-anchor="end">IORB</text>';
    if (P.q != null) s += '<text x="' + (Xg(P.q) + 2) + '" y="8" fill="#AEAEB2" font-size="8">M-end</text>';
  }
  return s + "</svg>";
}
// business days from d to the nearest month-end (the last calendar day of a month)
function bizToMonthEnd(d) {
  var t = tOf(d), dt = new Date(t), best = 99;
  [0, -1, 1].forEach(function (k) {
    var me = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1 + k, 0, 12), lo = Math.min(me, t), hi = Math.max(me, t), n = 0;
    for (var x = lo + DAY; x <= hi; x += DAY) { var wd = new Date(x).getUTCDay(); if (wd % 6) n++; }
    if (n < best) best = n;
  });
  return best;
}
// the price of cash today (top chart; rules shown in its sheet)
function priceNow() {
  if (!XB.on || !XB.iorb || !XB.on.k.length || !XB.iorb.k.length) return null;
  var ks = XB.on.k.slice(-20), sp = [];
  ks.forEach(function (d) { var i = iorbOn(d); if (i != null) sp.push({ d: d, v: (XB.on.o[d] - i) * 100 }); });
  if (sp.length < 5) return null;
  var last = sp[sp.length - 1].d, avg = sp.reduce(function (t, q) { return t + q.v; }, 0) / sp.length, wk = Math.round(sp.length / 5), l10 = sp.slice(-10);
  var bp = function (v) { return Math.abs(Math.round(v)) + " bps"; };
  var hot = l10.filter(function (q) { return q.v >= 10; });
  var offCal = l10.filter(function (q) { return q.v >= 15 && bizToMonthEnd(q.d) > 2; });
  var top = function (arr) { var b = null; arr.forEach(function (q) { if (!b || q.v > b.v) b = q; }); return b; };
  var r, why;
  if (hot.length >= 3 || offCal.length) { var h = top(offCal.length ? offCal : hot); r = "squeeze"; why = "overnight cash ran " + bp(h.v) + " over what the Fed pays banks, " + (hot.length >= 3 ? hot.length + " of the last 10 days" : "on " + mShort(h.d) + ", away from any month-end"); }
  else if (avg > 0) { r = "scarce"; why = "overnight cash cost " + bp(avg) + " more than the Fed pays banks, on average over the last " + wk + " weeks"; }
  else if (avg >= -5) { r = "bal"; why = "overnight cash cost about what the Fed pays banks (" + bpsS(avg) + " on average over the last " + wk + " weeks)"; }
  else { r = "glut"; why = "overnight cash cost " + bp(avg) + " less than the Fed pays banks, on average over the last " + wk + " weeks"; }
  var P = RP.filter(function (x) { return x.k === r; })[0];
  return { k: r, n: P.n, why: why, day: last };
}
// the Fed's own vocabulary: abundant / ample / scarce, from the same 20 days of SOFR minus IORB
function regimeNow() {
  if (!XB.on || !XB.iorb || !XB.on.k.length) return null;
  var sp = [];
  XB.on.k.slice(-20).forEach(function (d) { var i = iorbOn(d); if (i != null) sp.push((XB.on.o[d] - i) * 100); });
  if (sp.length < 5) return null;
  var avg = sp.reduce(function (t, v) { return t + v; }, 0) / sp.length, hot = sp.filter(function (v) { return v >= 10; }).length;
  var n = avg > 5 || hot >= 3 ? "Scarce" : avg > 0 ? "Ample, edging toward scarce" : avg >= -5 ? "Ample" : "Abundant";
  return { n: n, avg: avg, hot: hot };
}
// excess liquidity today (bottom chart)
function cashNow() {
  if (!XB.rrp || !XB.rrp.k.length || !XB.res || !XB.res.k.length) return null;
  var rl0 = XB.rrp.k[XB.rrp.k.length - 1], rrp = XB.rrp.o[rl0], peak = Math.max.apply(null, XB.rrp.k.map(function (d) { return XB.rrp.o[d]; }));
  // reserves swing $100B+ week to week (Treasury's cash, month-ends), so compare 4-week averages,
  // now vs 3 months earlier, for both reserves and excess liquidity (reverse repo), with a $50B bar for a real move
  var avg4 = function (S, endT) { var ks = S.k.filter(function (d) { var t = tOf(d); return t <= endT && t > endT - 28 * DAY; }); return ks.length ? ks.reduce(function (t, d) { return t + S.o[d]; }, 0) / ks.length : null; };
  var rl = XB.res.k[XB.res.k.length - 1], rNow = XB.res.o[rl], endT = Math.max(tOf(rl), tOf(rl0));
  var rA = avg4(XB.res, endT), rB = avg4(XB.res, endT - 91 * DAY), tA = avg4(XB.rrp, endT), tB = avg4(XB.rrp, endT - 91 * DAY);
  var chg = rA != null && rB != null ? Math.round((rA - rB) / 1000) : null, tchg = tA != null && tB != null ? Math.round(tA - tB) : null;
  // teal: empty (4-week average under $50B), rising, steady or falling; purple: rising, flat or falling
  var tLvl = tA != null ? tA : rrp;
  var tk = tLvl < 50 ? "e" : tchg != null && tchg >= 50 ? "r" : tchg != null && tchg <= -50 ? "f" : "s";
  var pk = chg != null && chg >= 50 ? "u" : chg != null && chg <= -50 ? "d" : "f";
  var k = tk === "e" ? (pk === "u" ? "eu" : "ef") : tk;
  var P = RPC.filter(function (x) { return x.k === k; })[0];
  return { k: k, n: P.n, day: rl0, why: "money funds" + Q + " cash parked at the Fed " + (tk === "e" ? "is down to " : "is ") + fmtB(rrp) + (peak > 500 ? " (peak $" + (peak / 1000).toFixed(1) + "T)" : "") +
    (tk !== "e" && tchg != null ? ", 4-week average " + (tchg < 0 ? "down $" + Math.abs(tchg) : "up $" + tchg) + "B vs 3 months ago" : "") +
    "; reserves $" + (rNow / 1e6).toFixed(2) + "T" + (chg == null ? "" : ", 4-week average " + (chg < 0 ? "down $" + Math.abs(chg) : "up $" + chg) + "B vs 3 months ago") };
}
function rpItem(P, on, lead) {
  return '<div class="it' + (on ? " now" : "") + '"><div class="gl">' + rpGlyph(P, 76, 48, true) + "</div><div><b>" + xEsc(P.n) + (on ? ' <span style="display:inline;color:#FFD60A;font-size:12px">· now</span>' : "") + "</b>" +
    (P.w ? '<span class="mn">Seen: ' + xEsc(P.w) + "</span>" : "") +
    (lead ? '<span style="color:#E5E5EA;font-size:15px;font-weight:500;margin:3px 0 6px">' + xEsc(P.s) + '</span><div style="font-size:12.5px;opacity:0.85">' : "") +
    '<span><i style="color:#98989F;font-style:normal;font-weight:600">You' + Q + "ll see: </i>" + xEsc(P.see) + "</span>" +
    '<span><i style="color:#98989F;font-style:normal;font-weight:600">What' + Q + "s happening: </i>" + xEsc(P.what) + "</span>" +
    (P.why ? '<span><i style="color:#98989F;font-style:normal;font-weight:600">Why it happens: </i>' + xEsc(P.why) + "</span>" : "") +
    '<span><i style="color:#FFD60A;font-style:normal;font-weight:600">Your lines: </i>' + xEsc(P.you) + "</span>" + (lead ? "</div>" : "") + "</div></div>";
}
function openSheet(html) { el("howSheet").innerHTML = html + '<div class="done" id="howDone">Done</div>'; el("howWrap").className = "howWrap on"; }
function openPriceHow() {
  var N0 = priceNow();
  openSheet('<h3>Is overnight cash cheap or tight?</h3><div class="sub2">Above zero, cash is getting scarce, and your banks get pickier about lending it.</div>' +
    (N0 ? '<div class="sub2" style="color:#FFFFFF;font-size:13.5px;line-height:1.45"><b style="color:#FFD60A">Now (' + mShort(N0.day) + "): " + xEsc(N0.n) + "</b>. " + xEsc(N0.why.charAt(0).toUpperCase() + N0.why.slice(1)) + ".</div>" : "") +
    '<div class="sub2"><b style="color:#FFFFFF">How to read a glyph.</b> Each is a cartoon of a few weeks of the chart. The <b style="color:' + GOLDC + '">gold dashed line is IORB</b>, what the Fed pays banks on cash parked there: the bank' + Q + 's do-nothing rate. <b style="color:' + CYAN + '">Blue</b> is overnight SOFR, what borrowing cash overnight costs, and the base your warehouse lines float over. <b style="color:' + ORNG + '">Orange</b> is what the day' + Q + 's costliest borrowers paid; it moves first. The gray dotted vertical line is a month-end. What matters is where blue sits against the gold line: under it, cash is easy; on it, normal; above it, scarce.</div>' +
    RP.map(function (P) { return rpItem(P, N0 && P.k === N0.k); }).join("") +
    (function () {
      var R0 = regimeNow();
      return '<div class="h2" style="font-size:16px;margin-top:18px">The Fed' + Q + 's words: abundant, ample, scarce</div>' +
        (R0 ? '<div class="sub2" style="color:#FFFFFF;font-size:13.5px"><b style="color:#FFD60A">Now: ' + xEsc(R0.n) + "</b>. SOFR averaged " + xEsc(bpsS(R0.avg)) + " vs IORB over the last 20 days" + (R0.hot ? ", with " + R0.hot + " day" + (R0.hot > 1 ? "s" : "") + " at +10 bps or more" : "") + ".</div>" : "") +
        '<div class="sub2">This is how the Fed and the market describe the same thing. <b style="color:#FFFFFF">Abundant</b>: so much cash that changes in reserves don' + Q + 't move overnight rates (2021' + String.fromCharCode(8211) + '22). <b style="color:#FFFFFF">Ample</b>: rates start to respond a little as reserves change; where the Fed says it wants to be. <b style="color:#FFFFFF">Scarce</b>: small drops in reserves cause big jumps in rates (Sep 2019). There' + Q + 's no official line; the Fed watches several signals, starting with where overnight rates sit against IORB, which is this chart.</div>' +
        '<div class="sub2">How the label is set, on the 20-day average of SOFR minus IORB: Abundant below ' + String.fromCharCode(8722) + '5 bps; Ample ' + String.fromCharCode(8722) + '5 to 0; Ample, edging toward scarce 0 to +5; Scarce above +5, or +10 bps or more on 3 or more of the last 20 days.</div>';
    })() +
    '<div class="sub2" style="margin-top:14px">' + xEsc(RP_WHY) + "</div>" +
    '<div class="sub2"><b>$ scale.</b> ' + xEsc(RP_DOLLARS) + "</div>" +
    '<div class="sub2">How today is tagged (SOFR minus IORB, last 20 business days): Cash crunch if it was +10 bps or more on 3+ of the last 10 days, or +15 or more on a day not within 2 business days of a month-end; else, by the 20-day average (one-day month-end pops count as normal): Cash getting tight if it averaged above 0, Normal from −5 to 0, Cash everywhere below −5 (the same lines as the Fed-regime label: Abundant, Ample, edging toward scarce). Glyphs are schematic, not data.</div>');
}
function openCashHow() {
  var N0 = cashNow();
  openSheet('<h3>How much excess liquidity is left?</h3><div class="sub2">No excess liquidity = potential for whiplash in overnight rates and your banks' + Q + ' appetite.</div>' +
    (N0 ? '<div class="sub2" style="color:#FFFFFF;font-size:13.5px;line-height:1.45"><b style="color:#FFD60A">Now (' + mShort(N0.day) + "): " + xEsc(N0.n) + "</b>. " + xEsc(N0.why.charAt(0).toUpperCase() + N0.why.slice(1)) + ".</div>" : "") +
    '<div class="sub2"><b style="color:#FFFFFF">How to read a glyph.</b> <b style="color:' + TEALC + '">Teal is excess liquidity</b>: money funds' + Q + ' cash parked at the Fed overnight (reverse repo), idle cash that can move instantly to whoever needs it. <b style="color:' + PURP + '">Purple</b> is bank reserves, the cash banks hold at the Fed and lend from. The dashed line is $0. With excess liquidity, a surge in demand for cash gets absorbed; with none, it lands on banks' + Q + ' reserves and overnight rates can whiplash.</div>' +
    '<div class="sub2"><b style="color:#FFFFFF">Who moves teal.</b> Money funds, not banks. Each day they choose: park cash at the Fed, buy Treasury bills, or lend it in private repo. Teal drains when the Treasury sells lots of bills or repo pays more than the Fed; it jumps for a day or two at quarter-ends, when banks trim their balance sheets and the funds have nowhere else to put cash. It' + Q + 's a gauge of idle cash, not a lever.</div>' +
    RPC.map(function (P) { return rpItem(P, N0 && P.k === N0.k, true); }).join("") +
    '<div class="sub2" style="margin-top:14px">' + xEsc(RP_WHY) + "</div>" +
    '<div class="sub2">How today is tagged, on 4-week averages vs. 3 months earlier (reserves swing $100B+ week to week, so a move counts only at $50B or more). Teal is empty under $50B, otherwise rising, steady or falling, and that picks the pattern. Once teal is empty, reserves decide: Reserves refilling if they' + Q + 're up $50B+, else No excess liquidity left. Glyphs are schematic, not data, and show teal against $0; on the chart the two lines use different scales, so read which way each is heading, not which one sits on top.</div>');
}
el("priceHow").addEventListener("click", openPriceHow);
el("cashHow").addEventListener("click", openCashHow);
el("howWrap").addEventListener("click", function (ev) { if (ev.target.id === "howWrap" || ev.target.id === "howDone") el("howWrap").className = "howWrap"; });
// plain-language notes under the three small charts: what it shows, today, what it means for your lines
function xpHtml(parts) {
  return parts.filter(function (q) { return q && q[1]; }).map(function (q) { return q[0] ? "<p><b>" + q[0] + ".</b> " + q[1] + "</p>" : '<p class="src">' + q[1] + "</p>"; }).join("");
}
function renderExplainers() {
  if (!X || !XB.on || !XB.on.k.length) return;
  var errs = Object.keys(X.serErr || {}).map(function (k) { return X.serErr[k]; });
  var last = XB.on.k[XB.on.k.length - 1], on = xVal(XB.on, last), io = XB.iorb ? xVal(XB.iorb, last) : null, lo = XB.lo ? xVal(XB.lo, last) : null, up = XB.up ? xVal(XB.up, last) : null;
  var bp = function (v) { return Math.abs(Math.round(v)) + " bps"; };
  var t2 = null;
  if (on != null && lo != null && up != null) {
    t2 = "On " + mShort(last) + ", overnight SOFR was " + pct(on) + ", " + bp((on - lo) * 100) + " above the bottom of the Fed" + Q + "s " + lo.toFixed(2) + String.fromCharCode(8211) + up.toFixed(2) + "% range" +
      (io != null ? " and " + (Math.abs(on - io) < 0.005 ? "right at IORB" : bp((on - io) * 100) + (on > io ? " over" : " under") + " IORB") : "") + ". " +
      (on > up ? "That" + Q + "s above the top of the range: the Fed has lost its grip on overnight rates for now." : io != null && on > io ? "Above IORB means lenders can do better in the market than at the Fed: cash is getting scarce." : "Inside the range and at or under IORB: normal.");
  }
  el("n2").innerHTML = (errs.length ? '<p style="color:#FF9F0A">Not updated: ' + xEsc(errs.join("; ")) + ".</p>" : "") + xpHtml([
    ["What it shows", "The shaded band is the Fed" + Q + "s target range for overnight rates. The gold dashed line is IORB, what the Fed pays banks on cash they leave at the Fed. Banks rarely lend overnight for less, so it works as a soft ceiling. Blue is overnight SOFR, the base your warehouse lines float over."],
    ["Today", t2],
    ["For your lines", "SOFR moves when the Fed moves the band. Inside the band, your cost is the Fed" + Q + "s rate plus your margin. SOFR pushing up toward or past the gold line means cash is getting scarce; the next chart shows how much."]
  ]);
  var P0 = priceNow(), R0 = regimeNow(), RPn = P0 && RP.filter(function (x) { return x.k === P0.k; })[0];
  el("n3").innerHTML = xpHtml([
    ["What it shows", "Blue is what overnight cash costs (SOFR) minus what the Fed pays banks to do nothing (IORB, the gold zero line). Below zero, cash is plentiful; near zero, normal; above zero, scarce. Orange is the same for the day" + Q + "s costliest borrowers; it moves first. Orange spiking alone at a month-end (gray dotted lines) is calendar noise; blue spiking with it means everyone is paying up."],
    ["Today", P0 ? xEsc(P0.n) + ": " + xEsc(P0.why) + "." + (R0 ? " In the Fed" + Q + "s words, reserves are " + xEsc(R0.n.toLowerCase()) + "." : "") : null],
    ["For your lines", RPn ? xEsc(RPn.you) : null]
  ]);
  var C0 = cashNow(), RCn = C0 && RPC.filter(function (x) { return x.k === C0.k; })[0];
  el("n4").innerHTML = xpHtml([
    ["What it shows", "Purple (left scale) is bank reserves: the cash banks keep at the Fed and lend from. Teal (right scale) is excess liquidity: cash money market funds park at the Fed overnight (reverse repo) because no one else pays them more for it. It" + Q + "s idle cash that can move to whoever needs it on a tight day. The two lines use different scales: read which way each is heading, not which one sits on top."],
    ["Why teal moves", "Money funds, not banks, make this choice: park cash at the Fed, buy Treasury bills, or lend it in private repo. Teal drains when the Treasury sells lots of bills or repo pays more than the Fed, and jumps for a day or two at quarter-ends, when banks trim their balance sheets for the reporting date and the funds have nowhere else to put cash. Read it as a gauge of idle cash, not a lever."],
    ["Today", C0 ? xEsc(C0.n) + ": " + xEsc(C0.why) + "." : null],
    ["For your lines", RCn ? xEsc(RCn.you) : null],
    ["", "Source: FRED (NY Fed, Federal Reserve Board)."]
  ]);
}
function renderRepoNow() {
  var P0 = priceNow(), C0 = cashNow();
  el("priceNow").textContent = P0 ? "Now: " + P0.n : "";
  var R0 = regimeNow();
  el("regimeNow").textContent = R0 ? "Fed regime: " + R0.n : "";
  el("cashNow").textContent = C0 ? "Now: " + C0.n : "";
}
function renderAllX() { renderCalls(); renderXCharts(); renderRepoNow(); renderExplainers(); }
window.setExtras = function (x, sched) {
  D.x = x || D.x;
  if (sched && sched.length) { D.sched = sched; window.__sched = sched; renderSched(sched); }
  buildX();
  render(); header(null);
  renderAllX();
};

// on the main chart: FOMC decisions as ticks along the bottom, the latest day as a hollow
// circle with its value, and (when the chart ends today) the futures path and the Fed's dots
function mainExtras(x, y, w, h, m, histW, xf, base, dPath, mainColor) {
  var s = "", lines = [], taken = [];
  var main = [];
  for (var i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 400))) main.push([x(i), y(pts[i].v)]);
  main.push([x(pts.length - 1), y(pts[pts.length - 1].v)]);
  lines.push(main);
  // decisions in view
  DEC.forEach(function (dc) {
    if (dc.date < pts[0].date || dc.date > pts[pts.length - 1].date) return;
    var lo = 0, hi = pts.length - 1;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (pts[mid].date <= dc.date) lo = mid + 1; else hi = mid; }
    var xx = x(lo).toFixed(1);
    s += '<line x1="' + xx + '" x2="' + xx + '" y1="' + (base - (dc.move ? 9 : 6)) + '" y2="' + base + '" stroke="' + decColor(dc) + '" stroke-width="' + (dc.move ? 2.2 : 1.4) + '"/>';
  });
  var lx = x(pts.length - 1), ly = y(pts[pts.length - 1].v), P = [m.l, w - m.r - 2, m.t, base - 10];
  var key = el("aheadKey");
  key.innerHTML = (FUTC ? '<span><i style="background:repeating-linear-gradient(90deg,' + PATHC + ' 0 5px,transparent 5px 8px)"></i>Futures, as SOFR</span>' : "") +
    (FUTC && FUTC.dots.length ? '<span><i style="background:transparent;border:2px solid ' + PINK + ';width:8px;height:8px;border-radius:50%"></i>Fed median dot, as SOFR</span>' : "") +
    (DEC.length ? '<span style="color:#98989F;font-weight:500">FOMC ticks: <b style="color:#30D158">cut</b> · <b style="color:#FF453A">hike</b> · hold</span>' : "");
  key.style.display = key.innerHTML ? "" : "none";
  if (FUTC) {
    s += '<line x1="' + lx.toFixed(1) + '" x2="' + lx.toFixed(1) + '" y1="' + m.t + '" y2="' + base + '" stroke="#8E8E93" stroke-opacity="0.6" stroke-dasharray="2 3"/>';
    s += '<text x="' + (lx + 4).toFixed(1) + '" y="' + (m.t + 10) + '" fill="#8E8E93" font-size="10" font-weight="600">Ahead</text>';
    FUTC.meets.forEach(function (mt) { var xx = xf(tOf(mt.date)).toFixed(1); s += '<line x1="' + xx + '" x2="' + xx + '" y1="' + (base - 6) + '" y2="' + base + '" stroke="#8E8E93" stroke-width="1.4"/>'; });
    var pd = "M" + lx.toFixed(1) + "," + ly.toFixed(1), pl = [[lx, ly]];
    FUTC.pts.forEach(function (q, k) { if (k % 2 && k !== FUTC.pts.length - 1) return; var xx = xf(q[0]), yy = y(q[1]); pd += "L" + xx.toFixed(1) + "," + yy.toFixed(1); pl.push([xx, yy]); });
    s += '<path d="' + pd + '" fill="none" stroke="' + PATHC + '" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round"/>';
    lines.push(pl);
    var lp = FUTC.pts[FUTC.pts.length - 1], ex = xf(lp[0]), ey = y(lp[1]);
    s += '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="3" fill="' + PATHC + '"/>';
    FUTC.dots.forEach(function (dt) { s += '<circle cx="' + xf(dt.t).toFixed(1) + '" cy="' + y(dt.v).toFixed(1) + '" r="4.5" fill="#1C1C1E" stroke="' + PINK + '" stroke-width="2"/>'; });
    // labels: today first, then the path's end, then the dots
    var lab = function (xx, yy, txt, col) { var tw = txt.length * 6.1 + 4, bx = endSpot(xx, yy, tw, 13, P, lines, taken); s += '<text x="' + (bx[0] + 2).toFixed(1) + '" y="' + (bx[1] + 10.5).toFixed(1) + '" fill="' + col + '" font-size="11" font-weight="700">' + txt + "</text>"; };
    s += '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="4.5" fill="#1C1C1E" stroke="' + mainColor + '" stroke-width="2"/>';
    lab(lx, ly, pct(pts[pts.length - 1].v), mainColor);
    lab(ex, ey, pct(lp[1]), PATHC);
    if (w - m.r - lx > 70) FUTC.dots.forEach(function (dt) { lab(xf(dt.t), y(dt.v), String.fromCharCode(8217) + dt.y.slice(2) + " " + pct(dt.v), PINK); });
    s += '<text x="' + (w - m.r) + '" y="' + (h - 6) + '" fill="#98989F" font-size="11" text-anchor="end">' + (FUTC.t1 - FUTC.t0 < 75 * DAY ? fmtDate(isoOf(FUTC.t1)) : mYr(isoOf(FUTC.t1))) + "</text>";
  } else {
    s += '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="4.5" fill="#1C1C1E" stroke="' + mainColor + '" stroke-width="2"/>';
    var txt = pct(pts[pts.length - 1].v), tw = txt.length * 6.1 + 4, bx = endSpot(lx, ly, tw, 13, [m.l, w - 2, m.t, base - 10], lines, taken);
    s += '<text x="' + (bx[0] + 2).toFixed(1) + '" y="' + (bx[1] + 10.5).toFixed(1) + '" fill="' + mainColor + '" font-size="11" font-weight="700">' + txt + "</text>";
  }
  return s;
}
// holding the chart right of today: the expected 30-day average that day
function scrubFuture(px) {
  var span = geo.w - geo.m.l - geo.m.r - geo.hw, t = FUTC.t0 + (px - geo.m.l - geo.hw) / span * (FUTC.t1 - FUTC.t0);
  var p = futAt(FUTC, t);
  if (!p) return;
  var cx = geo.xf(p[0]), cy = geo.y(p[1]);
  el("cur").setAttribute("visibility", "visible");
  el("curLine").setAttribute("x1", cx); el("curLine").setAttribute("x2", cx);
  el("curDot").setAttribute("cx", cx); el("curDot").setAttribute("cy", cy);
  var delta = p[1] - D.pts[N - 1].v;
  el("value").textContent = fmtV(p[1]);
  el("change").textContent = fmtC(delta); el("change").style.color = colorFor(delta);
  var mt = null; FUTC.meets.forEach(function (q) { if (tOf(q.date) < p[0]) mt = q; });
  var dot = null; FUTC.dots.forEach(function (q) { if (Math.abs(q.t - p[0]) < 12 * DAY) dot = q; });
  el("sub").textContent = "Expected " + fmtDate(isoOf(p[0])) + " (futures)  ·  overnight " + p[2].toFixed(2) + "%" + (mt ? " after " + mShort(mt.date) : "") + (dot ? "  ·  Fed dot " + dot.ff.toFixed(2) + "% fed funds" : "");
}

function endSpot(x, y, tw, th, P, lines, taken) {
  var c = [[x + 6, y - th / 2], [x - tw / 2, y - 7 - th], [x - tw / 2, y + 7], [x - tw - 6, y - th / 2], [x + 6, y - th - 5], [x + 6, y + 5], [x - tw / 2, y - 19 - th], [x - tw / 2, y + 19]];
  var hits = function (b) {
    var n = 0;
    taken.forEach(function (o) { if (b[0] < o[2] + 3 && o[0] < b[2] + 3 && b[1] < o[3] + 2 && o[1] < b[3] + 2) n += 10; });
    lines.forEach(function (L) {
      var ln = L.p || L, wt = L.w || 1;
      for (var i = 1; i < ln.length; i++) {
        var p = ln[i - 1], q = ln[i];
        if (Math.max(p[0], q[0]) < b[0] - 1 || Math.min(p[0], q[0]) > b[2] + 1 || Math.max(p[1], q[1]) < b[1] - 1 || Math.min(p[1], q[1]) > b[3] + 1) continue;
        var k = Math.max(1, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / 2));
        for (var j = 0; j <= k; j++) { var sx = p[0] + (q[0] - p[0]) * j / k, sy = p[1] + (q[1] - p[1]) * j / k; if (sx >= b[0] - 1 && sx <= b[2] + 1 && sy >= b[1] - 1 && sy <= b[3] + 1) { n += wt; break; } }
      }
    });
    return n;
  };
  var best = null, bn = 1e9;
  c.forEach(function (pt, k) {
    // the spots centered over or under the dot slide sideways to stay inside the plot
    var x0 = k === 1 || k === 2 || k > 5 ? Math.max(P[0], Math.min(P[1] - tw, pt[0])) : pt[0], b = [x0, pt[1], x0 + tw, pt[1] + th];
    if (b[0] < P[0] || b[2] > P[1] || b[1] < P[2] || b[3] > P[3]) return;
    var n = hits(b); if (n < bn) { bn = n; best = b; }
  });
  if (!best) { var bx = Math.max(P[0], Math.min(P[1] - tw, x - tw / 2)), by = Math.max(P[2], Math.min(P[3] - th, y - 7 - th)); best = [bx, by, bx + tw, by + th]; }
  taken.push(best);
  return best;
}
// ---- Touch handling ----
// One finger scrubs. Where the payload enables zoom: two fingers pinch to
// zoom the time axis and drag to pan, and a double-tap resets to the last
// range button. All touches land on a layer that is never redrawn, so a
// gesture keeps working while the chart underneath is rebuilt.
var touchLayer = el("touch");
var fingers = {};        // pointerId -> { x, y }
var pinch = null;        // state captured when the second finger lands
var pinchLock = false;   // true from pinch start until every finger lifts
var pendingWin = null, rafId = 0, lastTap = null;

function fingerIds() { return Object.keys(fingers); }
function plotBox() {
  var rect = svg.getBoundingClientRect();
  return { left: rect.left + geo.m.l, width: geo.hw || (geo.w - geo.m.l - geo.m.r) };
}
function pinchNow() {
  var k = fingerIds(), p = fingers[k[0]], q = fingers[k[1]];
  var dx = p.x - q.x, dy = p.y - q.y;
  return { dist: Math.max(Math.sqrt(dx * dx + dy * dy), 10), mid: (p.x + q.x) / 2 };
}
function fracAt(clientX) {
  var box = plotBox();
  return Math.max(0, Math.min(1, (clientX - box.left) / box.width));
}
function scheduleWindow(a, b) {
  pendingWin = [a, b];
  if (rafId) return;
  rafId = requestAnimationFrame(function () {
    rafId = 0;
    var p = pendingWin; pendingWin = null;
    if (Math.round(p[0]) === win.a && Math.round(p[1]) === win.b) return;
    highlight(null); // a custom window matches no range button
    applyWindow(p[0], p[1]);
  });
}

var tapDown = null; // the second tap of a possible double-tap, until its finger lifts
function onDown(e) {
  fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
  var n = fingerIds().length;
  if (n === 2 && D.zoom) {
    var st = pinchNow(), span = win.b - win.a;
    // Remember which data point sits between the fingers; it stays there.
    pinch = { dist: st.dist, span: span, anchor: win.a + fracAt(st.mid) * span };
    pinchLock = true; tapDown = null;
    var c = el("cur");
    if (c) c.setAttribute("visibility", "hidden");
    header(null);
  } else if (n === 1 && !pinchLock) {
    var now = Date.now();
    if (D.zoom && lastTap && now - lastTap.t < 320 && Math.abs(e.clientX - lastTap.x) < 30) {
      // the second tap of a double-tap: acted on when the finger lifts, so a pinch that starts right after a tap doesn't reset the view
      tapDown = { t: now, x: e.clientX };
      return;
    }
    lastTap = { t: now, x: e.clientX };
    scrub(e.clientX);
  }
}
function onMove(e) {
  if (!fingers[e.pointerId]) return; // hovering mouse, or a finger we never saw land
  fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
  if (pinch && fingerIds().length >= 2) {
    var st = pinchNow();
    // Fingers apart = fewer points in view. The anchored point follows the
    // midpoint of the fingers, which is also what makes a two-finger drag pan.
    var lo0 = LO(), full = N - 1 - lo0;
    var span = Math.max(Math.min(MIN_WIN_SPAN, full), Math.min(full, pinch.span * pinch.dist / st.dist));
    var a = pinch.anchor - fracAt(st.mid) * span, b = a + span;
    if (a < lo0) { b += lo0 - a; a = lo0; }
    if (b > N - 1) { a -= b - (N - 1); b = N - 1; }
    scheduleWindow(Math.max(lo0, a), b);
  } else if (!pinchLock) {
    scrub(e.clientX);
  }
}
function onUp(e) {
  delete fingers[e.pointerId];
  var n = fingerIds().length;
  if (n < 2) pinch = null;
  if (n === 0) { if (tapDown && !pinchLock && e.type !== "pointercancel" && Date.now() - tapDown.t < 450 && Math.abs(e.clientX - tapDown.x) < 30) { lastTap = null; select(curRange); } tapDown = null;
    if (!pinchLock) endScrub();
    pinchLock = false;
  }
}
touchLayer.addEventListener("pointerdown", onDown);
touchLayer.addEventListener("pointermove", onMove);
touchLayer.addEventListener("pointerup", onUp);
touchLayer.addEventListener("pointercancel", onUp);
touchLayer.addEventListener("pointerleave", onUp);
// Keep the page itself from zooming under a pinch
document.addEventListener("gesturestart", function (e) { e.preventDefault(); });

var btns = document.querySelectorAll("#seg button");
for (var b = 0; b < btns.length; b++) {
  btns[b].addEventListener("click", function () { select(this.getAttribute("data-r")); });
}
window.addEventListener("resize", function () { render(); header(null); });
// Redraw once the page knows its real width: some phones lay the page out
// after the first draw, which left charts cut off or squeezed.
function refit() {
  var cw = svg.clientWidth;
  if (cw && geo && Math.abs(cw - geo.w) > 1) { render(); header(null); }
}
[60, 250, 700, 1500].forEach(function (ms) { setTimeout(refit, ms); });
window.addEventListener("load", refit);
if (window.ResizeObserver) new ResizeObserver(refit).observe(svg);

// Tap a legend entry to hide or show its line. The legend is rebuilt on
// every update, so listen on the container, not the entries.
el("legend").addEventListener("click", function (e) {
  var t = e.target;
  while (t && t !== this && !(t.getAttribute && t.getAttribute("data-k") !== null)) t = t.parentNode;
  if (!t || t === this) return;
  var k = +t.getAttribute("data-k");
  HIDDEN[k] = !HIDDEN[k];
  render();
  header(null);
});

// Band mode: a taller chart, and the Change / Levels switch
if (BAND) {
  svg.style.height = "380px";
  el("viewSeg").style.display = "flex";
  var vbtns = document.querySelectorAll("#viewSeg button");
  for (var vb = 0; vb < vbtns.length; vb++) {
    vbtns[vb].className = vbtns[vb].getAttribute("data-v") === bandView ? "on" : "";
    vbtns[vb].addEventListener("click", function () {
      bandView = this.getAttribute("data-v");
      for (var z = 0; z < vbtns.length; z++) {
        vbtns[z].className = vbtns[z] === this ? "on" : "";
      }
      render();
      header(null);
    });
  }
}

// Stats grid: four range stats, then one row per rate behind the number
(function () {
  var rows = [["High", "sHigh"], ["Low", "sLow"], ["Average", "sAvg"], ["Change", "sChg"]];
  for (var k = 0; k < D.legs.length; k++) rows.push([D.legs[k].label, "leg" + k]);
  var html = "";
  for (var r = 0; r < rows.length; r++) {
    html += '<div class="stat"><span>' + rows[r][0] + '</span><span id="' + rows[r][1] + '"></span></div>';
  }
  el("stats").innerHTML = html;
})();

// Market mix section (only for charts that carry one)
(function () {
  if (!D.mix) return;
  var bar = "", rows = '<div class="mixrow head"><span>Product</span><span>Share</span><span>Rate</span><span>Adds</span></div>';
  for (var k = 0; k < D.mix.rows.length; k++) {
    var r = D.mix.rows[k];
    bar += '<div style="width:' + r.share + '%;background:' + r.color + '"></div>';
    rows += '<div class="mixrow"><span><i class="dot" style="background:' + r.color + '"></i>' + r.label +
            '</span><span>' + r.share.toFixed(1) + '%</span><span>' + r.rate.toFixed(2) +
            '%</span><span>' + (r.share * r.rate / 100).toFixed(2) + '</span></div>';
  }
  rows += '<div class="mixrow total"><span>Weighted average</span><span>100%</span><span>' +
          D.mix.total.toFixed(2) + '%</span><span></span></div>';
  el("mixBar").innerHTML = bar;
  el("mixRows").innerHTML = rows;
  el("mixNote").textContent = D.mix.note;
  el("mix").style.display = "block";
})();

// ---- Release schedule: sources by next update, the first few shown, tap for all
var schedAll = false, SM = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], SW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function schedMd(t) { return SM[t.getMonth()] + " " + t.getDate(); }
function schedWin(r) { var a = new Date(r.next), b = new Date(r.to || r.next); return schedMd(a) === schedMd(b) ? schedMd(a) : a.getMonth() === b.getMonth() ? schedMd(a) + "–" + b.getDate() : schedMd(a) + "–" + schedMd(b); }
function schedAgo(iso) { var m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? Math.max(1, m) + " min ago" : m < 48 * 60 ? Math.round(m / 60) + " hrs ago" : Math.round(m / 1440) + " days ago"; }
// { main, sub, late } for the next-update column
function schedState(r) {
  if (!r.next) return { main: '<span style="color:#8E8E93">not scheduled</span>', sub: "" };
  var now = Date.now(), from = Date.parse(r.next), to = Date.parse(r.to || r.next) + 864e5;
  if (!r.approx) {
    if (from < now) return { main: '<span style="color:#FF9F0A">posting</span>', sub: "" };
    var t = new Date(from), h = t.getHours() % 12 || 12, mi = t.getMinutes();
    return { main: (from - now < 6 * 864e5 ? SW[t.getDay()] + " " : "") + schedMd(t) + ", " + h + (mi ? ":" + (mi < 10 ? "0" : "") + mi : "") + (t.getHours() >= 12 ? "p" : "a"), sub: "" };
  }
  if (now < from) return { main: "about " + schedWin(r), sub: "" };
  if (now <= to) { var dd = Math.floor((now - from) / 864e5), endD = new Date(Date.parse(r.to || r.next)); return { main: '<span style="color:#FF9F0A">due now</span>', sub: "since " + schedMd(new Date(from)) + (dd >= 1 ? " (" + dd + (dd === 1 ? " day" : " days") + ")" : "") + (r.to && r.to !== r.next ? "<br>late after " + schedMd(endD) : ""), late: true }; }
  var days = Math.max(1, Math.floor((now - to) / 864e5) + 1);
  return { main: '<span style="color:#FF9F0A">' + days + (days === 1 ? " day" : " days") + " late</span>", sub: "was due by " + schedMd(new Date(Date.parse(r.to || r.next))), late: true };
}
// why it isn't in yet, from the widget's last look at the source
function schedWhy(r) {
  var s = "";
  if (r.cadence && r.cadence.indexOf("not fetched") === 0) return "Not fetched automatically: its numbers are typed into the script each spring, so this stays late until the script is updated.";
  if (r.err) s = "Last check failed: " + r.err;
  else if (r.checked) s = (Date.parse(r.checked) < Date.parse(r.next) ? "Last checked " + schedAgo(r.checked) + ", before it was due" : "Checked " + schedAgo(r.checked) + ": not posted yet");
  else s = "Not posted yet";
  return s + (r.cadence ? " (" + r.cadence + ")" : "") + ".";
}
function schedEsc(t) { return String(t).split("&").join("&amp;").split("<").join("&lt;"); }
function renderSched(rows) {
  var box = document.getElementById("sched");
  if (!box) return;
  rows = (rows || []).slice().sort(function (p, q) { return (p.next ? Date.parse(p.next) : 9e15) - (q.next ? Date.parse(q.next) : 9e15); });
  if (!rows.length) { box.style.display = "none"; return; }
  box.style.display = "";
  var show = schedAll ? rows : rows.slice(0, 3);
  box.innerHTML = '<div class="schedHead"><b>Release schedule</b><span>latest · next update (your time)</span></div>' + (FIXNOTE ? '<div class="fixMsg ok">' + schedEsc(FIXNOTE) + "</div>" : "") +
    show.map(function (r) {
      var st = schedState(r);
      return '<div class="schedRow"><span class="schedName">' + schedEsc(r.name) + (r.every ? "<i>" + schedEsc(r.every) + "</i>" : "") + (st.late ? '<i class="schedWhy">' + schedEsc(schedWhy(r)) + "</i>" : "") + (st.late ? fixBtn(r) : "") + '</span><span class="schedLast">' + schedEsc(r.last) + '</span><span class="schedNext">' + st.main + (st.sub ? "<i>" + st.sub + "</i>" : "") + "</span></div>" + (st.late && FIXOPEN[r.name] ? fixPanel(r, st) : "");
    }).join("") +
    (rows.length > 3 ? '<div class="schedMore">' + (schedAll ? "Show fewer" : "All " + rows.length + " sources") + "</div>" : "");
}
document.addEventListener("click", function (e) { var t = e.target && e.target.closest ? e.target.closest(".schedMore") : null; if (!t) return; schedAll = !schedAll; renderSched(window.__sched); });
// ---------- Fix panel: page side (shared by the widgets with the standard release schedule) ----------
// Late rows get "Fix ›": details, Retry now, Open the source, Copy report for Claude.
// Page code: no backticks, no dollar-brace, no backslashes. Master copy: tools/fix_kit_page.js.
var FIXOPEN = {}, FIXMSG = {}, FIXBUSY = {}, FIXNOTE = "";
(function () {
  var css = document.createElement("style");
  css.textContent = ".fixBtn{display:inline-block;margin-top:5px;font:inherit;font-size:11.5px;font-weight:600;color:#FF9F0A;background:rgba(255,159,10,0.14);border:none;border-radius:8px;padding:4px 10px}" +
    ".fixPanel{margin:2px 0 8px;padding:9px 10px;border-radius:10px;background:#1C1C1E;border:1px solid #3A3A3C;font-size:11.5px;color:#C7C7CC;line-height:1.4}" +
    ".fixPanel b{color:#E5E5EA;font-weight:600}.fixPanel .err{color:#FF9F0A;word-break:break-word}" +
    ".fixActs{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.fixActs button{flex:1 1 auto;font:inherit;font-size:12px;font-weight:600;color:#E5E5EA;background:#2C2C2E;border:none;border-radius:9px;padding:8px;min-height:34px}" +
    ".fixActs button.primary{color:#1C1C1E;background:#FF9F0A}.fixActs button:disabled{opacity:0.5}" +
    ".fixMsg{margin-top:7px;color:#98989F;font-size:11.5px}.fixMsg.ok{color:#30D158}.fixMsg.bad{color:#FF9F0A}";
  document.head.appendChild(css);
})();
function fixCT(t) {
  if (!t) return "never";
  try { return new Date(t).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " CT"; }
  catch (e) { return String(t); }
}
function fixHost(u) { var m = String(u || "").match(/^https?:..([^/]+)/); return m ? m[1] : ""; }
function fixText(h) { var d = document.createElement("div"); d.innerHTML = h || ""; return d.textContent; }
function fixRow(k) { return (window.__sched || []).filter(function (r) { return r.name === k; })[0]; }
function fixBtn(r) { return '<button class="fixBtn" data-fix="' + schedEsc(r.name) + '">' + (FIXOPEN[r.name] ? "Close ‹" : "Fix ›") + "</button>"; }
function fixPanel(r, st) {
  var m = FIXMSG[r.name], busy = FIXBUSY[r.name];
  return '<div class="fixPanel">' +
    "<div><b>Status:</b> " + schedEsc(fixText(st.main)) + (st.sub ? ", " + schedEsc(fixText(st.sub)) : "") + "</div>" +
    "<div><b>Last checked:</b> " + schedEsc(fixCT(r.checked)) + "</div>" +
    (r.err ? '<div><b>Error:</b> <span class="err">' + schedEsc(r.err) + "</span></div>" : "<div><b>Error:</b> none; the source answered, but the new release isn't in it yet.</div>") +
    (r.page ? "<div><b>Source:</b> " + schedEsc(fixHost(r.page)) + "</div>" : "") +
    '<div class="fixActs"><button class="primary" data-fixkey="' + schedEsc(r.name) + '" data-fixact="retry"' + (busy ? " disabled" : "") + ">" + (busy ? "Refreshing…" : "Retry now") + "</button>" +
    (r.page ? '<button data-fixkey="' + schedEsc(r.name) + '" data-fixact="open">Open the source</button>' : "") +
    '<button data-fixkey="' + schedEsc(r.name) + '" data-fixact="copy">Copy report for Claude</button></div>' +
    (m ? '<div class="fixMsg ' + (m.ok ? "ok" : "bad") + '">' + schedEsc(m.msg) + "</div>" : "") + "</div>";
}
function fixReport(r, st) {
  var NL = String.fromCharCode(10);
  var when = function (t) { if (!t || isNaN(Date.parse(t))) return t || "?"; return r.approx ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : fixCT(t); };
  return ["Housing Widgets · " + (document.title || "__FIX_NAME__") + ": source not coming through",
    "Source: " + r.name + (r.every ? " (" + r.every + ")" : ""),
    "Status: " + fixText(st.main) + (st.sub ? ", " + fixText(st.sub) : ""),
    "Latest data shown: " + r.last,
    "Due: " + when(r.next) + (r.to && r.to !== r.next ? " to " + when(r.to) : ""),
    "Last checked: " + fixCT(r.checked),
    "Error: " + (r.err || "none (source answered; release not in it yet)"),
    "Why shown: " + schedWhy(r),
    "Source page: " + (r.page || "none listed"),
    "Report made: " + fixCT(Date.now())].join(NL);
}
document.addEventListener("click", function (e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-fix],[data-fixact]") : null;
  if (!t) return;
  var k = t.getAttribute("data-fix");
  if (k != null) { FIXOPEN[k] = !FIXOPEN[k]; renderSched(window.__sched); return; }
  var key = t.getAttribute("data-fixkey"), act = t.getAttribute("data-fixact"), r = fixRow(key);
  if (!r) return;
  if (act === "open") { if (r.page) window.__openUrl = r.page; return; }
  if (act === "retry") { FIXBUSY[key] = true; FIXMSG[key] = null; FIXNOTE = ""; window.__fixReq = { key: key, action: "retry" }; }
  if (act === "copy") window.__fixReq = { key: key, action: "copy", text: fixReport(r, schedState(r)) };
  renderSched(window.__sched);
});
window.__takeFix = function () { var q = window.__fixReq; window.__fixReq = null; return q ? JSON.stringify(q) : null; };
window.__takeOpen = function () { var u = window.__openUrl; window.__openUrl = null; return u || null; };
window.fixDone = function (res) {
  if (!res || res.key == null) return;
  FIXBUSY[res.key] = false;
  var r = fixRow(res.key), st = r ? schedState(r) : null;
  if (res.after) res = { key: res.key, ok: !(st && st.late), msg: !r ? "Refreshed." : st.late ? "Still late after refreshing. " + schedWhy(r) : "Up to date now: latest " + r.last + "." };
  FIXMSG[res.key] = res;
  if (r && st && st.late) FIXOPEN[res.key] = true;
  else { FIXOPEN[res.key] = false; FIXNOTE = (r ? r.name + ": " : "") + res.msg; }
  renderSched(window.__sched);
};
// ---------- end Fix panel (page) ----------
window.__sched = D.sched || []; renderSched(window.__sched);
buildX();
el("ticker").textContent = D.ticker;
el("name").textContent = D.name;
if (D.staleNote) { el("staleNote").textContent = D.staleNote; el("staleNote").style.display = ""; }
el("unit").textContent = D.unit;
el("note").textContent = D.note;
select("3M");
renderAllX();
window.addEventListener("resize", renderAllX);
// For the Share button: what this view is and how current
window.shareInfo = function () {
  var p = D.pts[D.pts.length - 1].date.split("-");
  return { title: D.ticker, name: D.name, asOf: MONTHS[+p[1] - 1] + " " + (+p[2]) + ", " + p[0] };
};
</script>
<script>__PRINT__</script>
<script>__SHARE__</script>
</body>
</html>`;

async function presentDetail(payload, data) {
  // A script can supply its own PDF layout (PRINT_PAGE_JS); others use the general one
  const print = typeof PRINT_PAGE_JS !== "undefined" ? PRINT_PAGE_JS : "";
  const htmlFor = (p) => DETAIL_HTML.replace("__DATA__", () => JSON.stringify(p))
    .replace("__PRINT__", () => print)
    .replace("__SHARE__", () => SHARE_PAGE_JS);
  const wv = updWV(new WebView());
  await wv.loadHTML(...updArgs(htmlFor(payload)));
  // the page opens with what's saved; the extras (FRED, the Fed's calendar, futures) fill in after
  await presentWithSharing(wv, async (isOpen) => {
    const push = async (ex) => {
      let sched = [];
      try { sched = fixPages(await sofrSchedule(data, ex)); } catch (e) {}
      if (isOpen()) await wv.evaluateJavaScript(`window.setExtras && window.setExtras(${JSON.stringify(extraPayload(ex))}, ${JSON.stringify(sched)});0`);
    };
    let first = null;
    const firstDone = new Promise((r) => { first = r; });
    FIX_RETRY = async () => {
      await firstDone;
      try { data = await getData(); } catch (e) {}
      await push(await refreshExtras(true));
    };
    try { await push(await refreshExtras(false)); } catch (e) {}
    first();
  });
}


// ---------- Full view extras: where SOFR is headed, the Fed's range, repo stress ----------
// All read when the full view opens (and saved, so the page draws at once next time):
// - FRED, daily: overnight SOFR (SOFR) and its 99th percentile (SOFR99), the effective fed
//   funds rate (EFFR), interest on reserve balances (IORB), the target range (DFEDTARL/U),
//   overnight reverse repo (RRPONTSYD, $B); weekly: bank reserves (WRESBAL, $M).
// - FRED (ALFRED vintages): the Fed's median dot (FEDTARMD), each projection round.
// - The FOMC calendar (federalreserve.gov), weekly.
// - Fed funds futures (CBOT ZQ, prices from Yahoo), every 2 hours: the expected effective
//   rate after each of the next 8 meetings, the way CME's FedWatch works it out (the same
//   method as the Inflation widget), turned into SOFR by adding SOFR's average gap to fed
//   funds over the last 20 days. Also as priced a week and a month ago.
const EXTRA_FILE = "sofr30-extra-v1.json";
const PATH_EVERY_H = 2;
const FOMC_EVERY_D = 7;
const PATH_MEETINGS = 8;
const SPREAD_DAYS = 20;
const FED = "https://www.federalreserve.gov";
const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_RE = MONF.join("|");
const BROWSER_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
function isoDay(d) { return d.toISOString().slice(0, 10); }
function todayCT() { return centralParts(new Date()).ymd; }
function extraRead() { try { const fm = FileManager.local(), p = fm.joinPath(fm.documentsDirectory(), EXTRA_FILE); if (fm.fileExists(p)) return JSON.parse(fm.readString(p)); } catch (e) {} return {}; }
function extraWrite(o) { try { const fm = FileManager.local(); fm.writeString(fm.joinPath(fm.documentsDirectory(), EXTRA_FILE), JSON.stringify(o)); } catch (e) {} }
const errText = (e) => String((e && e.message) || e).slice(0, 160);

async function getText(urls, ua) {
  let last = null;
  for (const u of urls) {
    try {
      const r = new Request(u);
      r.headers = { "User-Agent": ua || BROWSER_UA };
      r.timeoutInterval = 25;
      const t = await r.loadString();
      const code = (r.response && r.response.statusCode) || 0;
      if (code === 200 && t) return t;
      last = new Error(`${u.split("/")[2]} answered HTTP ${code}`);
    } catch (e) { last = new Error(`couldn't reach ${u.split("/")[2]} (${String((e && e.message) || e).slice(0, 60)})`); }
  }
  throw last || new Error("couldn't load");
}
function htmlLines(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/td|\/th|\/h\d|\/strong|\/a|\/span)\b[^>]*>/gi, "$&\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&ldquo;|&rdquo;|&quot;/g, '"').replace(/&ndash;/g, "–")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l);
}
// fomccalendars.htm: "2026 FOMC Meetings", then a month ("September" or "April/May") and its
// days ("15-16*": the asterisk means projections). Same reader as the Inflation widget.
function parseFomc(lines) {
  const out = [];
  let year = null;
  const monthIdx = (n) => MONF.findIndex((x) => x.toLowerCase() === n.toLowerCase());
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const y = l.match(/^(\d{4}) FOMC Meetings/);
    if (y) { year = +y[1]; continue; }
    if (!year) continue;
    const mo = l.match(new RegExp(`^(${MONTHS_RE})(?:/(${MONTHS_RE}))?$`));
    if (!mo) continue;
    const nx = lines[i + 1] || "", d = nx.match(/^(\d{1,2})(?:-(\d{1,2}))?(\*)?/);
    if (!d) continue;
    const m1 = monthIdx(mo[1]), m2 = mo[2] ? monthIdx(mo[2]) : m1, d1 = +d[1], d2 = d[2] ? +d[2] : d1;
    if (/unscheduled|notation/i.test(nx)) { i++; continue; }
    out.push({ start: isoDay(new Date(Date.UTC(year, m1, d1))), end: isoDay(new Date(Date.UTC(year + (m2 < m1 ? 1 : 0), m2, d2))), sep: !!d[3] });
    i++;
  }
  return out;
}
async function getFomc() {
  const meetings = parseFomc(htmlLines(await getText([`${FED}/monetarypolicy/fomccalendars.htm`])));
  if (!meetings.length) throw new Error("couldn't read the FOMC calendar (federalreserve.gov changed its page?)");
  return { at: Date.now(), meetings: meetings.sort((a, b) => a.end.localeCompare(b.end)) };
}

// ---- fed funds futures (CBOT ZQ via Yahoo): the market's expected rate after each meeting
const ZQ_CODES = "FGHJKMNQUVXZ";
let ZQ_PX_AT = 0; // when Yahoo's newest futures price traded (ms)
function ymNext(ym) { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; }
function ymPrev(ym) { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; }
function ymDays(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(); }
function zqSymbol(ym) { return "ZQ" + ZQ_CODES[+ym.slice(5, 7) - 1] + ym.slice(2, 4) + ".CBT"; }
async function zqCloses(ym) {
  const sym = zqSymbol(ym);
  let last = null;
  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      const r = new Request(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=3mo&interval=1d`);
      r.headers = { "User-Agent": BROWSER_UA };
      r.timeoutInterval = 15;
      const txt = await r.loadString(), code = (r.response && r.response.statusCode) || 0;
      let j = null;
      try { j = JSON.parse(txt); } catch (e) { throw new Error(`HTTP ${code}`); }
      const res = j && j.chart && j.chart.result && j.chart.result[0];
      if (!res || !res.timestamp) throw new Error((j && j.chart && j.chart.error && j.chart.error.description) || `HTTP ${code}, no prices`);
      const off = (res.meta && res.meta.gmtoffset) || 0, cl = ((res.indicators || {}).quote || [{}])[0].close || [], by = {};
      res.timestamp.forEach((t, i) => { if (cl[i] != null && cl[i] > 80 && cl[i] < 101) by[new Date((t + off) * 1000).toISOString().slice(0, 10)] = +cl[i]; });
      const meta = res.meta || {};
      if (meta.regularMarketPrice > 80 && meta.regularMarketTime) { by[new Date((meta.regularMarketTime + off) * 1000).toISOString().slice(0, 10)] = +meta.regularMarketPrice; ZQ_PX_AT = Math.max(ZQ_PX_AT, meta.regularMarketTime * 1000); }
      if (!Object.keys(by).length) throw new Error("no prices");
      return by;
    } catch (e) { last = e; }
  }
  throw new Error(`${sym}: ${String((last && last.message) || last).slice(0, 60)}`);
}
// expected effective rate after each meeting, from one day's prices (FedWatch's method)
// all: every meeting, past ones too (a month that had a meeting isn't a clean read of the rate)
function zqPath(px, effr, meetings, today, all) {
  const implied = (ym) => (px[ym] != null ? 100 - px[ym] : null), mset = new Set((all || meetings).map((d) => d.slice(0, 7)));
  let start = null;
  const out = [];
  for (const d of meetings) {
    const ym = d.slice(0, 7), N = ymDays(ym), day = +d.slice(8, 10), nx = ymNext(ym), pv = ymPrev(ym);
    if (start == null) start = ym === today.slice(0, 7) || mset.has(pv) || implied(pv) == null ? effr : implied(pv);
    let end = null;
    if (!mset.has(nx) && implied(nx) != null) end = implied(nx);
    else if (implied(ym) != null && N > day) end = (implied(ym) - start * day / N) / ((N - day) / N);
    if (end == null) break;
    out.push({ date: d, effr: Math.round(end * 1000) / 1000 });
    start = end;
  }
  return out;
}
function onOrBefore(by, day) { let best = null; for (const k of Object.keys(by)) if (k <= day && (!best || k > best)) best = k; return best ? { day: best, v: by[best] } : null; }
function pairsBy(arr) { const by = {}; (arr || []).forEach((p) => { by[p[0]] = p[1]; }); return by; }
// the effective rate after the newest meeting that has happened: FRED's own number once a
// day after the meeting has posted; until then (FRED runs a day behind) solved from the
// futures contract for the meeting's month, the same way the path ahead is worked out
function zqPost(px, effrBy, meets, day) {
  const e = onOrBefore(effrBy, day);
  if (!e) return null;
  const lm = meets.filter((d) => d <= day).pop();
  if (!lm || e.day > lm) return { effr: e.v, meet: lm || null, solved: false };
  const implied = (ym) => (px[ym] != null ? 100 - px[ym] : null), mset = new Set(meets.map((d) => d.slice(0, 7)));
  const ym = lm.slice(0, 7), N = ymDays(ym), dd = +lm.slice(8, 10), nx = ymNext(ym);
  let post = null;
  if (N - dd < 8 && !mset.has(nx) && implied(nx) != null) post = implied(nx); // late in the month: the next month's contract is cleaner
  else if (implied(ym) != null && N > dd) post = (implied(ym) - e.v * dd / N) / ((N - dd) / N);
  else if (!mset.has(nx) && implied(nx) != null) post = implied(nx);
  return post == null ? { effr: e.v, meet: lm, solved: false } : { effr: Math.round(post * 1000) / 1000, meet: lm, solved: true };
}
async function getPath(ex) {
  const F = ex.fomc, ser = ex.ser || {};
  if (!F || !F.meetings || !F.meetings.length) throw new Error("needs the FOMC calendar first");
  const today = todayCT();
  const meets = F.meetings.map((m) => m.end).sort();
  const ahead = meets.filter((d) => d >= today).slice(0, PATH_MEETINGS);
  if (!ahead.length) throw new Error("no FOMC meetings ahead on the Fed's calendar");
  const effrBy = pairsBy(ser.effr), sofrBy = pairsBy(ser.on);
  if (!Object.keys(effrBy).length) throw new Error("needs the effective fed funds rate (EFFR) from FRED");
  // SOFR's gap to fed funds: the average over the last 20 days both posted
  const both = Object.keys(sofrBy).filter((d) => effrBy[d] != null).sort().slice(-SPREAD_DAYS);
  if (both.length < 5) throw new Error("not enough recent SOFR and EFFR days to set the gap");
  const spread = both.reduce((t, d) => t + sofrBy[d] - effrBy[d], 0) / both.length;
  const months = [];
  for (let ym = today.slice(0, 7), last = ymNext(ahead[ahead.length - 1].slice(0, 7)); ym <= last; ym = ymNext(ym)) months.push(ym);
  const closes = {}, missing = [];
  ZQ_PX_AT = 0;
  for (const ym of months) {
    try { closes[ym] = await zqCloses(ym); } catch (e) { missing.push(errText(e)); }
    await new Promise((r) => Timer.schedule(150, false, r));
  }
  if (!closes[today.slice(0, 7)] && !closes[ymNext(today.slice(0, 7))]) throw new Error(`Yahoo didn't give fed funds futures prices (${missing[0] || "no answer"})`);
  const asOf = (day) => {
    const px = {};
    let latest = null;
    Object.entries(closes).forEach(([ym, by]) => { const c = onOrBefore(by, day); if (c) { px[ym] = c.v; if (!latest || c.day > latest) latest = c.day; } });
    const P = latest ? zqPost(px, effrBy, meets, latest) : null;
    if (!latest || !P) return null;
    return { day: latest, P, m: zqPath(px, P.effr, meets.filter((d) => d > latest).slice(0, PATH_MEETINGS + 2), latest, meets) };
  };
  const now = asOf(today);
  if (!now || !now.m.length) throw new Error("couldn't work out the path from the futures prices");
  const wk = asOf(addDays(now.day, -7)), mo = asOf(addDays(now.day, -30));
  const at = (o, d) => { const x = o && o.m.find((y) => y.date === d); return x ? Math.round((x.effr + spread) * 1000) / 1000 : null; };
  return {
    at: Date.now(), day: now.day, pxAt: ZQ_PX_AT || null, spread: Math.round(spread * 1000) / 1000, spreadDays: both.length,
    wkDay: wk && wk.day, moDay: mo && mo.day, missing: missing.slice(0, 3),
    // the newest meeting that has happened, and the rate after it (the path steps up or down the next day)
    last: now.P.meet ? { date: now.P.meet, effr: now.P.effr, sofr: Math.round((now.P.effr + spread) * 1000) / 1000, solved: now.P.solved } : null,
    meetings: now.m.slice(0, PATH_MEETINGS).map((x) => ({ date: x.date, effr: x.effr, sofr: Math.round((x.effr + spread) * 1000) / 1000, wk: at(wk, x.date), mo: at(mo, x.date) })),
  };
}

// ---- FRED series for the range and repo-stress charts, and the Fed's dots
// IOER: what the Fed paid on excess reserves until July 28, 2021, when IORB replaced it
const EXTRA_SERIES = [["on", "SOFR"], ["p99", "SOFR99"], ["effr", "EFFR"], ["iorb", "IORB"], ["ioer", "IOER"], ["lo", "DFEDTARL"], ["up", "DFEDTARU"], ["rrp", "RRPONTSYD"], ["res", "WRESBAL"]];
async function fredPairs(id, start) {
  const j = await fredJSON(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${FRED_KEY}&file_type=json&observation_start=${start}`);
  if (!j || !j.observations) throw new Error(`FRED: ${(j && j.error_message) || "no data"} for ${id}`);
  return j.observations.filter((o) => o.value !== ".").map((o) => [o.date, +o.value]);
}
// the median dot for each year, as each projection round had it (ALFRED vintages)
async function getDots() {
  const j = await fredJSON(`https://api.stlouisfed.org/fred/series/observations?series_id=FEDTARMD&api_key=${FRED_KEY}&file_type=json&realtime_start=2023-01-01&realtime_end=9999-12-31`);
  if (!j || !j.observations) throw new Error(`FRED: ${(j && j.error_message) || "no data"} for FEDTARMD`);
  const obs = j.observations.filter((o) => o.value !== ".");
  const rounds = [...new Set(obs.map((o) => o.realtime_start))].sort();
  const out = rounds.map((r) => {
    const vals = {};
    obs.forEach((o) => { if (o.realtime_start <= r && (o.realtime_end >= r)) vals[o.date.slice(0, 4)] = +o.value; });
    return { asOf: r, vals };
  }).filter((x) => Object.keys(x.vals).length);
  if (!out.length) throw new Error("no projection rounds for FEDTARMD");
  return out.slice(-5);
}
async function refreshExtras(force) {
  const ex = extraRead(), start = HISTORY_START;
  ex.ser = ex.ser || {}; ex.serErr = {};
  for (const [k, id] of EXTRA_SERIES) {
    try { ex.ser[k] = await fredPairs(id, FED_LONG.has(k) ? FED_HISTORY_START : start); } catch (e) { ex.serErr[k] = `${id}: ${errText(e)}`; }
  }
  ex.serAt = Date.now();
  try { ex.dots = await getDots(); ex.dotsErr = null; } catch (e) { ex.dotsErr = errText(e); }
  if (force || !ex.fomc || Date.now() - ex.fomc.at > FOMC_EVERY_D * 864e5) {
    try { ex.fomc = await getFomc(); ex.fomcErr = null; } catch (e) { ex.fomcErr = errText(e); }
  }
  if (force || !ex.path || ex.pathErr || Date.now() - ex.path.at > PATH_EVERY_H * 3600e3) {
    ex.pathTried = Date.now();
    try { ex.path = await getPath(ex); ex.pathErr = null; } catch (e) { ex.pathErr = errText(e); }
  }
  extraWrite(ex);
  return ex;
}
function extraPayload(ex) {
  if (!ex || !ex.ser) return null;
  const today = todayCT();
  return {
    ser: ex.ser, serErr: ex.serErr || {}, dots: ex.dots || null, dotsErr: ex.dotsErr || null,
    meetings: ((ex.fomc && ex.fomc.meetings) || []), fomcErr: ex.fomcErr || null,
    path: ex.path && ex.path.meetings && ex.path.meetings.some((m) => m.date >= today) ? ex.path : null, pathErr: ex.pathErr || null, today,
  };
}
// The sparkline's part ahead: the expected 30-day average over the next 30 days (as far ahead
// as the history goes back), drawn dotted in the line's own color, from the futures path saved
// the last time the full view was open -- the same arithmetic as the full view. Too old: none.
function facePath(hist) {
  const ex = extraRead(), p = ex.path, on = ex.ser && ex.ser.on;
  if (!p || !p.meetings || !on || !on.length || !hist.length || Date.now() - p.at > 3 * 864e5) return null;
  const last = hist[hist.length - 1], tOf = (d) => Date.parse(d + "T12:00:00Z"), DAY = 864e5, lastT = tOf(last.date);
  // as far ahead as the history goes back (30 days): any Fed meeting in that stretch moves it
  const endT = lastT + FACE_AHEAD_DAYS * DAY, endD = new Date(endT).toISOString().slice(0, 10);
  let meets = p.meetings.filter((m) => m.date >= last.date && m.date < endD);
  // the newest meeting that has happened, if the data hasn't caught up with it yet
  const lm = p.last && p.last.date ? p.last : null;
  if (lm && lm.date >= last.date) meets = [lm].concat(meets);
  const by = {};
  on.forEach((q) => { by[q[0]] = q[1]; });
  const keys = Object.keys(by).sort().filter((d) => d <= last.date);
  if (!keys.length) return null;
  const aft = lm && lm.date < last.date ? keys.filter((d) => d > lm.date) : [];
  const recent = (aft.length ? aft : keys).slice(-5), cur = recent.reduce((t, d) => t + by[d], 0) / recent.length;
  const actual = (t) => { const d = new Date(t).toISOString().slice(0, 10); for (let k = keys.length - 1; k >= 0; k--) if (keys[k] <= d) return by[keys[k]]; return cur; };
  const rateOn = (t) => { if (t <= lastT) return actual(t); let r = cur; meets.forEach((m) => { if (t > tOf(m.date)) r = m.sofr; }); return r; };
  const avgAt = (t) => { let sum = 0; for (let k = 0; k < 30; k++) sum += rateOn(t - k * DAY); return sum / 30; };
  const off = last.v - avgAt(lastT), out = [];
  for (let t = lastT + DAY; t <= endT; t += DAY) out.push({ t, v: avgAt(t) + off });
  return { t0: lastT, t1: endT, pts: out };
}

// ---------- Release schedule (shown at the top of the full screen) ----------
const SCHED_FILE = "release-calendar-v1.json";
function schedFile() { const fm = FileManager.local(); return fm.joinPath(fm.documentsDirectory(), SCHED_FILE); }
function schedRead() { try { const fm = FileManager.local(), p = schedFile(); if (fm.fileExists(p)) return JSON.parse(fm.readString(p)); } catch (e) {} return {}; }
function schedWrite(o) { try { FileManager.local().writeString(schedFile(), JSON.stringify(o)); } catch (e) {} }
const schedIso = (d) => d.toISOString().slice(0, 10);
async function schedFredDates(seriesId, apiKey) {
  const all = schedRead(), kept = all[seriesId], today = schedIso(new Date());
  if (kept && kept.checked && (Date.now() - new Date(kept.checked).getTime()) / 864e5 < 3 && (kept.dates || []).some((d) => d >= today)) return kept.dates;
  try {
    const base = "https://api.stlouisfed.org/fred";
    const rel = await fredJSON(`${base}/series/release?series_id=${seriesId}&api_key=${apiKey}&file_type=json`);
    const id = rel && rel.releases && rel.releases[0] && rel.releases[0].id;
    if (!id) throw new Error("no release");
    const r = await fredJSON(`${base}/release/dates?release_id=${id}&api_key=${apiKey}&file_type=json&include_release_dates_with_no_data=true&sort_order=desc&limit=60`);
    const dates = ((r && r.release_dates) || []).map((x) => x.date).sort();
    all[seriesId] = { dates, checked: new Date().toISOString() };
    schedWrite(all);
    return dates;
  } catch (e) { return (kept && kept.dates) || []; }
}
function schedNy(date, hh, mm) {
  const [y, mo, d] = date.split("-").map(Number), want = Date.UTC(y, mo - 1, d, hh, mm);
  let t = want + 5 * 3600 * 1000;
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  for (let i = 0; i < 2; i++) { const p = {}; fmt.formatToParts(new Date(t)).forEach((x) => (p[x.type] = x.value)); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute); }
  return new Date(t);
}
// FRED loads next year's release dates late (in December it can have none yet). Until
// it does, guess the next date from the release's own rhythm: weekly or faster, the
// usual gap; monthly or slower, the release's usual weekday in the same week of the
// month as a year earlier (the 2nd Friday of January, say). Dates are "YYYY-MM-DD".
function schedGuess(dates, today) {
  const past = (dates || []).filter((d) => d <= today);
  if (past.length < 4) return null;
  const ms = (d) => Date.parse(d + "T12:00:00Z"), iso = (t) => new Date(t).toISOString().slice(0, 10), last = past[past.length - 1];
  const gaps = [];
  for (let i = Math.max(1, past.length - 8); i < past.length; i++) gaps.push(Math.round((ms(past[i]) - ms(past[i - 1])) / 864e5));
  gaps.sort((a, b) => a - b);
  const gap = gaps[Math.floor(gaps.length / 2)];
  if (gap <= 10) {
    let t = ms(last) + gap * 864e5;
    while (t <= ms(today)) t += gap * 864e5;
    while (new Date(t).getUTCDay() === 0 || new Date(t).getUTCDay() === 6) t += 864e5;
    return iso(t);
  }
  const cnt = [0, 0, 0, 0, 0, 0, 0];
  past.slice(-12).forEach((d) => cnt[new Date(ms(d)).getUTCDay()]++);
  const wd = cnt.indexOf(Math.max.apply(null, cnt));
  const mi = +last.slice(0, 4) * 12 + (+last.slice(5, 7) - 1) + Math.max(1, Math.round(gap / 30.4)), y = Math.floor(mi / 12), m0 = mi % 12;
  const ago = past.filter((d) => +d.slice(0, 4) === y - 1 && +d.slice(5, 7) === m0 + 1).pop();
  const n = Math.ceil((ago ? +ago.slice(8, 10) : +last.slice(8, 10)) / 7);
  const d = new Date(Date.UTC(y, m0, 1));
  while (d.getUTCDay() !== wd) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7 * (n - 1));
  if (d.getUTCMonth() !== m0) d.setUTCDate(d.getUTCDate() - 7);
  return iso(d.getTime());
}
async function schedFredRow(r, apiKey) {
  const dates = await schedFredDates(r.series, apiKey), now = Date.now();
  let next = null;
  for (const d of dates) { const t = schedNy(d, r.at[0], r.at[1]); if (t.getTime() > now) { next = t; break; } }
  if (!next) {
    // no future date on FRED's calendar yet: an estimate, shown as "about"
    const g = schedGuess(dates, schedIso(new Date()));
    if (g) { const t = schedNy(g, r.at[0], r.at[1]).toISOString(); return { name: r.name, last: r.last || "", next: t, to: t, approx: true, every: r.every || "", series: r.series }; }
  }
  return { name: r.name, last: r.last || "", next: next ? next.toISOString() : null, approx: false, every: r.every || "", series: r.series };
}
function schedEst(name, last, win, every, chk) {
  const w = Array.isArray(win) ? win : [win, win], iso2 = (d) => (d ? (typeof d === "string" ? d + "T17:00:00Z" : d.toISOString()) : null);
  return { name, last: last || "", next: iso2(w[0]), to: iso2(w[1]), approx: true, every: every || "", checked: (chk && chk.checked) || null, err: (chk && chk.err) || null, cadence: (chk && chk.cadence) || "" };
}
const SCHED_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const schedDateName = (d) => (d ? SCHED_MON[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10) : "");
// a row that missed its time: shown late in orange, with when it was due and why
function schedLate(name, last, dueIso, every, why, checked, page) {
  return { name, last: last || "", next: dueIso, to: dueIso, approx: true, every: every || "", err: why || null, checked: checked || null, cadence: "", page: page || undefined };
}
async function sofrSchedule(data, ex) {
  const lastOf = (arr) => (arr && arr.length ? arr[arr.length - 1][0] : "");
  const now = new Date(), rows = [];
  const lastD = data.pts.length ? data.pts[data.pts.length - 1].date : "";
  // the 30-day average: FRED has it about 7:02 am Central each business day
  if (postIsLate(data, now, ...POST.clock) || data.stale) {
    const due = centralTime(centralParts(now).ymd, ...POST.clock);
    rows.push(schedLate("30-day average SOFR", schedDateName(lastD), (due < now ? due : new Date(now.getTime() - 60e3)).toISOString(), "FRED, business days ~7:02a CT",
      data.stale ? "FRED didn't answer on the last try; showing the saved copy" : "FRED hasn't posted today's value yet", new Date().toISOString(), "https://fred.stlouisfed.org/series/SOFR30DAYAVG"));
  } else {
    const t = nextWeekdayAt(now, POST.clock);
    rows.push({ name: "30-day average SOFR", last: schedDateName(lastD), next: t ? t.toISOString() : null, approx: false, every: "FRED, business days ~7:02a CT", page: "https://fred.stlouisfed.org/series/SOFR30DAYAVG" });
  }
  const ser = (ex && ex.ser) || {}, err = (ex && ex.serErr) || {};
  const fredRow = async (name, series, key, at, every) => {
    const r = await schedFredRow({ name, series, at, every, last: schedDateName(lastOf(ser[key])) }, FRED_KEY);
    if (err[key]) { r.approx = true; r.err = err[key]; r.to = r.next = new Date(Date.now() - 864e5).toISOString(); r.checked = new Date(ex.serAt || Date.now()).toISOString(); }
    return r;
  };
  try { rows.push(await fredRow("Overnight SOFR & 99th percentile", "SOFR", "on", [8, 0], "NY Fed, business days")); } catch (e) {}
  try { rows.push(await fredRow("Reverse repo (ON RRP)", "RRPONTSYD", "rrp", [13, 15], "NY Fed, business days")); } catch (e) {}
  try { rows.push(await fredRow("Bank reserves (H.4.1)", "WRESBAL", "res", [16, 30], "weekly, Thursday")); } catch (e) {}
  const today = todayCT(), meets = (ex && ex.fomc && ex.fomc.meetings) || [];
  const nextM = meets.find((m) => m.end >= today), nextSep = meets.find((m) => m.end >= today && (m.sep || ["03", "06", "09", "12"].includes(m.end.slice(5, 7))));
  const up = lastOf(ser.up), lo = ser.lo && ser.lo.length ? ser.lo[ser.lo.length - 1][1] : null, upV = ser.up && ser.up.length ? ser.up[ser.up.length - 1][1] : null;
  if (nextM) rows.push({ name: "Fed target range & IORB", last: lo != null ? `${lo.toFixed(2)}–${upV.toFixed(2)}%` : schedDateName(up), next: schedNy(nextM.end, 14, 0).toISOString(), approx: false, every: "at each FOMC meeting, 2p ET", page: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" });
  if (nextSep) {
    const d = ex.dots && ex.dots.length ? ex.dots[ex.dots.length - 1].asOf : "";
    const r = schedEst("Fed's median dot (SEP)", d ? "round of " + schedDateName(d) : "", [nextSep.end, addDays(nextSep.end, 1)], "quarterly, with the projections", { err: ex.dotsErr, checked: ex.serAt ? new Date(ex.serAt).toISOString() : null });
    r.page = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm";
    rows.push(r);
  }
  if (ex && ex.pathErr) {
    rows.push(schedLate("Fed funds futures (CBOT, via Yahoo)", ex.path ? "priced " + schedDateName(ex.path.day) : "", new Date((ex.pathTried || Date.now()) - 864e5).toISOString(), "trading days, re-read every 2 hours", ex.pathErr, ex.pathTried ? new Date(ex.pathTried).toISOString() : null, "https://finance.yahoo.com/quote/ZQ%3DF/"));
  } else if (ex && ex.path) {
    rows.push({ name: "Fed funds futures (CBOT, via Yahoo)", last: "priced " + schedDateName(ex.path.day), next: new Date(ex.path.at + PATH_EVERY_H * 3600e3).toISOString(), approx: false, every: "trading days, re-read every 2 hours", page: "https://finance.yahoo.com/quote/ZQ%3DF/" });
  }
  if (ex && ex.fomcErr) rows.push(schedLate("FOMC calendar", "", new Date(Date.now() - 864e5).toISOString(), "federalreserve.gov, weekly", ex.fomcErr, null, "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"));
  return rows;
}

// ---------- Run ----------
// On the home screen: draw the widget. Tapped or run in the app: show the detail view.
if (config.runsInWidget || PREVIEW_WIDGET_IN_APP) {
  let widget;
  try {
    const data = await getData();
    widget = renderWidget(widgetSpec(data));
    // A script can time its own redraws to its data's posting schedule
    if (typeof nextRefresh === "function") {
      const t = nextRefresh(data);
      if (t) widget.refreshAfterDate = t;
    }
  } catch (e) {
    widget = errorWidget(e.message || e);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentSmall();
} else {
  try {
    const data = await getData();
    const payload = detailPayload(data);
    if (data.stale) payload.staleNote = "FRED unreachable · showing data through " + throughLabel(data);
    const ex = extraRead();
    payload.x = extraPayload(ex);
    try { payload.sched = fixPages(await sofrSchedule(data, ex)); } catch (e) { payload.sched = []; }
    await presentDetail(payload, data);
  } catch (e) {
    await errorWidget(e.message || e).presentSmall();
  }
}
Script.complete();
// Update test, Nov 17, 2026 (no change in behavior)
