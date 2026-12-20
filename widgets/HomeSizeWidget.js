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
// How big new single-family homes are, over time, from the U.S. Census Bureau:
// - the median size of homes started (since 1999) and completed (since 1987), quarterly,
//   seasonally adjusted (Quarterly Starts and Completions by Purpose and Design, via FRED);
// - homes sold each year by size: since 1999 in Census's six size groups (under 1,400 up to
//   4,000+), from Characteristics of New Housing, one small Excel file a year (June or July)
//   the phone reads itself; 1973-2007 in Census's older groups, typed in from its annual
//   reports; and Census's median and average since 1973.
// Needs your FRED key (Setup) for the quarterly line; without it, the built-in copy shows.
// Small widget: the quarterly median, started vs completed, since 1987.
// Tap for the full screen (release schedule, every chart, hold to read a date).
// Share as PDF: three 16:9 slides.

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
// One source: the U.S. Census Bureau's "Characteristics of New Housing" table of new
// single-family homes SOLD by square feet (one small Excel file). Census posts each year's
// numbers once a year, in June or July. The phone looks at the file monthly, weekly from mid-June
// until the new year's numbers are in (and reads it only when Census changed it), in a hidden web page with SheetJS. A copy of the numbers is
// built into this script, so it works offline.
const CHARS_URLS = {
  sold: "https://www.census.gov/construction/chars/xls/soldsquarefeet_cust.xls",
};
const CHARS_PAGE = "https://www.census.gov/construction/chars/current.html";
// The quarterly line: Census's median square feet of new single-family homes started and
// completed (Quarterly Starts and Completions by Purpose and Design), seasonally adjusted,
// through FRED with your own key (saved by Setup).
const FRED_KEY = setting("fred_api_key", "");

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

const FRED_SERIES = { starts: "HOUSTSFLAM1FQ", comps: "COMPSFLAM1FQ" };
const SHEETJS = ["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
                 "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"];
const STORE_FILE = "new-home-size-v2.json";
// Census posts once a year (June or July): look monthly, and weekly from mid-June until the
// new year's numbers are in (or a late year's numbers finally show up)
const CHECK_DAYS = 30, WINDOW_CHECK_DAYS = 7;
const WIDGET_CHECK_DAYS = 60;   // the home-screen widget looks itself only if the app hasn't in this long
function checkEvery(s) {
  const now = new Date(), have = lastYear(s.data.sold), want = now.getUTCFullYear() - 1;
  const inWindow = now.getUTCMonth() > 5 || (now.getUTCMonth() === 5 && now.getUTCDate() >= 15);
  return inWindow && have < want ? WINDOW_CHECK_DAYS : CHECK_DAYS;
}
const PREVIEW_WIDGET_IN_APP = false;
const TZ = "America/Chicago";   // times are shown in Central time

const GRAY = "#98989F";
const AMBER = "#FF9F0A";
const MEDC = "#FFD60A";    // the median
const COMPLC = "#8E8E93";  // homes completed (quarterly)
const AVGC = "#64A8FF";    // the average
// Census's size buckets, smallest first (same colors everywhere)
const LABELS = ["Under 1,400", "1,400–1,799", "1,800–2,399", "2,400–2,999", "3,000–3,999", "4,000+"];
const BUCKET_HEX = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#D2554F", "#B456C6"];

// __BUILTIN__ is replaced with Census's numbers when the script is shipped
const BUILTIN = {"sold":{"rows":[[1999,880,119,203,269,146,106,37],[2000,877,113,196,260,152,117,40],[2001,908,103,203,271,170,122,40],[2002,973,110,214,286,180,138,45],[2003,1086,118,235,323,203,153,53],[2004,1203,121,249,352,232,179,70],[2005,1283,116,260,365,255,201,85],[2006,1051,88,205,306,204,169,78],[2007,776,63,156,222,146,125,63],[2008,485,38,97,147,90,76,38],[2009,375,30,80,109,73,56,27],[2010,323,23,63,99,65,51,23],[2011,306,21,58,89,61,55,23],[2012,368,17,62,107,79,74,30],[2013,429,17,58,126,96,93,40],[2014,437,17,59,121,98,99,43],[2015,501,16,64,142,119,108,53],[2016,561,17,79,168,129,118,50],[2017,613,21,90,180,141,127,55],[2018,617,21,94,184,152,121,46],[2019,683,24,117,226,151,120,45],[2020,822,30,135,280,188,137,51],[2021,771,30,130,262,174,129,46],[2022,641,19,109,219,150,104,39],[2023,666,23,115,230,155,108,35],[2024,686,29,144,238,144,95,36],[2025,678,29,144,236,134,93,41]],"med":[[1978,1650,1750],[1979,1650,1760],[1980,1570,1700],[1981,1560,1710],[1982,1530,1690],[1983,1580,1740],[1984,1610,1790],[1985,1590,1760],[1986,1650,1810],[1987,1760,1900],[1988,1800,1960],[1989,1860,2000],[1990,1890,2050],[1991,1900,2050],[1992,1900,2060],[1993,1900,2060],[1994,1900,2050],[1995,1880,2050],[1996,1940,2090],[1997,1960,2140],[1998,2000,2170],[1999,2033,2221],[2000,2077,2265],[2001,2099,2282],[2002,2134,2301],[2003,2125,2315],[2004,2169,2366],[2005,2235,2414],[2006,2237,2456],[2007,2235,2479],[2008,2234,2473],[2009,2202,2422],[2010,2255,2457],[2011,2295,2494],[2012,2390,2585],[2013,2478,2662],[2014,2526,2707],[2015,2524,2724],[2016,2466,2650],[2017,2457,2645],[2018,2435,2602],[2019,2322,2518],[2020,2318,2502],[2021,2315,2492],[2022,2328,2503],[2023,2286,2470],[2024,2210,2404],[2025,2194,2409]]},"fred":{"starts":[["1999-01",2019],["1999-04",2028],["1999-07",2017],["1999-10",2035],["2000-01",2109],["2000-04",2039],["2000-07",2072],["2000-10",2087],["2001-01",2119],["2001-04",2124],["2001-07",2051],["2001-10",2087],["2002-01",2107],["2002-04",2083],["2002-07",2103],["2002-10",2153],["2003-01",2134],["2003-04",2126],["2003-07",2143],["2003-10",2117],["2004-01",2175],["2004-04",2138],["2004-07",2124],["2004-10",2193],["2005-01",2263],["2005-04",2250],["2005-07",2242],["2005-10",2238],["2006-01",2272],["2006-04",2292],["2006-07",2230],["2006-10",2256],["2007-01",2309],["2007-04",2230],["2007-07",2209],["2007-10",2201],["2008-01",2206],["2008-04",2216],["2008-07",2082],["2008-10",2131],["2009-01",2106],["2009-04",2087],["2009-07",2091],["2009-10",2145],["2010-01",2151],["2010-04",2174],["2010-07",2159],["2010-10",2181],["2011-01",2336],["2011-04",2279],["2011-07",2236],["2011-10",2306],["2012-01",2320],["2012-04",2312],["2012-07",2295],["2012-10",2321],["2013-01",2472],["2013-04",2446],["2013-07",2491],["2013-10",2465],["2014-01",2478],["2014-04",2472],["2014-07",2469],["2014-10",2445],["2015-01",2519],["2015-04",2478],["2015-07",2440],["2015-10",2442],["2016-01",2465],["2016-04",2386],["2016-07",2391],["2016-10",2440],["2017-01",2392],["2017-04",2385],["2017-07",2373],["2017-10",2374],["2018-01",2435],["2018-04",2346],["2018-07",2324],["2018-10",2316],["2019-01",2347],["2019-04",2257],["2019-07",2262],["2019-10",2252],["2020-01",2280],["2020-04",2263],["2020-07",2273],["2020-10",2265],["2021-01",2284],["2021-04",2299],["2021-07",2326],["2021-10",2335],["2022-01",2310],["2022-04",2298],["2022-07",2283],["2022-10",2207],["2023-01",2256],["2023-04",2180],["2023-07",2214],["2023-10",2145],["2024-01",2139],["2024-04",2161],["2024-07",2142],["2024-10",2194],["2025-01",2187],["2025-04",2119],["2025-07",2166],["2025-10",2179],["2026-01",2205],["2026-04",2178],["2026-07",2164]],"comps":[["1987-01",1725],["1987-04",1730],["1987-07",1755],["1987-10",1800],["1988-01",1825],["1988-04",1825],["1988-07",1800],["1988-10",1810],["1989-01",1805],["1989-04",1835],["1989-07",1880],["1989-10",1850],["1990-01",1935],["1990-04",1890],["1990-07",1890],["1990-10",1940],["1991-01",1920],["1991-04",1870],["1991-07",1850],["1991-10",1920],["1992-01",1925],["1992-04",1900],["1992-07",1895],["1992-10",1945],["1993-01",1945],["1993-04",1945],["1993-07",1945],["1993-10",1945],["1994-01",1910],["1994-04",1945],["1994-07",1930],["1994-10",1945],["1995-01",1945],["1995-04",1930],["1995-07",1870],["1995-10",1915],["1996-01",1935],["1996-04",1945],["1996-07",1975],["1996-10",1965],["1997-01",1985],["1997-04",1965],["1997-07",1945],["1997-10",2000],["1998-01",2000],["1998-04",1985],["1998-07",2000],["1998-10",2015],["1999-01",2032],["1999-04",2046],["1999-07",1998],["1999-10",2026],["2000-01",2071],["2000-04",2043],["2000-07",2048],["2000-10",2067],["2001-01",2109],["2001-04",2111],["2001-07",2098],["2001-10",2094],["2002-01",2140],["2002-04",2088],["2002-07",2085],["2002-10",2139],["2003-01",2121],["2003-04",2154],["2003-07",2106],["2003-10",2144],["2004-01",2139],["2004-04",2142],["2004-07",2132],["2004-10",2145],["2005-01",2187],["2005-04",2191],["2005-07",2231],["2005-10",2272],["2006-01",2195],["2006-04",2251],["2006-07",2308],["2006-10",2249],["2007-01",2302],["2007-04",2245],["2007-07",2258],["2007-10",2272],["2008-01",2242],["2008-04",2153],["2008-07",2231],["2008-10",2211],["2009-01",2248],["2009-04",2159],["2009-07",2140],["2009-10",2053],["2010-01",2139],["2010-04",2098],["2010-07",2207],["2010-10",2180],["2011-01",2249],["2011-04",2208],["2011-07",2242],["2011-10",2220],["2012-01",2301],["2012-04",2256],["2012-07",2337],["2012-10",2308],["2013-01",2311],["2013-04",2394],["2013-07",2404],["2013-10",2416],["2014-01",2479],["2014-04",2443],["2014-07",2462],["2014-10",2465],["2015-01",2462],["2015-04",2460],["2015-07",2488],["2015-10",2482],["2016-01",2448],["2016-04",2443],["2016-07",2413],["2016-10",2401],["2017-01",2444],["2017-04",2451],["2017-07",2377],["2017-10",2414],["2018-01",2410],["2018-04",2419],["2018-07",2335],["2018-10",2399],["2019-01",2318],["2019-04",2351],["2019-07",2276],["2019-10",2275],["2020-01",2245],["2020-04",2246],["2020-07",2258],["2020-10",2281],["2021-01",2217],["2021-04",2283],["2021-07",2281],["2021-10",2293],["2022-01",2265],["2022-04",2325],["2022-07",2309],["2022-10",2314],["2023-01",2287],["2023-04",2244],["2023-07",2221],["2023-10",2199],["2024-01",2175],["2024-04",2101],["2024-07",2169],["2024-10",2155],["2025-01",2168],["2025-04",2147],["2025-07",2167],["2025-10",2097],["2026-01",2187],["2026-04",2102],["2026-07",2150]],"asOf":"2026-11-18"}};
// New homes sold by size, 1973-2007, in Census's older size groups (Census changed the groups
// with the 2008 data). Typed in once from Census's annual Characteristics of New Housing
// reports (the 1977, 1980, 1985, 1990, 1995, 1999 and 2007 editions): [year, total, under
// 1,200, 1,200-1,599, 1,600-1,999, 2,000-2,399, 2,400 or more], thousands of homes. Each
// year's groups add up to its total, and 1999-2007 match today's table. These years never
// change. Plus the medians and averages for 1973-1977, which today's table doesn't have.
const HISTORY = {"rows":[[1973,634,143,205,138,84,65],[1974,519,117,153,115,79,55],[1975,549,125,167,125,76,57],[1976,646,119,195,159,101,72],[1977,819,143,249,205,125,97],[1978,817,141,235,205,125,111],[1979,709,122,204,177,107,99],[1980,530,113,165,119,67,67],[1981,436,99,130,87,58,62],[1982,412,93,133,84,47,54],[1983,623,119,201,137,74,92],[1984,639,111,205,141,77,105],[1985,688,115,231,149,88,103],[1986,750,110,241,164,109,126],[1987,671,74,195,157,114,131],[1988,676,63,186,162,114,151],[1989,650,67,159,149,117,158],[1990,534,52,125,121,90,146],[1991,509,48,116,115,92,138],[1992,610,52,142,141,110,166],[1993,666,50,151,162,121,183],[1994,670,52,154,166,122,175],[1995,667,50,156,163,121,177],[1996,757,51,174,179,140,212],[1997,804,50,175,190,150,239],[1998,886,46,182,212,170,275],[1999,880,42,177,204,167,289],[2000,877,39,164,202,163,308],[2001,908,34,171,202,170,331],[2002,973,32,185,211,183,363],[2003,1086,37,194,243,203,410],[2004,1203,36,203,261,223,480],[2005,1283,32,204,272,234,541],[2006,1051,28,158,220,193,451],[2007,776,20,119,163,140,334]],"med":[[1973,1540,1660],[1974,1565,1670],[1975,1560,1660],[1976,1620,1710],[1977,1630,1720]]};
const OLD_LABELS = ["Under 1,200", "1,200–1,599", "1,600–1,999", "2,000–2,399", "2,400+"];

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
      if (s && s.data && s.data.sold && s.data.sold.rows) return s;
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
  if (s && lastYear(s.data.sold) >= lastYear(BUILTIN.sold)) return s;
  return { data: BUILTIN, lastModified: (s && s.lastModified) || {}, checked: s ? s.checked : 0, errors: s ? s.errors : null, builtIn: true,
    fred: s ? s.fred : null, fredError: s ? s.fredError : null };
}
// the quarterly medians: what FRED last gave, or the built-in copy when it's newer
const lastQ = (f) => (f && f.starts && f.starts.length ? f.starts[f.starts.length - 1][0] : "");
function fredOf(s) { return s.fred && lastQ(s.fred) >= lastQ(BUILTIN.fred) ? s.fred : BUILTIN.fred; }
async function fetchFred() {
  if (!FRED_KEY) throw new Error("no FRED key on this phone: run the Setup script once to add it");
  const out = {};
  for (const [k, id] of Object.entries(FRED_SERIES)) {
    const j = await fredJSON(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${FRED_KEY}&file_type=json&observation_start=1987-01-01`);
    if (j.error_message) throw new Error("FRED: " + j.error_message);
    const obs = (j.observations || []).filter((o) => o.value !== "." && isFinite(parseFloat(o.value))).map((o) => [o.date.slice(0, 7), Math.round(parseFloat(o.value))]);
    if (obs.length < 20) throw new Error(`FRED returned only ${obs.length} quarters of ${id}`);
    out[k] = obs;
  }
  return out;
}
// FRED's own cache decides when to ask again (after each scheduled release), so this is cheap
async function refreshFred(s) {
  try {
    const f = await fetchFred();
    s = { ...s, fred: { ...f, at: Date.now() } };
    delete s.fredError;
  } catch (e) {
    s = { ...s, fredError: String(e.message || e) };
  }
  writeStore(s);
  return s;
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
  if (!force && ageDays < checkEvery(s)) return s;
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
  s = { data, lastModified, checked: Date.now(), errors: Object.keys(errors).length ? errors : null, fred: s.fred, fredError: s.fredError };
  writeStore(s);
  return s;
}
async function refreshWithin(seconds, force) {
  let timer;
  const deadline = new Promise((res) => { timer = Timer.schedule(seconds * 1000, false, () => res(null)); });
  const r = await Promise.race([refresh(force).then(refreshFred), deadline]);
  try { timer.invalidate(); } catch (e) {}
  return r || { ...current(), errors: { census: "census.gov took too long" } };
}

// ---------- Shaping the numbers for the charts ----------
// per set of size groups: years, the shares (%), the share under 1,800 and at 3,000+ (today's
// groups only), the share at 2,400+ (the one edge both sets of groups have), the medians
function shapeKind(d, name, labels, bigFrom) {
  const out = { name, labels, years: [], b: [], small: [], large: [], big: [], total: [], medYears: [], med: [], avg: [] };
  const pc = (v, tot) => Math.round((1000 * v) / tot) / 10;
  (d.rows || []).forEach((r) => {
    const parts = r.slice(2, 2 + labels.length), tot = parts.reduce((a, v) => a + v, 0);
    if (!(tot > 0)) return;
    out.years.push(r[0]); out.b.push(parts.map((v) => pc(v, tot))); out.total.push(r[1]);
    out.small.push(pc(parts[0] + parts[1], tot));
    out.large.push(labels.length === 6 ? pc(parts[4] + parts[5], tot) : null);
    out.big.push(pc(parts.slice(bigFrom).reduce((a, v) => a + v, 0), tot));
  });
  (d.med || []).forEach((m) => { out.medYears.push(m[0]); out.med.push(m[1]); out.avg.push(m[2]); });
  return out;
}
// a quarter as a point on a year axis ("2026-07" is Q3 2026, drawn mid-quarter)
const qT = (d) => +d.slice(0, 4) + (+d.slice(5, 7) - 1) / 12 + 0.125;
const qL = (d) => "Q" + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1) + " " + d.slice(0, 4);
function shapeQ(f) {
  const one = (a) => ({ d: (a || []).map((x) => x[0]), t: (a || []).map((x) => qT(x[0])), v: (a || []).map((x) => x[1]) });
  return { starts: one(f.starts), comps: one(f.comps) };
}
function shape(s) {
  const cur = shapeKind(s.data.sold, "Sold", LABELS, 3);
  const old = shapeKind(HISTORY, "Sold", OLD_LABELS, 4);
  // the medians: today's table starts in 1978; the older reports add 1973-1977
  if (cur.medYears.length && cur.medYears[0] > HISTORY.med[HISTORY.med.length - 1][0]) {
    cur.medYears = HISTORY.med.map((m) => m[0]).concat(cur.medYears);
    cur.med = HISTORY.med.map((m) => m[1]).concat(cur.med);
    cur.avg = HISTORY.med.map((m) => m[2]).concat(cur.avg);
  }
  const kinds = [cur].filter((k) => k.years.length);
  // one line through every year: the share at 2,400 sq ft or more, older groups until 1998
  const long = { years: [], v: [] };
  old.years.forEach((y, i) => { if (!cur.years.length || y < cur.years[0]) { long.years.push(y); long.v.push(old.big[i]); } });
  cur.years.forEach((y, i) => { long.years.push(y); long.v.push(cur.big[i]); });
  cur.label = cur.years.length ? cur.years[0] + "–" + cur.years[cur.years.length - 1] : "";
  old.label = old.years[0] + "–" + old.years[old.years.length - 1];
  const q = shapeQ(fredOf(s));
  return { kinds, sizeSets: [cur, old].filter((k) => k.years.length), long, q, sched: schedule(s, kinds, q), errors: s.errors || null, checked: s.checked || 0, fredError: s.fredError || (!FRED_KEY ? "no FRED key on this phone: run the Setup script once to add it" : null) };
}

// ---------- Release schedule ----------
const DAY = 864e5;
function ct(ms, withTime) {
  const o = { timeZone: TZ, month: "short", day: "numeric", year: "numeric" };
  if (withTime) { o.hour = "numeric"; o.minute = "2-digit"; }
  return new Date(ms).toLocaleString("en-US", o);
}
function schedule(s, kinds, q) {
  const rows = [];
  // the quarterly medians: Census posts a quarter about 7 weeks after it ends
  if (q && q.starts.d.length) {
    const last = q.starts.d[q.starts.d.length - 1], y = +last.slice(0, 4), m = +last.slice(5, 7);
    const due = Date.UTC(y, m - 1 + 6, 1, 17) + 49 * DAY; // the next quarter's end, plus 7 weeks
    const late = Date.now() > due + 21 * DAY;
    const ferr = s.fredError || (!FRED_KEY ? "no FRED key on this phone: run the Setup script once to add it" : null);
    rows.push({
      name: "Census quarterly starts and completions (via FRED)", latest: qL(last), next: ct(due), every: "quarterly, about 7 weeks after the quarter",
      late, lateBy: late ? Math.round((Date.now() - due) / DAY) : 0, due: ct(due),
      why: ferr ? ferr : "Census hasn't posted the next quarter of its Quarterly Starts and Completions by Purpose and Design yet",
      checked: s.fred && s.fred.at ? "last asked FRED " + ct(s.fred.at, true) : "built-in numbers",
      err: !late && ferr ? ferr : "",
    });
  }
  return rows.concat(scheduleYearly(s, kinds));
}
function scheduleYearly(s, kinds) {
  const y = Math.max(...kinds.map((k) => k.years[k.years.length - 1]));
  // Census posts a year's numbers in June or July of the next year (2025's came July 1, 2026)
  const due = Date.UTC(y + 2, 6, 1, 17), late = Date.now() > due + 21 * DAY;
  const err = s.errors ? Object.values(s.errors)[0] : null;
  return [{
    name: "Census: Characteristics of New Housing",
    latest: String(y),
    next: ct(due),
    every: "yearly, June or July",
    late, lateBy: late ? Math.round((Date.now() - due) / DAY) : 0, due: ct(due),
    why: err ? "the phone couldn't read Census's file: " + err : "Census hasn't posted the " + (y + 1) + " numbers on its Characteristics of New Housing page yet",
    checked: s.checked ? "last looked " + ct(s.checked, true) : "not looked yet: built-in numbers",
    err: !late && err ? "Last look failed: " + err : "",
  }];
}

// ---------- Widget face ----------
function smallImage(M) {
  const W = 170, ctx = newCanvas(W, W);
  drawText(ctx, "New Home Size", new Rect(12, 10, 120, 17), Font.semiboldSystemFont(13), "#FFFFFF", "left");
  const st = M.q.starts, cp = M.q.comps;
  if (!st.v.length) { drawText(ctx, "No data yet", new Rect(12, 70, 146, 17), Font.mediumSystemFont(12), GRAY, "left"); return ctx.getImage(); }
  const n = st.v.length, last = st.d[n - 1], late = M.sched.some((r) => r.late);
  drawText(ctx, late ? "late" : "Q" + qL(last).slice(1, 2) + " ’" + last.slice(2, 4), new Rect(W - 62, 12, 50, 14), Font.semiboldSystemFont(10), late ? AMBER : GRAY, "right");
  // the median new home started, and its change over a year
  const m = st.v[n - 1];
  drawText(ctx, "Median, homes started", new Rect(12, 31, 110, 12), Font.mediumSystemFont(9.5), GRAY, "left");
  if (n > 4) {
    const dd = m - st.v[n - 5];
    drawText(ctx, (dd > 0 ? "+" : dd < 0 ? "−" : "") + Math.abs(dd).toLocaleString("en-US") + " y/y", new Rect(W - 62, 31, 50, 12), Font.semiboldSystemFont(9.5), GRAY, "right");
  }
  const big = m.toLocaleString("en-US");
  drawText(ctx, big, new Rect(12, 41, 90, 30), Font.boldSystemFont(26), MEDC, "left");
  drawText(ctx, "sq ft", new Rect(12 + 14.5 * big.length + 4, 52, 40, 16), Font.mediumSystemFont(11), GRAY, "left");
  // the hero chart: started (since 1999) over completed (since 1987), quarterly
  const t0 = Math.min(cp.t.length ? cp.t[0] : st.t[0], st.t[0]), t1 = st.t[n - 1];
  const all = st.v.concat(cp.v), lo = Math.min(...all), hi = Math.max(...all);
  const x0 = 12, x1 = 158, y0 = 78, y1 = 144;
  const X = (t) => x0 + ((t - t0) / Math.max(0.25, t1 - t0)) * (x1 - x0), Y = (v) => y1 - ((v - lo) / Math.max(1, hi - lo)) * (y1 - y0);
  function line(ts, vs, hex, w) {
    const p = new Path();
    ts.forEach((t, i) => { const pt = new Point(X(t), Y(vs[i])); if (i) p.addLine(pt); else p.move(pt); });
    ctx.addPath(p); ctx.setStrokeColor(new Color(hex)); ctx.setLineWidth(w); ctx.strokePath();
  }
  if (cp.v.length) line(cp.t, cp.v, COMPLC, 1.2);
  line(st.t, st.v, MEDC, 2);
  ctx.setFillColor(new Color(MEDC)); ctx.fillEllipse(new Rect(X(t1) - 2.5, Y(m) - 2.5, 5, 5));
  drawText(ctx, "’" + String(Math.floor(t0)).slice(2), new Rect(12, 148, 30, 11), Font.systemFont(8.5), GRAY, "left");
  drawText(ctx, "’" + last.slice(2, 4), new Rect(128, 148, 30, 11), Font.systemFont(8.5), GRAY, "right");
  drawText(ctx, "started", new Rect(46, 148, 36, 11), Font.semiboldSystemFont(8.5), MEDC, "right");
  drawText(ctx, "completed", new Rect(86, 148, 48, 11), Font.semiboldSystemFont(8.5), COMPLC, "left");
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
  .legend.col { display:block; }
  .lgnote { color:var(--gray); font-size:11.5px; line-height:1.4; margin-top:6px; }
  .lgrow { display:flex; flex-wrap:wrap; gap:4px 10px; font-size:11.5px; margin-top:6px; align-items:center; }
  .lgh { color:var(--gray); font-weight:700; width:88px; }
  .legend i.sq { width:9px; height:9px; border-radius:2px; margin-right:4px; vertical-align:-1px; }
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
    <div class="h2">Median size, homes started and completed (quarterly)</div>
    <div class="ro" id="ro0"></div>
    <div class="wrap"><svg class="chart" id="c0"></svg><div class="touch" id="t0"></div></div>
    <div class="legend" id="lg0"></div>
  </div>
  <div>
    <div class="h2">New homes sold, by size</div>
    <div class="regions" id="pick"></div>
    <div class="ro" id="ro1"></div>
    <div class="wrap"><svg class="chart" id="c1"></svg><div class="touch" id="t1"></div></div>
    <div class="legend col" id="lg1"></div>
    <div id="bk1" style="margin-top:8px"></div>
  </div>
  <div>
    <div class="h2">Share 2,400 sq ft or more, homes sold</div>
    <div class="ro" id="ro4"></div>
    <div class="wrap"><svg class="chart short" id="c4"></svg><div class="touch" id="t4"></div></div>
  </div>
  <div>
    <div class="h2">Median and average size, homes sold</div>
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
  <div class="hint">Hold and slide to read a year · pinch to zoom (every chart follows) · double-tap to see all years</div>
</div>
<div class="note" id="note"></div>
<script>
var D = __DATA__;
var COLORS = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#D2554F", "#B456C6"];
var COLORS5 = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#B456C6"];
function colorsOf(s) { return s.labels.length === 6 ? COLORS : COLORS5; }
// Census's older groups (through 2007): the same hues as today's nearest groups, lighter
var OLDC = ["#8CC4EC", "#7DBE89", "#F0D88E", "#F0B48C", "#CC95D8"];
function SZ() { return D.sizeSets[state.k] || D.sizeSets[0]; }
var MEDC = "#FFD60A", AVGC = "#64A8FF", COMPLC = "#8E8E93";
function qLab(d) { return "Q" + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1) + " " + d.slice(0, 4); }
var state = { k: 0, cur: {}, view: null };
// the years on screen, shared by every chart (pinch to zoom, double-tap to reset)
var FULL = { a: 1973, b: 2030 };
function win(x0, x1) {
  var v = state.view;
  if (!v) return [x0, x1];
  var a = Math.max(x0, v.a), b = Math.min(x1, v.b);
  return b - a >= 0.5 ? [a, b] : [v.a, v.b];
}
function inWin(W, t) { return t >= W[0] - 0.01 && t <= W[1] + 0.01; }
function visVals(W, xs, ys) { var o = []; for (var i = 0; i < xs.length; i++) if (ys[i] != null && inWin(W, xs[i])) o.push(ys[i]); return o.length ? o : ys.filter(function (v) { return v != null; }); }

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
  F.co = '<defs><clipPath id="k' + svg.id + '"><rect x="' + L + '" y="' + (T - 4) + '" width="' + (R - L) + '" height="' + (B - T + 8) + '"/></clipPath></defs><g clip-path="url(#k' + svg.id + ')">';
  F.cc = "</g>";
  var s = "";
  for (var v = lo; v <= hi + st / 2; v += st) {
    s += '<line x1="' + L + '" x2="' + R + '" y1="' + F.Y(v) + '" y2="' + F.Y(v) + '" stroke="#3A3A3C" stroke-width="0.6"/>';
    s += '<text x="' + (L - 6) + '" y="' + (F.Y(v) + 3.5) + '" fill="#98989F" font-size="10" text-anchor="end">' + fmt(v) + '</text>';
  }
  var span = x1 - x0, every = span > 30 ? 10 : span > 12 ? 5 : span > 5 ? 2 : 1;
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
  if (!xs.length) return -1;
  if (t == null) {
    if (!state.view) return xs.length - 1;
    for (var k = xs.length - 1; k > 0; k--) if (xs[k] <= state.view.b + 0.01) return k;
    return 0;
  }
  var best = 0;
  for (var i = 1; i < xs.length; i++) if (Math.abs(xs[i] - t) < Math.abs(xs[best] - t)) best = i;
  return best;
}

// 0. The hero: Census's quarterly medians, homes started (since 1999) and completed (since 1987)
function drawQuarterly() {
  var svg = el("c0"), st = D.q.starts, cp = D.q.comps;
  if (!st.v.length) { svg.innerHTML = ""; el("ro0").textContent = "No quarterly numbers yet"; return; }
  var x0 = Math.floor(Math.min(st.t[0], cp.t.length ? cp.t[0] : st.t[0])), x1 = Math.ceil(st.t[st.t.length - 1]), W = win(x0, x1);
  var vals = visVals(W, st.t, st.v).concat(cp.t.length ? visVals(W, cp.t, cp.v) : []);
  var R = range(vals, (Math.max.apply(null, vals) - Math.min.apply(null, vals)) > 300 ? 100 : null), F = frame(svg, W[0], W[1], R.lo, R.hi, R.st, sq), out = F.head + F.co;
  if (cp.v.length) out += path(F, cp.t, cp.v, COMPLC, 1.4);
  out += path(F, st.t, st.v, MEDC, 2.4) + F.cc;
  var i = pick("c0", st.t), j = cp.t.length ? pick("c0", cp.t) : -1, items = [{ y: F.Y(st.v[i]), v: sq(st.v[i]), c: MEDC }];
  if (j >= 0) items.push({ y: F.Y(cp.v[j]), v: sq(cp.v[j]), c: COMPLC });
  svg.innerHTML = out + cursorAt(F, state.cur.c0 != null ? st.t[i] : null) + sideLabels(F, items);
  var yy = i >= 4 ? " · " + signed(st.v[i] - st.v[i - 4], " sq ft y/y") : "";
  el("ro0").innerHTML = "Started " + qLab(st.d[i]) + ": " + sq(st.v[i]) + " sq ft <span>" + yy + (j >= 0 ? " · completed " + qLab(cp.d[j]) + ": " + sq(cp.v[j]) : "") + "</span>";
  el("lg0").innerHTML = '<span><i style="background:' + MEDC + '"></i>Homes started (since 1999)</span><span><i style="background:' + COMPLC + '"></i>Homes completed (since 1987)</span>';
}
// 1. New homes by size: stacked shares by year
function seamSets() {
  // the full span: Census's older groups through 2007, then today's groups from 2008
  var cur = D.sizeSets[0], old = D.sizeSets[1];
  if (state.k !== 0 || !old) return [{ s: cur, from: -1e9, to: 1e9, C: COLORS }];
  return [{ s: old, from: -1e9, to: 2007, C: OLDC }, { s: cur, from: 2008, to: 1e9, C: COLORS }];
}
function drawSizes() {
  var segs = seamSets(), svg = el("c1"), ys = [], at = [];
  segs.forEach(function (g, gi) { g.s.years.forEach(function (y, i) { if (y >= g.from && y <= g.to) { ys.push(y); at.push([gi, i]); } }); });
  var W = win(ys[0], ys[ys.length - 1]);
  var F = frame(svg, W[0], W[1], 0, 100, 20, function (v) { return v + "%"; }), out = F.head + F.co, seam = segs.length > 1 ? 2007.5 : null;
  segs.forEach(function (g) {
    var idx = [];
    g.s.years.forEach(function (y, i) { if (y >= g.from && y <= g.to) idx.push(i); });
    if (!idx.length) return;
    var nb = g.s.labels.length, xs = idx.map(function (i) { return g.s.years[i]; });
    // run each set to the seam so the two meet without a gap
    if (seam != null && g.to < seam) xs[xs.length - 1] = seam;
    if (seam != null && g.from > seam) xs[0] = seam;
    for (var k = nb - 1; k >= 0; k--) {
      var d = "";
      for (var a1 = 0; a1 < idx.length; a1++) d += (a1 ? "L" : "M") + F.X(xs[a1]).toFixed(1) + "," + F.Y(Math.min(100, sum(g.s.b[idx[a1]], 0, k + 1))).toFixed(1);
      for (var b1 = idx.length - 1; b1 >= 0; b1--) d += "L" + F.X(xs[b1]).toFixed(1) + "," + F.Y(sum(g.s.b[idx[b1]], 0, k)).toFixed(1);
      out += '<path d="' + d + 'Z" fill="' + g.C[k] + '"/>';
    }
  });
  out += F.cc;
  if (seam != null && inWin(W, seam)) {
    var sx = F.X(seam);
    out += '<line x1="' + sx + '" x2="' + sx + '" y1="' + F.T + '" y2="' + F.B + '" stroke="#1C1C1E" stroke-width="1.5" stroke-dasharray="4 3"/>' +
      '<text x="' + (sx - 4) + '" y="' + (F.T + 11) + '" fill="#1C1C1E" font-size="9.5" font-weight="700" text-anchor="end">older groups</text>' +
      '<text x="' + (sx + 4) + '" y="' + (F.T + 11) + '" fill="#1C1C1E" font-size="9.5" font-weight="700">today’s groups</text>';
  }
  var pi = pick("c1", ys), g0 = segs[at[pi][0]], s0 = g0.s, i0 = at[pi][1], b = s0.b[i0], items = [], nb0 = s0.labels.length;
  for (var k2 = 0; k2 < nb0; k2++) items.push({ y: F.Y(sum(b, 0, k2) + b[k2] / 2), v: p0(b[k2]), c: g0.C[k2] });
  svg.innerHTML = out + cursorAt(F, state.cur.c1 != null ? ys[pi] : null) + sideLabels(F, items);
  var back = s0.years.indexOf(s0.years[i0] - 10);
  el("ro1").innerHTML = "Homes sold in " + s0.years[i0] + " <span>· " + sq(s0.total[i0] * 1000) + " homes" + (nb0 === 5 ? " · Census’s older size groups" : "") + "</span>";
  var h = "";
  for (var k3 = nb0 - 1; k3 >= 0; k3--) h += '<div class="bk"><span><i style="background:' + g0.C[k3] + '"></i>' + s0.labels[k3] + ' sq ft</span><b>' + pct(b[k3]) + '</b><span class="c">' + (back >= 0 ? signed(b[k3] - s0.b[back][k3], " pts vs " + s0.years[back]) : "") + '</span></div>';
  el("bk1").innerHTML = h;
  el("lg1").innerHTML = segs.length > 1 ? '<div class="lgnote">Lighter colors: Census’s older size groups, through 2007. Hold on a year to see its groups below.</div>' : "";
}
// 4. One line through every year: the share at 2,400 sq ft or more (both sets of groups break there)
function drawLong() {
  var L = D.long, svg = el("c4");
  if (!L || !L.years.length) { svg.innerHTML = ""; return; }
  var W = win(L.years[0], L.years[L.years.length - 1]);
  var R = range(visVals(W, L.years, L.v), 5), F = frame(svg, W[0], W[1], R.lo, R.hi, R.st, function (v) { return v + "%"; });
  var i = pick("c4", L.years);
  svg.innerHTML = F.head + F.co + path(F, L.years, L.v, COLORS[5], 2.2) + F.cc + cursorAt(F, state.cur.c4 != null ? L.years[i] : null) + sideLabels(F, [{ y: F.Y(L.v[i]), v: p0(L.v[i]), c: COLORS[5] }]);
  el("ro4").innerHTML = L.years[i] + ": " + pct(L.v[i]) + " <span>· every year since " + L.years[0] + "</span>";
}
// 2. Census's median and average, every year Census has
function drawMedians() {
  var svg = el("c2"), lines = [], vals = [], x0 = 1e9, x1 = -1e9, s0 = K();
  if (s0 && s0.med.length) {
    lines.push({ name: "Median", xs: s0.medYears, ys: s0.med, c: MEDC });
    if (s0.avg.filter(function (v) { return v != null; }).length) lines.push({ name: "Average", xs: s0.medYears, ys: s0.avg, c: AVGC });
  }
  if (!lines.length) { svg.innerHTML = ""; el("ro2").textContent = "Census's medians didn't come through"; return; }
  lines.forEach(function (l) { x0 = Math.min(x0, l.xs[0]); x1 = Math.max(x1, l.xs[l.xs.length - 1]); });
  var W = win(x0, x1);
  lines.forEach(function (l) { vals = vals.concat(visVals(W, l.xs, l.ys)); });
  var R = range(vals, (Math.max.apply(null, vals) - Math.min.apply(null, vals)) > 600 ? 200 : null), F = frame(svg, W[0], W[1], R.lo, R.hi, R.st, sq), out = F.head + F.co, items = [], t = state.cur.c2, parts = [];
  lines.forEach(function (l) { out += path(F, l.xs, l.ys, l.c, 2.2); });
  out += F.cc;
  lines.forEach(function (l) {
    var i = pick("c2", l.xs);
    items.push({ y: F.Y(l.ys[i]), v: sq(l.ys[i]), c: l.c });
    parts.push(l.name.toLowerCase() + " " + sq(l.ys[i]) + " (" + l.xs[i] + ")");
  });
  svg.innerHTML = out + cursorAt(F, t) + sideLabels(F, items);
  el("ro2").innerHTML = "Sq ft <span>· " + esc(parts.join(" · ")) + "</span>";
  el("lg2").innerHTML = lines.map(function (l) { return '<span><i style="background:' + l.c + '"></i>' + esc(l.name) + '</span>'; }).join("");
}
// 3. The smallest and largest homes: share under 1,800 and at 3,000 or more
function drawSmallLarge() {
  var s = K(), svg = el("c3");
  var W = win(s.years[0], s.years[s.years.length - 1]);
  var R = range(visVals(W, s.years, s.small).concat(visVals(W, s.years, s.large)), 5), F = frame(svg, W[0], W[1], R.lo, R.hi, R.st, function (v) { return v + "%"; });
  var i = pick("c3", s.years);
  svg.innerHTML = F.head + F.co + path(F, s.years, s.small, COLORS[0], 2.2) + path(F, s.years, s.large, COLORS[5], 2.2) + F.cc + cursorAt(F, state.cur.c3 != null ? s.years[i] : null) +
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
  var cur = D.sizeSets[0], old = D.sizeSets[1], opts = [];
  if (old) opts.push({ k: 0, t: old.years[0] + "–" + cur.years[cur.years.length - 1] });
  opts.push({ k: old ? 1 : 0, t: cur.label + " (today’s groups)" });
  el("pick").innerHTML = opts.map(function (o) { return '<button data-k="' + o.k + '"' + (o.k === state.k ? ' class="on"' : '') + '>' + esc(o.t) + '</button>'; }).join("");
}
function renderCharts() { drawQuarterly(); drawSizes(); drawLong(); drawMedians(); drawSmallLarge(); }
function renderAll() {
  var ends = [], starts = [];
  D.sizeSets.forEach(function (x) { if (x.years.length) { starts.push(x.years[0]); ends.push(x.years[x.years.length - 1]); } });
  if (D.q && D.q.starts.t.length) { starts.push(Math.floor(D.q.comps.t.length ? D.q.comps.t[0] : D.q.starts.t[0])); ends.push(Math.ceil(D.q.starts.t[D.q.starts.t.length - 1])); }
  if (D.kinds[0] && D.kinds[0].medYears.length) starts.push(D.kinds[0].medYears[0]);
  FULL = { a: Math.min.apply(null, starts), b: Math.max.apply(null, ends) };
  renderSched(); renderPicker(); renderCharts();
  el("note").textContent = "Quarterly medians: U.S. Census Bureau and HUD, Quarterly Starts and Completions by Purpose and Design, through FRED (HOUSTSFLAM1FQ for homes started, since 1999; COMPSFLAM1FQ for homes completed, since 1987): median square feet of new single-family homes, seasonally adjusted." +
    (D.fredError ? " Last FRED request: " + D.fredError + "." : "") + " " +
    "Homes sold: U.S. Census Bureau, Characteristics of New Housing (from its Survey of Construction): new single-family homes sold in the U.S. each year, " +
    "by square feet of floor area, in Census’s own size groups (under 1,400; 1,400–1,799; 1,800–2,399; 2,400–2,999; 3,000–3,999; 4,000 or more), since 1999, and Census’s published median and average, since 1978. " +
    "1973–2007 by size: Census’s older size groups (under 1,200; 1,200–1,599; 1,600–1,999; 2,000–2,399; 2,400 or more), typed in from its annual Characteristics of New Housing reports; Census changed the groups with the 2008 data, so the two sets overlap in 1999–2007 and only the 2,400 sq ft edge lines up across both. Medians for 1973–1977 come from the same reports. " +
    "Shares are worked out from Census’s counts (thousands of homes). Census posts each year’s numbers once, in June or July; the phone looks at its file monthly (weekly from mid-June until the new year’s numbers are in) and reads it only when it changed.";
  el("progress").textContent = D.progress || "";
  el("progress").style.color = /couldn|took|failed/i.test(D.progress || "") ? "#FF9F0A" : "";
}

// One finger holds and slides to read a year; a vertical swipe still scrolls. Two fingers pinch
// to zoom and slide to pan, on every chart at once; a double-tap goes back to all years.
var held = null, ptrs = {}, pinch = null, lastTap = 0, raf = 0;
function drawOne(id) { if (id === "c0") drawQuarterly(); else if (id === "c1") drawSizes(); else if (id === "c2") drawMedians(); else if (id === "c4") drawLong(); else drawSmallLarge(); }
function fracAt(id, clientX) { var svg = el(id), F = svg.__geo, r = svg.getBoundingClientRect(); return F ? (clientX - r.left - F.L) / (F.R - F.L) : 0; }
function readAt(id, e) {
  var F = el(id).__geo;
  if (!F) return;
  var f = Math.max(0, Math.min(1, fracAt(id, e.clientX)));
  state.cur[id] = F.x0 + f * (F.x1 - F.x0);
  drawOne(id);
}
function ptrList() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
function startPinch(id) {
  var P = ptrList(), F = el(id).__geo;
  if (P.length < 2 || !F) return;
  var fm = (fracAt(id, P[0].x) + fracAt(id, P[1].x)) / 2;
  pinch = { id: id, d0: Math.max(20, Math.abs(P[0].x - P[1].x)), a0: F.x0, b0: F.x1, m0: F.x0 + fm * (F.x1 - F.x0) };
  held = null; state.cur = {};
}
function movePinch() {
  var P = ptrList();
  if (!pinch || P.length < 2) return;
  var span = (pinch.b0 - pinch.a0) * pinch.d0 / Math.max(20, Math.abs(P[0].x - P[1].x));
  span = Math.max(3, Math.min(FULL.b - FULL.a, span));
  var fm = (fracAt(pinch.id, P[0].x) + fracAt(pinch.id, P[1].x)) / 2, a = pinch.m0 - fm * span;
  a = Math.max(FULL.a, Math.min(FULL.b - span, a));
  state.view = span >= FULL.b - FULL.a - 0.01 ? null : { a: a, b: a + span };
  if (!raf) raf = requestAnimationFrame(function () { raf = 0; renderCharts(); });
}
["0", "1", "2", "3", "4"].forEach(function (k) {
  var layer = el("t" + k), id = "c" + k;
  layer.addEventListener("pointerdown", function (e) {
    ptrs[e.pointerId] = { x: e.clientX };
    if (ptrList().length >= 2) { startPinch(id); renderCharts(); return; }
    var now = Date.now();
    if (now - lastTap < 320 && state.view) { state.view = null; lastTap = 0; state.cur = {}; renderCharts(); return; }
    lastTap = now;
    held = id; readAt(id, e);
  });
  layer.addEventListener("pointermove", function (e) {
    if (ptrs[e.pointerId]) ptrs[e.pointerId].x = e.clientX;
    if (pinch) { movePinch(); return; }
    if (held === id) readAt(id, e);
  });
  function up(e) {
    delete ptrs[e.pointerId];
    if (pinch) { if (ptrList().length < 2) pinch = null; return; }
    if (held === id) { held = null; state.cur[id] = null; renderCharts(); }
  }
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
  if (state.k >= D.sizeSets.length) state.k = 0;
  state.view = null;
  state.cur = {};
  safeRender();
};
window.shareInfo = function () { var s = K(); return { title: "New Home Size", name: s ? s.name : "", asOf: s ? String(s.years[s.years.length - 1]) : "" }; };

// Share as PDF: three 16:9 slides. 1) the quarterly medians, started and completed; 2) new homes
// sold by size; 3) the median and average sold, and the small and large shares, side by side.
// Each headline states the point.
// Share as PDF prints the years on screen: when zoomed, every series is cut to that window
function cutIdx(xs) { var o = []; for (var i = 0; i < xs.length; i++) if (xs[i] >= state.view.a - 0.01 && xs[i] <= state.view.b + 0.01) o.push(i); return o; }
function cut(obj, key, fields) {
  var r = {}, k; for (k in obj) r[k] = obj[k];
  var idx = cutIdx(obj[key] || []);
  fields.forEach(function (f) { if (obj[f]) r[f] = idx.map(function (i) { return obj[f][i]; }); });
  return r;
}
function windowed(D0) {
  var W = {}, k; for (k in D0) W[k] = D0[k];
  W.q = { starts: cut(D0.q.starts, "t", ["d", "t", "v"]), comps: cut(D0.q.comps, "t", ["d", "t", "v"]) };
  W.sizeSets = D0.sizeSets.map(function (x) {
    var y = cut(x, "years", ["years", "b", "small", "large", "big", "total"]), m = cut(x, "medYears", ["medYears", "med", "avg"]);
    y.medYears = m.medYears; y.med = m.med; y.avg = m.avg;
    return y;
  });
  W.kinds = [W.sizeSets[0]];
  W.long = cut(D0.long, "years", ["years", "v"]);
  return W;
}
window.printPdf = function (jsPDF, fonts) {
  var D0 = D;
  if (state.view) D = windowed(D0);
  try { return printAll(jsPDF, fonts); } finally { D = D0; }
};
function peakWord(isLast) { return isLast ? (state.view ? ", the Highest of These Years" : ", a Record") : null; }
function printAll(jsPDF, fonts) {
  var W = 792, H = 445.5;
  var doc = new jsPDF({ unit: "pt", format: [W, H], orientation: "landscape" });
  var FACE = "helvetica";
  if (fonts && fonts.regular && fonts.bold) {
    doc.addFileToVFS("Narrow-Regular.ttf", fonts.regular); doc.addFont("Narrow-Regular.ttf", "Narrow", "normal");
    doc.addFileToVFS("Narrow-Bold.ttf", fonts.bold); doc.addFont("Narrow-Bold.ttf", "Narrow", "bold");
    FACE = "Narrow";
  }
  var INK = [28, 28, 30], GRY = [110, 110, 115], RULE = [222, 222, 226];
  var OLDL = ["Under 1,200", "1,200–1,599", "1,600–1,999", "2,000–2,399", "2,400+"];
  var PC = [[52, 128, 196], [50, 128, 62], [196, 152, 30], [214, 118, 60], [196, 64, 58], [146, 62, 170]];
  var CC = [179, 134, 0], CS = [10, 98, 208];
  function font(bold, size, c) { doc.setFont(FACE, bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(c[0], c[1], c[2]); }
  var pages = 0, pageNo = 0;
  function nextSlide() { if (pageNo) doc.addPage([W, H], "landscape"); return ++pageNo; }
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
  function banner(page, through, srcOver) {
    var bh = 44, by = H - bh;
    doc.setFillColor(28, 28, 30); doc.rect(0, by, W, bh, "F");
    doc.setFillColor(201, 162, 39); doc.rect(W - 176, by + 6, 2, bh - 12, "F");
    font(false, 7.2, [235, 235, 240]);
    var src = "Source: U.S. Census Bureau, Characteristics of New Housing (Survey of Construction): new single-family homes sold in the U.S., by square feet of floor area, in Census's size groups; median and average as published by Census.";
    doc.text(doc.splitTextToSize(srcOver || src, W - 176 - 40 - 130), 28, by + 15);
    font(false, 7.5, [200, 200, 205]);
    doc.text("Data through " + through, W - 188, by + 20, { align: "right" });
    doc.text(page + " of " + pages, W - 188, by + 31, { align: "right" });
    font(true, 12.5, [255, 255, 255]);
    doc.text("New Home", W - 162, by + 20);
    doc.text("Size", W - 162, by + 34);
  }

  // ---- 0. The quarterly medians ----
  var qs = D.q.starts, qc = D.q.comps, qn = qs.v.length, top;
  pages = (qn ? 1 : 0) + (K() && K().years.length ? 2 : 0) + (D.long && D.long.years.length ? 1 : 0);
  if (qn) {
    var pg1 = nextSlide();
    var pkq = 0;
    for (var a1 = 1; a1 < qn; a1++) if (qs.v[a1] > qs.v[pkq]) pkq = a1;
    top = headline("The Median New Home Started in " + qLab(qs.d[qn - 1]) + " Was " + sq(qs.v[qn - 1]) + " Sq Ft" +
      (peakWord(pkq === qn - 1) || ", " + sq(qs.v[pkq] - qs.v[qn - 1]) + " Below the " + qLab(qs.d[pkq]) + " Peak"));
    var qv = qs.v.concat(qc.v), qx0 = Math.floor(Math.min(qs.t[0], qc.t.length ? qc.t[0] : qs.t[0])), qx1 = Math.ceil(qs.t[qn - 1]);
    var RQ = range(qv, 100);
    titles(top, "Median Size of New Single-Family Homes Started and Completed", "Quarterly, sq ft, seasonally adjusted · " + qLab(qc.d.length ? qc.d[0] : qs.d[0]) + " to " + qLab(qs.d[qn - 1]), W / 2);
    var FQ = frameP(top, 70, W - 120, qx0, qx1, RQ.lo, RQ.hi, RQ.st, sq);
    if (qc.v.length) lineP(FQ, qc.t, qc.v, [150, 150, 156], 1.4);
    lineP(FQ, qs.t, qs.v, CC, 2.4);
    var eq = [{ y: FQ.Y(qs.v[qn - 1]), t: sq(qs.v[qn - 1]), r: "started", c: CC }];
    if (qc.v.length) eq.push({ y: FQ.Y(qc.v[qc.v.length - 1]), t: sq(qc.v[qc.v.length - 1]), r: "completed", c: [120, 120, 126] });
    endLabels(FQ, eq, 6);
    legendP(FQ, [{ t: "Homes started (since 1999)", c: CC }, { t: "Homes completed (since 1987)", c: [150, 150, 156] }], W / 2 - 25);
    banner(pg1, qLab(qs.d[qn - 1]), "Source: U.S. Census Bureau and HUD, Quarterly Starts and Completions by Purpose and Design, via FRED (HOUSTSFLAM1FQ, COMPSFLAM1FQ): median square feet of floor area, new single-family homes started and completed, seasonally adjusted.");
  }

  // ---- 1. New homes by size ----
  var s = K(), n = s.years.length, lb = s.b[n - 1], y0 = s.years[0], y1 = s.years[n - 1], k10 = s.years.indexOf(y1 - 10);
  var PC5 = [PC[0], PC[1], PC[2], PC[3], PC[5]];
  if (n) {
  var pg2 = nextSlide();
  var now = s.small[n - 1], was = k10 >= 0 ? s.small[k10] : null, verb = s.name === "Sold" ? "Sold" : "Completed";
  top = headline(p0(now) + " of New Homes " + verb + " in " + y1 + " Were Under 1,800 Sq Ft" + (was != null ? ", " + (Math.round(now) > Math.round(was) ? "Up" : Math.round(now) < Math.round(was) ? "Down" : "the Same as") + " from " + p0(was) + " in " + (y1 - 10) : ""));
  titles(top, "New Single-Family Homes " + verb + ", by Size", "Yearly, share of homes by square feet · " + y0 + " to " + y1, W / 2);
  var F = frameP(top, 70, W - 156, y0, y1, 0, 100, 10, function (v) { return v + "%"; }, H - 70);
  for (var k = 5; k >= 0; k--) {
    var pts = [];
    for (var i = 0; i < n; i++) pts.push([F.X(s.years[i]), F.Y(Math.min(100, sum(s.b[i], 0, k + 1)))]);
    for (var j = n - 1; j >= 0; j--) pts.push([F.X(s.years[j]), F.Y(sum(s.b[j], 0, k))]);
    poly(pts, PC[k]);
  }
  var ends = [];
  for (var k2 = 0; k2 < 6; k2++) ends.push({ y: F.Y(sum(lb, 0, k2) + lb[k2] / 2), t: p0(lb[k2]), r: s.labels[k2], c: PC[k2] });
  endLabels(F, ends, 8);
  banner(pg2, String(y1));

  // ---- 2. Medians, and small vs large ----
  var pg3 = nextSlide();
  var c = D.kinds[0], cm = c.med[c.med.length - 1], cy = c.medYears[c.medYears.length - 1], pk = 0;
  for (var q = 1; q < c.med.length; q++) if (c.med[q] > c.med[pk]) pk = q;
  var h2 = c.med.length ? "The Median New Home Sold in " + cy + " Was " + sq(cm) + " Sq Ft" + (peakWord(pk === c.med.length - 1) || ", " + sq(c.med[pk] - cm) + " Below the " + c.medYears[pk] + " Peak") : "New Homes by Size";
  top = headline(h2);
  var halves = [{ L: 62, R: W / 2 - 62 }, { L: W / 2 + 46, R: W - 62 }];
  var ML = [];
  if (c.med.length) {
    ML.push({ t: "Median", xs: c.medYears, ys: c.med, c: CC });
    if (c.avg.filter(function (v) { return v != null; }).length) ML.push({ t: "Average", xs: c.medYears, ys: c.avg, c: CS });
  }
  if (ML.length) {
    var mv = [], mx0 = 1e9, mx1 = -1e9;
    ML.forEach(function (l) { mv = mv.concat(l.ys); mx0 = Math.min(mx0, l.xs[0]); mx1 = Math.max(mx1, l.xs[l.xs.length - 1]); });
    var RM = range(mv, 200), cxL = (halves[0].L + halves[0].R) / 2;
    titles(top, "Median and Average Size of New Homes Sold", "Yearly, sq ft, as published by Census · " + mx0 + " to " + mx1, cxL);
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
  banner(pg3, String(Math.max(y1, cy || 0)));
  }

  // ---- 3. Back to 1973: the older size groups, and the 2,400+ line through every year ----
  var o = D.sizeSets.length > 1 ? D.sizeSets[1] : null, L = D.long;
  if (L && L.years.length) {
    var pg4 = nextSlide();
    if (o && !o.years.length) o = null;
    var ln0 = L.years.length;
    top = headline(p0(L.v[ln0 - 1]) + " of New Homes Sold in " + L.years[ln0 - 1] + " Were 2,400 Sq Ft or More, " + (L.v[ln0 - 1] >= L.v[0] ? "Up" : "Down") + " from " + p0(L.v[0]) + " in " + L.years[0]);
    var hv2 = [{ L: 62, R: W / 2 - 92 }, { L: W / 2 + 40, R: W - 62 }], cxo = (hv2[0].L + hv2[0].R) / 2, cf = L.years[0], cl = L.years[L.years.length - 1];
    titles(top, "New Homes Sold by Size, " + cf + " to " + cl, cf <= 2007 && cl >= 2008 ? "Census's older groups through 2007 (lighter), today's from 2008" : cl <= 2007 ? "Census's older size groups" : "Census's size groups", cxo);
    var FO = frameP(top, hv2[0].L, hv2[0].R, cf, cl, 0, 100, 20, function (v) { return v + "%"; });
    var PCO = [[140, 190, 230], [125, 185, 135], [232, 205, 120], [235, 170, 125], [195, 145, 210]];
    [[o, PCO, -1e9, 2007], [s, PC, 2008, 1e9]].forEach(function (g) {
      var S = g[0], idx = [];
      if (!S || !S.years || !S.years.length) return;
      S.years.forEach(function (y, i) { if (y >= g[2] && y <= g[3]) idx.push(i); });
      if (!idx.length) return;
      var xs = idx.map(function (i) { return S.years[i]; });
      if (cf <= 2007 && cl >= 2008) { if (g[3] < 2007.5) xs[xs.length - 1] = 2007.5; else xs[0] = 2007.5; }
      for (var k5 = S.labels.length - 1; k5 >= 0; k5--) {
        var p5 = [];
        for (var i5 = 0; i5 < idx.length; i5++) p5.push([FO.X(xs[i5]), FO.Y(Math.min(100, sum(S.b[idx[i5]], 0, k5 + 1)))]);
        for (var j5 = idx.length - 1; j5 >= 0; j5--) p5.push([FO.X(xs[j5]), FO.Y(sum(S.b[idx[j5]], 0, k5))]);
        poly(p5, g[1][k5]);
      }
    });
    if (cf <= 2007 && cl >= 2008) {
      doc.setDrawColor(255, 255, 255); doc.setLineWidth(1.2); if (doc.setLineDashPattern) doc.setLineDashPattern([3, 2], 0);
      doc.line(FO.X(2007.5), FO.T, FO.X(2007.5), FO.B); if (doc.setLineDashPattern) doc.setLineDashPattern([], 0);
    }
    var endSet = cl >= 2008 && s && s.years.length ? s : o, endC = endSet === s ? PC : PCO, lo5 = endSet.b[endSet.b.length - 1], e5 = [];
    for (var m5 = 0; m5 < lo5.length; m5++) e5.push({ y: FO.Y(sum(lo5, 0, m5) + lo5[m5] / 2), t: p0(lo5[m5]), c: endC[m5] });
    endLabels(FO, e5, 6);
    font(false, 7.5, GRY);
    if (cf <= 2007) doc.text("Through 2007: under 1,200 · 1,200-1,599 · 1,600-1,999 · 2,000-2,399 · 2,400+", cxo, FO.B + 26, { align: "center" });
    if (cl >= 2008) doc.text("From 2008: under 1,400 · 1,400-1,799 · 1,800-2,399 · 2,400-2,999 · 3,000-3,999 · 4,000+", cxo, FO.B + (cf <= 2007 ? 36 : 26), { align: "center" });
    var cxl = (hv2[1].L + hv2[1].R) / 2, RL = range(L.v, 5), ln = L.years.length;
    titles(top, "Share of New Homes Sold at 2,400 Sq Ft or More", "Yearly, every year since " + L.years[0], cxl);
    var FL2 = frameP(top, hv2[1].L, hv2[1].R, L.years[0], L.years[ln - 1], RL.lo, RL.hi, RL.st, function (v) { return v + "%"; });
    lineP(FL2, L.years, L.v, PC[5], 2.2);
    endLabels(FL2, [{ y: FL2.Y(L.v[ln - 1]), t: p0(L.v[ln - 1]), c: PC[5] }], 6);
    banner(pg4, String(L.years[ln - 1]), "Source: U.S. Census Bureau, Characteristics of New Housing: new single-family homes sold by square feet. Through 2007 in Census's older size groups, from its annual reports (Census changed the groups in 2008); today's groups from 2008. The 2,400+ line uses the older groups through 1998 and today's after.");
  }
  return doc;
}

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
    let checked = false;
    const t0 = Date.now();
    while (isOpen()) {
      await sleep(700);
      if (!isOpen()) break;
      if ((await ask("window.__wantData === true")) === true) await push();
      if (!checked && Date.now() - t0 > 1200) {
        checked = true;
        const fresh = check ? await refreshWithin(60, false) : await refreshFred(current());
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
    else {
      let timer;
      const cap = new Promise((res) => { timer = Timer.schedule(15000, false, () => res(null)); });
      s = (await Promise.race([refreshFred(s), cap])) || s;
      try { timer.invalidate(); } catch (e) {}
    }
    widget = finishWidget(smallImage(shape(s)));
  } catch (e) {
    widget = errorWidget(`Open the script in Scriptable once to load the numbers. (${e.message || e})`);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentSmall();
} else {
  try {
    const s = current();
    await openFullScreen(s, (Date.now() - (s.checked || 0)) / 864e5 >= checkEvery(s));
  } catch (e) {
    const a = new Alert();
    a.title = "Couldn't open New Home Size";
    a.message = String(e.message || e);
    a.addAction("OK");
    await a.present();
  }
}
Script.complete();
