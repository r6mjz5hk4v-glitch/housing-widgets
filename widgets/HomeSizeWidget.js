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
// How big new and existing homes are, by square feet, over time:
// - new single-family homes started, completed and sold each year (U.S. Census Bureau,
//   Survey of Construction: its public-use microdata, and its published table of homes sold);
// - existing single-family homes, all of them and those bought by recent movers (American
//   Housing Survey, every other year);
// - the median size of homes listed for sale each month (Realtor.com);
// - new against existing on one chart: the share under 2,000 sq ft, and the median size.
// The raw files are large, so a GitHub job in this repo reads them daily and posts a small
// summary (the "data" branch) that the phone downloads; a copy is built into this script.
// Small widget: share under 2,000 sq ft, new vs existing, since 1994. Tap for the full screen
// (release schedule, every chart, hold to read a year). Share as PDF: three 16:9 slides.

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
// The numbers come from the repo's own daily GitHub job (.github/workflows/homesize.yml),
// which reads Census's and Realtor.com's files and posts one small summary on the "data"
// branch. A copy of that summary is built into this script, so the widget works offline.
const DATA_URL = "https://raw.githubusercontent.com/" + UPD_REPO + "/data/homesize/homesize.json";
const STORE_FILE = "home-size-v1.json";
const CHECK_HOURS = 6;          // the job runs daily; look for a new summary at most every 6 hours
const WIDGET_BUDGET_S = 15;     // a widget only gets seconds; past this it uses the saved copy
const PREVIEW_WIDGET_IN_APP = false;
const TZ = "America/Chicago";   // times are shown in Central time

const GRAY = "#98989F";
const AMBER = "#FF9F0A";
const NEWC = "#FFD60A";   // new homes
const EXC = "#64A8FF";    // existing homes
const LSTC = "#30D5C8";   // listings
// the size buckets, smallest first (same colors on every chart)
const BUCKET_HEX = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#B456C6"];
// Census's survey files (new homes and the American Housing Survey) share these edges, so
// new and existing homes line up bucket for bucket. Census's published new-home table uses
// its own (1,400 / 1,800 / 2,400 / 3,000).
const SET_A = { labels: ["Under 1,500", "1,500–1,999", "2,000–2,499", "2,500–2,999", "3,000+"], groups: [[0, 1, 2, 3], [4], [5], [6], [7, 8]] };
const SET_B = { labels: ["Under 1,400", "1,400–1,799", "1,800–2,399", "2,400–2,999", "3,000+"], groups: [[0], [1], [2], [3], [4, 5]] };
const FINE_EDGES = [0, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 6000];
const CHARS_EDGES = [800, 1400, 1800, 2400, 3000, 4000, 6000];

// __BUILTIN__ is replaced with the job's summary when the script is shipped
const BUILTIN = {"v":1,"built":"2026-12-20T00:34:17Z","labels":["Under 500","500-749","750-999","1,000-1,499","1,500-1,999","2,000-2,499","2,500-2,999","3,000-3,999","4,000+"],"errors":{},"soc":{"starts":{"2022":{"best":{"w":[0,11641,10347,75779,229306,243110,166737,157359,78142],"n":13080}},"2023":{"best":{"w":[0,8710,13461,80691,239391,223212,145566,136077,65135],"n":12357}},"2024":{"best":{"w":[0,7589,16009,90719,274865,232201,154093,137698,66690],"n":13267}},"2025":{"best":{"w":[0,9448,16940,88577,251450,212582,134962,129670,69518],"n":12523}},"2026":{"best":{"w":[0,609,838,7592,17632,20596,12691,10061,5163],"n":1051}},"2021":{"best":{"w":[0,0,15120,73361,258889,271742,194811,183842,93744],"n":14527}},"2020":{"best":{"w":[0,0,13186,77011,231270,242865,170334,159142,73618],"n":13685}},"2019":{"best":{"w":[0,0,11850,63814,214841,205872,148126,146079,71834],"n":13146}},"2017":{"best":{"w":[0,0,12518,57811,176465,183372,140984,161618,81680],"n":13115}},"2018":{"best":{"w":[0,0,11773,61776,184329,204402,153287,156846,77510],"n":12904}},"2016":{"best":{"w":[0,0,10143,61578,162328,163575,124798,151183,72619],"n":12517}},"2015":{"best":{"w":[0,0,7874,57345,139288,142765,116019,133127,80391],"n":11918}},"2013":{"best":{"w":[0,0,6449,51827,117914,127677,100114,121641,63185],"n":11233}},"2014":{"best":{"w":[0,0,10137,55726,118859,133939,102220,124966,66832],"n":11540}},"2012":{"best":{"w":[0,0,11244,58916,113414,104600,78436,94086,43903],"n":10366}},"2011":{"best":{"w":[0,0,8025,49837,95439,85391,56900,70828,35544],"n":8982}},"2010":{"best":{"w":[0,0,12456,68075,110482,92625,62494,66396,33136],"n":9695}},"2008":{"best":{"w":[0,0,13807,85133,148979,125003,78142,87757,55483],"n":10396}},"2009":{"best":{"w":[0,0,11743,64811,111950,85975,52456,58922,30092],"n":8505}},"2006":{"best":{"w":[0,0,16862,177190,343925,300357,213798,228057,118671],"n":17193}},"2007":{"best":{"w":[0,0,15519,133177,238642,207001,138469,157083,92833],"n":14312}},"2005":{"best":{"w":[0,0,21727,213960,406491,360075,253441,264057,131247],"n":18903}},"2004":{"best":{"w":[0,0,14271,235798,408679,346175,225486,224562,106868],"n":20776}},"2003":{"best":{"w":[0,0,16328,226735,387115,319365,212964,206799,84840],"n":20599}},"2002":{"best":{"w":[0,0,17549,228265,341092,291520,182731,183585,73226],"n":19745}},"2001":{"best":{"w":[0,0,18099,208888,326193,262153,181605,165291,70051],"n":18997}},"2000":{"best":{"w":[0,0,23136,202740,320523,255729,161612,158207,72774],"n":19306}},"1999":{"best":{"w":[0,0,21509,231384,352085,271484,156918,158002,63583],"n":20121}},"1998":{"best":{"w":[0,0,12495,105159,153136,130567,80279,82958,38630],"n":10060}},"1997":{"best":{"w":[0,0,1621,10099,13435,11963,5623,6255,5173],"n":958}},"1996":{"best":{"w":[0,0,808,3396,3563,3508,2539,1429,1115],"n":279}},"1995":{"best":{"w":[0,0,324,1557,993,893,690,640,479],"n":88}},"1994":{"best":{"w":[0,0,0,0,120,90,0,0,0],"n":2}}},"completions":{"2022":{"best":{"w":[0,6119,9026,70904,239911,256901,185660,168803,83197],"n":13644}},"2023":{"best":{"w":[0,10810,11513,80095,242974,239009,161440,158822,82752],"n":13619}},"2024":{"best":{"w":[0,9800,13487,95555,280840,249244,158370,139949,66310],"n":13629}},"2025":{"best":{"w":[0,8251,16345,99919,274834,230760,146966,140278,72180],"n":13262}},"2026":{"best":{"w":[0,2150,4186,19491,51979,47916,33329,27619,13643],"n":2773}},"2021":{"best":{"w":[0,0,13501,72474,225911,247075,166264,163317,70380],"n":13018}},"2020":{"best":{"w":[0,0,12241,67090,223193,222019,155194,144067,70714],"n":13563}},"2019":{"best":{"w":[0,0,10795,69107,214065,208824,155419,155329,74931],"n":13331}},"2018":{"best":{"w":[0,0,13000,57678,173735,189513,148333,160216,77908],"n":12760}},"2017":{"best":{"w":[0,0,9626,53085,159967,171483,137328,157592,81995],"n":12627}},"2016":{"best":{"w":[0,0,8158,59440,160495,154874,120663,138863,76750],"n":12413}},"2014":{"best":{"w":[0,0,8374,54214,118324,128123,101736,122462,63148],"n":11320}},"2015":{"best":{"w":[0,0,8667,55300,120928,138729,107410,128464,70630],"n":11513}},"2013":{"best":{"w":[0,0,8339,52408,120295,118229,90025,106281,53755],"n":10728}},"2012":{"best":{"w":[0,0,12398,54348,100891,98524,70640,84199,38079],"n":9719}},"2011":{"best":{"w":[0,0,9975,60587,100512,85403,58612,72244,38041],"n":9403}},"2010":{"best":{"w":[0,0,13463,70102,120348,99533,63798,70632,34937],"n":9991}},"2009":{"best":{"w":[0,0,13410,71542,132881,100114,66634,68518,45474],"n":9306}},"2008":{"best":{"w":[0,0,15537,119420,189439,164438,106137,124087,82269],"n":12668}},"2007":{"best":{"w":[0,0,15048,150913,284202,248238,176493,197207,110916],"n":15867}},"2006":{"best":{"w":[0,0,18986,205420,396401,345652,248059,254479,131976],"n":18621}},"2005":{"best":{"w":[0,0,17300,209564,401201,349304,233622,252857,114573],"n":19816}},"2004":{"best":{"w":[0,0,15999,234651,391850,330783,223249,214429,90102],"n":20542}},"2003":{"best":{"w":[0,0,18853,216442,353853,302136,195792,194883,75429],"n":19752}},"2002":{"best":{"w":[0,0,16454,220898,337550,279494,183093,174644,73465],"n":19671}},"2001":{"best":{"w":[0,0,18517,205634,321906,265051,170533,166928,72610],"n":19145}},"2000":{"best":{"w":[0,0,20802,215017,338242,267222,161444,155680,65303],"n":19573}},"1999":{"best":{"w":[0,0,22820,232490,345079,270357,158478,153028,56989],"n":20021}},"1998":{"best":{"w":[0,0,718,12806,14843,13284,5754,4373,2559],"n":898}},"1997":{"best":{"w":[0,0,75,1393,3910,3295,1272,1414,592],"n":204}},"1996":{"best":{"w":[0,0,0,635,585,1408,540,470,68],"n":67}},"1995":{"best":{"w":[0,0,0,251,206,113,0,89,91],"n":11}}}},"chars":{"completed":{"rows":[[1999,1270.0,197.0,276.0,370.0,211.0,157.0,59.0],[2000,1242.0,178.0,268.0,363.0,208.0,158.0,66.0],[2001,1256.0,167.0,261.0,359.0,222.0,172.0,75.0],[2002,1325.0,172.0,283.0,375.0,240.0,180.0,76.0],[2003,1386.0,179.0,279.0,401.0,251.0,199.0,77.0],[2004,1532.0,186.0,311.0,433.0,291.0,219.0,92.0],[2005,1636.0,165.0,317.0,467.0,306.0,262.0,119.0],[2006,1654.0,164.0,312.0,452.0,326.0,263.0,137.0],[2007,1218.0,120.0,220.0,335.0,227.0,202.0,115.0],[2008,819.0,104.0,146.0,219.0,138.0,127.0,84.0],[2009,520.0,66.0,106.0,139.0,89.0,72.0,48.0],[2010,496.0,66.0,96.0,135.0,87.0,75.0,37.0],[2011,447.0,57.0,84.0,111.0,79.0,76.0,40.0],[2012,483.0,53.0,83.0,126.0,93.0,88.0,40.0],[2013,569.0,46.0,89.0,154.0,115.0,110.0,56.0],[2014,620.0,48.0,87.0,162.0,131.0,127.0,66.0],[2015,648.0,49.0,87.0,171.0,138.0,132.0,72.0],[2016,738.0,49.0,114.0,199.0,154.0,143.0,79.0],[2017,795.0,54.0,121.0,216.0,168.0,156.0,80.0],[2018,840.0,60.0,132.0,233.0,184.0,157.0,75.0],[2019,903.0,65.0,152.0,276.0,188.0,150.0,72.0],[2020,912.0,64.0,165.0,288.0,187.0,139.0,69.0],[2021,970.0,69.0,167.0,307.0,201.0,157.0,68.0],[2022,1022.0,72.0,165.0,325.0,222.0,161.0,78.0],[2023,999.0,87.0,177.0,304.0,196.0,155.0,80.0],[2024,1019.0,101.0,213.0,319.0,188.0,133.0,65.0],[2025,1005.0,107.0,209.0,302.0,182.0,135.0,70.0]],"hdr":{"lastModified":"Wed, 01 Jul 2026 12:58:49 GMT"}},"sold":{"rows":[[1999,880.0,119.0,203.0,269.0,146.0,106.0,37.0],[2000,877.0,113.0,196.0,260.0,152.0,117.0,40.0],[2001,908.0,103.0,203.0,271.0,170.0,122.0,40.0],[2002,973.0,110.0,214.0,286.0,180.0,138.0,45.0],[2003,1086.0,118.0,235.0,323.0,203.0,153.0,53.0],[2004,1203.0,121.0,249.0,352.0,232.0,179.0,70.0],[2005,1283.0,116.0,260.0,365.0,255.0,201.0,85.0],[2006,1051.0,88.0,205.0,306.0,204.0,169.0,78.0],[2007,776.0,63.0,156.0,222.0,146.0,125.0,63.0],[2008,485.0,38.0,97.0,147.0,90.0,76.0,38.0],[2009,375.0,30.0,80.0,109.0,73.0,56.0,27.0],[2010,323.0,23.0,63.0,99.0,65.0,51.0,23.0],[2011,306.0,21.0,58.0,89.0,61.0,55.0,23.0],[2012,368.0,17.0,62.0,107.0,79.0,74.0,30.0],[2013,429.0,17.0,58.0,126.0,96.0,93.0,40.0],[2014,437.0,17.0,59.0,121.0,98.0,99.0,43.0],[2015,501.0,16.0,64.0,142.0,119.0,108.0,53.0],[2016,561.0,17.0,79.0,168.0,129.0,118.0,50.0],[2017,613.0,21.0,90.0,180.0,141.0,127.0,55.0],[2018,617.0,21.0,94.0,184.0,152.0,121.0,46.0],[2019,683.0,24.0,117.0,226.0,151.0,120.0,45.0],[2020,822.0,30.0,135.0,280.0,188.0,137.0,51.0],[2021,771.0,30.0,130.0,262.0,174.0,129.0,46.0],[2022,641.0,19.0,109.0,219.0,150.0,104.0,39.0],[2023,666.0,23.0,115.0,230.0,155.0,108.0,35.0],[2024,686.0,29.0,144.0,238.0,144.0,95.0,36.0],[2025,678.0,29.0,144.0,236.0,134.0,93.0,41.0]],"hdr":{"lastModified":"Wed, 01 Jul 2026 12:58:35 GMT"}}},"ahs":{"2015":{"groups":{"sf_all":{"w":[495210,1594341,4852493,18445626,19188327,13301489,7047893,6941794,3579022],"n":37461},"sf_recent_buyers_existing":{"w":[23080,54794,232042,1538721,1813129,1239874,706894,691734,369516],"n":3271}}},"2017":{"groups":{"sf_all":{"w":[592227,1780759,5692871,21452727,21617615,14867086,8123805,7734621,3771357],"n":39669},"sf_recent_buyers_existing":{"w":[30597,68557,435150,2088796,2324415,1638295,944161,875815,439838],"n":4054}}},"2019":{"groups":{"sf_all":{"w":[593751,1514683,5601330,21706258,22211415,15587323,8485726,8089561,4056891],"n":37837},"sf_recent_buyers_existing":{"w":[24365,73602,422393,2209647,2446901,1844332,1042365,1019164,549284],"n":3944}}},"2021":{"groups":{"sf_all":{"w":[796464,1752207,5810628,22418319,22870748,15863920,8609482,8296787,4092345],"n":36591},"sf_recent_buyers_existing":{"w":[26451,91982,461854,2141511,2538902,1824985,1000942,1033654,501656],"n":3580}}},"2023":{"groups":{"sf_all":{"w":[761576,1765145,5876613,22584833,23505708,16732551,9168418,8738827,4328606],"n":32298},"sf_recent_buyers_existing":{"w":[8792,89333,328506,2033834,2244817,1615281,956675,936365,468379],"n":2688}}}},"ahsMissing":{"2025":"no directory: couldn't download https://www2.census.gov/programs-surveys/ahs/2025/: HTTP 404"},"realtor":{"months":[["2016-07",1928],["2016-08",1921],["2016-09",1920],["2016-10",1914],["2016-11",1904],["2016-12",1892],["2017-01",1886],["2017-02",1897],["2017-03",1919],["2017-04",1948],["2017-05",1968],["2017-06",1977],["2017-07",1976],["2017-08",1968],["2017-09",1960],["2017-10",1951],["2017-11",1942],["2017-12",1918],["2018-01",1910],["2018-02",1918],["2018-03",1941],["2018-04",1965],["2018-05",1981],["2018-06",1991],["2018-07",1985],["2018-08",1970],["2018-09",1954],["2018-10",1944],["2018-11",1930],["2018-12",1911],["2019-01",1901],["2019-02",1909],["2019-03",1938],["2019-04",1970],["2019-05",1987],["2019-06",1997],["2019-07",1991],["2019-08",1980],["2019-09",1967],["2019-10",1957],["2019-11",1942],["2019-12",1921],["2020-01",1912],["2020-02",1920],["2020-03",1941],["2020-04",1937],["2020-05",1956],["2020-06",1970],["2020-07",1964],["2020-08",1943],["2020-09",1909],["2020-10",1884],["2020-11",1854],["2020-12",1828],["2021-01",1805],["2021-02",1797],["2021-03",1800],["2021-04",1809],["2021-05",1824],["2021-06",1827],["2021-07",1827],["2021-08",1821],["2021-09",1813],["2021-10",1806],["2021-11",1799],["2021-12",1787],["2022-01",1776],["2022-02",1781],["2022-03",1794],["2022-04",1811],["2022-05",1852],["2022-06",1876],["2022-07",1879],["2022-08",1877],["2022-09",1873],["2022-10",1875],["2022-11",1866],["2022-12",1852],["2023-01",1849],["2023-02",1851],["2023-03",1865],["2023-04",1884],["2023-05",1902],["2023-06",1915],["2023-07",1914],["2023-08",1905],["2023-09",1891],["2023-10",1874],["2023-11",1857],["2023-12",1836],["2024-01",1823],["2024-02",1818],["2024-03",1825],["2024-04",1838],["2024-05",1855],["2024-06",1860],["2024-07",1860],["2024-08",1852],["2024-09",1842],["2024-10",1833],["2024-11",1820],["2024-12",1800],["2025-01",1791],["2025-02",1790],["2025-03",1800],["2025-04",1819],["2025-05",1840],["2025-06",1851],["2025-07",1852],["2025-08",1844],["2025-09",1839],["2025-10",1832],["2025-11",1818],["2025-12",1800],["2026-01",1787],["2026-02",1790],["2026-03",1800],["2026-04",1817],["2026-05",1830],["2026-06",1841],["2026-07",1841],["2026-08",1833],["2026-09",1825],["2026-10",1820],["2026-11",1805]],"hdr":{"lastModified":"Mon, 07 Dec 2026 19:11:22 GMT"}}};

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

// ---------- Saved copy (shared by the widget and the app, newest wins) ----------
function storePath() {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), STORE_FILE);
}
function readStore() {
  const fm = FileManager.local();
  for (const p of [storePath(), storePath() + ".tmp"]) {
    try {
      if (fm.fileExists(p)) {
        const s = JSON.parse(fm.readString(p));
        if (s && s.raw && s.raw.built) return s;
      }
    } catch (e) {}
  }
  return null;
}
function writeStore(s) {
  const fm = FileManager.local();
  const p = storePath(), tmp = p + ".tmp";
  try {
    fm.writeString(tmp, JSON.stringify(s));
    if (fm.fileExists(p)) fm.remove(p);
    fm.move(tmp, p);
  } catch (e) {
    try { fm.writeString(p, JSON.stringify(s)); } catch (e2) {}
  }
}

// Bring the saved copy up to date: the summary on GitHub when it's newer than what's saved
// (or built in). Never throws: without the internet it keeps what it has and says why.
async function refresh(seconds, force) {
  const saved = readStore();
  let s = saved && saved.raw.built >= BUILTIN.built ? saved : { raw: BUILTIN, checked: saved ? saved.checked : 0 };
  if (!force && Date.now() - (s.checked || 0) < CHECK_HOURS * 3600e3 && !s.fetchError) return s;
  try {
    const r = new Request(DATA_URL + "?t=" + Date.now());
    r.timeoutInterval = seconds;
    const j = await r.loadJSON();
    if (!j || !j.built || !j.labels) throw new Error("GitHub's copy isn't a home-size summary");
    if (j.built >= s.raw.built) s = { raw: j, checked: Date.now() };
    else s = { ...s, checked: Date.now() };
    delete s.fetchError;
  } catch (e) {
    s = { ...s, fetchError: String(e.message || e) };
  }
  writeStore(s);
  return s;
}
async function refreshWithin(seconds, force) {
  let timer;
  const deadline = new Promise((res) => { timer = Timer.schedule(seconds * 1000 + 500, false, () => res(null)); });
  const r = await Promise.race([refresh(seconds, force), deadline]);
  try { timer.invalidate(); } catch (e) {}
  if (r) return r;
  const saved = readStore();
  return saved && saved.raw.built >= BUILTIN.built ? { ...saved, fetchError: "took too long" } : { raw: BUILTIN, fetchError: "took too long" };
}

// ---------- Shaping the summary into charts ----------
const sumIdx = (a, idx) => idx.reduce((t, i) => t + (a[i] || 0), 0);
function sharesOf(w, set) {
  const tot = w.reduce((a, v) => a + v, 0);
  return tot > 0 ? set.groups.map((g) => (100 * sumIdx(w, g)) / tot) : null;
}
// a median read off bucket counts (straight line inside the bucket it falls in)
function medianOf(w, edges) {
  const tot = w.reduce((a, v) => a + v, 0);
  if (!(tot > 0)) return null;
  let run = 0;
  for (let i = 0; i < w.length; i++) {
    if (run + w[i] >= tot / 2) return edges[i] + ((tot / 2 - run) / (w[i] || 1)) * (edges[i + 1] - edges[i]);
    run += w[i];
  }
  return null;
}
function under(w, edges, cut) {
  const tot = w.reduce((a, v) => a + v, 0);
  if (!(tot > 0)) return null;
  let u = 0;
  for (let i = 0; i < w.length; i++) {
    if (edges[i + 1] <= cut) u += w[i];
    else if (edges[i] < cut) u += (w[i] * (cut - edges[i])) / (edges[i + 1] - edges[i]); // split the bucket the cut falls in
  }
  return (100 * u) / tot;
}
// one series: years, the 5 display shares, share under 2,000, the median, the sample size
function series(key, name, set, edges, rows, approx2k) {
  const out = { key, name, labels: set.labels, years: [], b: [], u2: [], med: [], n: [], approx2k: !!approx2k };
  rows.sort((p, q) => p.t - q.t).forEach((r) => {
    const b = sharesOf(r.w, set);
    if (!b) return;
    out.years.push(r.t); out.b.push(b.map((v) => Math.round(v * 10) / 10));
    out.u2.push(Math.round(under(r.w, edges, 2000) * 10) / 10);
    out.med.push(Math.round(medianOf(r.w, edges)));
    out.n.push(r.n || null);
  });
  return out;
}
function socRows(soc, key) {
  const rows = [];
  for (const [y, cats] of Object.entries((soc && soc[key]) || {})) {
    const best = cats.best;
    if (best && best.n >= 1500) rows.push({ t: +y, w: best.w, n: best.n });
  }
  return rows;
}
function shape(raw) {
  const M = { built: raw.built, errors: raw.errors || {}, kept: raw.kept || [], newSets: [], ahs: null, rdc: null };
  // new homes: the Census microdata when it's in (same buckets as existing homes), else the published table
  const starts = series("starts", "Started", SET_A, FINE_EDGES, socRows(raw.soc, "starts"));
  const comps = series("completed", "Completed", SET_A, FINE_EDGES, socRows(raw.soc, "completions"));
  const chars = raw.chars || {};
  const cRows = (k) => ((chars[k] && chars[k].rows) || []).map((r) => ({ t: r[0], w: r.slice(2, 8), n: null }));
  const pubComp = series("pubCompleted", "Completed", SET_B, CHARS_EDGES, cRows("completed"), true);
  const pubSold = series("sold", "Sold", SET_B, CHARS_EDGES, cRows("sold"), true);
  // the microdata's last year can be a partial one (homes still being started): drop a last
  // year with under half the homes of the year before
  [starts, comps].forEach((s) => {
    const k = s.years.length - 1;
    if (k > 0 && s.n[k] < 0.5 * s.n[k - 1]) ["years", "b", "u2", "med", "n"].forEach((f) => s[f].pop());
  });
  if (starts.years.length) M.newSets.push(starts);
  M.newSets.push(comps.years.length ? comps : pubComp);
  if (pubSold.years.length) M.newSets.push(pubSold);
  M.newSets = M.newSets.filter((s) => s.years.length);
  M.pubLatest = pubComp.years.length ? pubComp.years[pubComp.years.length - 1] : null;
  // existing homes: the American Housing Survey, every other year
  const A = raw.ahs || {};
  const yrs = Object.keys(A).map(Number).sort();
  if (yrs.length) {
    const grp = (g) => yrs.map((y) => { const d = A[y].groups && A[y].groups[g]; return d ? { t: y, w: d.w, n: d.n } : null; }).filter(Boolean);
    M.ahs = {
      sets: [series("stock", "All single-family", SET_A, FINE_EDGES, grp("sf_all")),
             series("buyers", "Bought in last 2 yrs", SET_A, FINE_EDGES, grp("sf_recent_buyers_existing"))].filter((s) => s.years.length),
      missing: raw.ahsMissing || {},
    };
  }
  // listings: Realtor.com's median listing size, monthly
  if (raw.realtor && raw.realtor.months && raw.realtor.months.length) {
    M.rdc = { months: raw.realtor.months.map((m) => m[0]), med: raw.realtor.months.map((m) => m[1]), modified: raw.realtor.hdr && raw.realtor.hdr.lastModified };
  }
  M.charsModified = chars.completed && chars.completed.hdr ? chars.completed.hdr.lastModified : null;
  M.sched = schedule(raw, M);
  return M;
}

// ---------- Release schedule ----------
const DAY = 864e5;
function ct(ms, withTime) {
  const o = { timeZone: TZ, month: "short", day: "numeric", year: "numeric" };
  if (withTime) { o.hour = "numeric"; o.minute = "2-digit"; }
  return new Date(ms).toLocaleString("en-US", o);
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monL = (m) => MON[+m.slice(5) - 1] + " " + m.slice(0, 4);
function schedule(raw, M) {
  const now = Date.now(), rows = [];
  const lastYear = (s) => (s && s.years.length ? s.years[s.years.length - 1] : null);
  function row(name, latest, due, graceDays, why, every) {
    const late = due != null && now > due + graceDays * DAY;
    rows.push({ name, latest, next: due != null ? ct(due) : "n/a", late, lateBy: late ? Math.round((now - due) / DAY) : 0, due: due != null ? ct(due) : null, why: late ? why : "", every });
  }
  // Census posts each year's new-home files (microdata and tables) around June 1 of the next year
  const nYear = Math.max(lastYear(M.newSets[0]) || 0, M.pubLatest || 0);
  if (nYear) {
    const err = raw.errors && (raw.errors.soc || raw.errors.chars);
    row("Census new homes (Survey of Construction)", String(nYear), Date.UTC(nYear + 2, 5, 1, 17), 21,
      err ? "the GitHub job couldn't read Census's files: " + err : "Census hasn't posted the " + (nYear + 1) + " files on its Characteristics of New Housing page yet", "yearly, about June 1");
  }
  // the American Housing Survey runs every other year; Census posts the files about the following September
  const aYear = M.ahs ? Math.max(...M.ahs.sets.map(lastYear).filter(Boolean)) : null;
  if (aYear) {
    const miss = M.ahs.missing[String(aYear + 2)];
    row("American Housing Survey (Census/HUD)", String(aYear), Date.UTC(aYear + 3, 8, 15, 17), 30,
      "Census hasn't posted the " + (aYear + 2) + " survey's files" + (miss && /404|no directory/.test(miss) ? " (its " + (aYear + 2) + " folder isn't on census.gov yet)" : miss ? " (" + miss + ")" : ""), "every 2 years, about September");
  }
  if (M.rdc) {
    const last = M.rdc.months[M.rdc.months.length - 1];
    const mod = M.rdc.modified ? Date.parse(M.rdc.modified) : null;
    // the next month posts about a month after this file did
    row("Realtor.com listings", monL(last), mod ? mod + 31 * DAY : null, 6,
      raw.errors && raw.errors.realtor ? "the GitHub job couldn't read Realtor.com's file: " + raw.errors.realtor : "Realtor.com hasn't posted " + monL(nextMonth(last)) + " yet", "monthly, early in the month");
  }
  const built = Date.parse(raw.built);
  row("Home sizes job (GitHub)", ct(built, true), built + DAY, 1, "the daily GitHub job hasn't run since " + ct(built, true) + ": see the \"Home sizes\" issue on GitHub", "daily");
  return rows;
}
function nextMonth(m) {
  let y = +m.slice(0, 4), k = +m.slice(5) + 1;
  if (k > 12) { k = 1; y++; }
  return y + "-" + String(k).padStart(2, "0");
}

// ---------- Widget face ----------
function smallImage(s, M) {
  const W = 170, ctx = newCanvas(W, W);
  drawText(ctx, "Home Size", new Rect(12, 10, 100, 17), Font.semiboldSystemFont(13), "#FFFFFF", "left");
  const late = M.sched.some((r) => r.late);
  const corner = s.fetchError && !s.raw.built ? { t: "cached", hex: AMBER } : late ? { t: "late", hex: AMBER } : null;
  if (corner) drawText(ctx, corner.t, new Rect(W - 72, 12, 60, 14), Font.semiboldSystemFont(10), corner.hex, "right");
  const nw = M.newSets[0], ex = M.ahs && M.ahs.sets[0];
  if (!nw) {
    drawText(ctx, "No data yet", new Rect(12, 70, 146, 17), Font.mediumSystemFont(12), GRAY, "left");
    return ctx.getImage();
  }
  // share under 2,000 sq ft: new homes (yearly line) and existing homes (survey years)
  const x0 = 12, x1 = 158, y0 = 34, y1 = 104;
  const yA = nw.years[0], yB = Math.max(nw.years[nw.years.length - 1], ex ? ex.years[ex.years.length - 1] : 0);
  const vals = nw.u2.concat(ex ? ex.u2 : []);
  let lo = Math.floor(Math.min(...vals) / 10) * 10, hi = Math.ceil(Math.max(...vals) / 10) * 10;
  if (hi - lo < 20) hi = lo + 20;
  const X = (t) => x0 + ((t - yA) / Math.max(1, yB - yA)) * (x1 - x0);
  const Y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
  ctx.setStrokeColor(new Color("#3A3A3C")); ctx.setLineWidth(0.6);
  for (let v = lo; v <= hi; v += 10) { const p = new Path(); p.move(new Point(x0, Y(v))); p.addLine(new Point(x1, Y(v))); ctx.addPath(p); ctx.strokePath(); }
  function poly(xs, ys, hex, w) {
    const p = new Path();
    xs.forEach((t, i) => { const pt = new Point(X(t), Y(ys[i])); if (i) p.addLine(pt); else p.move(pt); });
    ctx.addPath(p); ctx.setStrokeColor(new Color(hex)); ctx.setLineWidth(w); ctx.strokePath();
  }
  poly(nw.years, nw.u2, NEWC, 2);
  if (ex) {
    poly(ex.years, ex.u2, EXC, 2);
    ctx.setFillColor(new Color(EXC));
    ex.years.forEach((t, i) => ctx.fillEllipse(new Rect(X(t) - 2.5, Y(ex.u2[i]) - 2.5, 5, 5)));
  }
  drawText(ctx, "’" + String(yA).slice(2), new Rect(12, 106, 40, 12), Font.systemFont(9), GRAY, "left");
  drawText(ctx, "’" + String(yB).slice(2), new Rect(118, 106, 40, 12), Font.systemFont(9), GRAY, "right");
  drawText(ctx, "under 2,000 sq ft", new Rect(44, 106, 82, 12), Font.systemFont(9), GRAY, "center");
  const cols = [
    { label: "New " + nw.name.toLowerCase() + " ’" + String(nw.years[nw.years.length - 1]).slice(2), v: nw.u2[nw.u2.length - 1], hex: NEWC, x: 12 },
    ex ? { label: "Existing ’" + String(ex.years[ex.years.length - 1]).slice(2), v: ex.u2[ex.u2.length - 1], hex: EXC, x: 92 } : null,
  ].filter(Boolean);
  for (const c of cols) {
    drawText(ctx, c.label, new Rect(c.x, 122, 76, 12), Font.mediumSystemFont(9.5), GRAY, "left");
    drawText(ctx, (nw.approx2k && c.hex === NEWC ? "≈" : "") + Math.round(c.v) + "%", new Rect(c.x, 134, 70, 24), Font.boldSystemFont(20), c.hex, "left");
  }
  return ctx.getImage();
}
function finishWidget(img) {
  const w = new ListWidget();
  w.backgroundImage = updRing(img);
  w.addSpacer();
  w.url = URLScheme.forRunningScript();
  w.refreshAfterDate = new Date(Date.now() + 6 * 3600 * 1000);
  return w;
}
function errorWidget(msg) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [new Color("#2C2C2E"), new Color("#1C1C1E")];
  g.locations = [0, 1];
  w.backgroundGradient = g;
  const t = w.addText("Home Size");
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
  svg.chart.short { height:180px; }
  .wrap { position:relative; }
  .touch { position:absolute; left:0; top:0; right:0; bottom:0; touch-action:pan-y; }
  .note { color:var(--gray); font-size:10.5px; line-height:1.45; margin-top:22px; }
  .regions { display:flex; gap:6px; overflow-x:auto; margin:10px 0 2px; scrollbar-width:none; }
  .regions::-webkit-scrollbar { display:none; }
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
  .legend i.dash { background:none !important; border-top:2px dashed; height:0; }
  .sched { margin-top:14px; border-top:1px solid var(--rule); }
  .sr { padding:7px 0; border-bottom:1px solid var(--rule); font-size:12.5px; line-height:1.4; }
  .sr b { display:block; font-size:13px; }
  .sr span { color:var(--gray); }
  .sr.late b, .sr .late { color:#FF9F0A; }
  .sr .why { display:block; color:#FF9F0A; font-style:italic; }
  .schedHead { display:flex; justify-content:space-between; color:var(--gray); font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; margin-top:16px; }
</style>
</head>
<body>
<div class="ticker">Home Size</div>
<div class="name">New vs existing homes by square feet · Census, HUD, Realtor.com</div>
<div class="hint" id="progress"></div>
<div class="hint loading" id="loading">Loading…</div>
<div class="hint err" id="err" style="display:none"></div>
<div id="blocks" style="display:none">
  <div><div class="schedHead"><span>Release schedule</span><span>latest · next update (Central)</span></div><div class="sched" id="sched"></div></div>
  <div>
    <div class="h2">New homes by size</div>
    <div class="regions" id="newPick"></div>
    <div class="ro" id="ro1"></div>
    <div class="wrap"><svg class="chart" id="c1"></svg><div class="touch" id="t1"></div></div>
    <div id="bk1" style="margin-top:8px"></div>
  </div>
  <div>
    <div class="h2">Existing homes by size</div>
    <div class="regions" id="exPick"></div>
    <div class="ro" id="ro2"></div>
    <div class="wrap"><svg class="chart" id="c2"></svg><div class="touch" id="t2"></div></div>
    <div id="bk2" style="margin-top:8px"></div>
  </div>
  <div>
    <div class="h2">Median size of homes listed for sale</div>
    <div class="ro" id="ro3"></div>
    <div class="wrap"><svg class="chart short" id="c3"></svg><div class="touch" id="t3"></div></div>
  </div>
  <div>
    <div class="h2">New vs existing: share under 2,000 sq ft</div>
    <div class="ro" id="ro4"></div>
    <div class="wrap"><svg class="chart short" id="c4"></svg><div class="touch" id="t4"></div></div>
    <div class="legend" id="lg4"></div>
  </div>
  <div>
    <div class="h2">New vs existing: median size</div>
    <div class="ro" id="ro5"></div>
    <div class="wrap"><svg class="chart short" id="c5"></svg><div class="touch" id="t5"></div></div>
    <div class="legend" id="lg5"></div>
  </div>
  <div class="hint">Hold and slide on a chart to read a year</div>
</div>
<div class="note" id="note"></div>
<script>
var D = __DATA__;
var COLORS = ["#4FA3E0", "#3F9A4F", "#E5C04E", "#E58A4E", "#B456C6"];
var NEWC = "#FFD60A", EXC = "#64A8FF", EXB = "#BF5AF2", LSTC = "#30D5C8", SOLDC = "#FF9F0A";
var state = { nw: 0, ex: 0, cur: {} };
var MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function el(id) { return document.getElementById(id); }
function esc(s) { return String(s).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split('"').join("&quot;"); }
function NW() { return D.newSets[state.nw] || D.newSets[0]; }
function EX() { return D.ahs ? D.ahs.sets[state.ex] || D.ahs.sets[0] : null; }
function sum(a, k0, k1) { var t = 0; for (var k = k0; k < k1; k++) t += a[k]; return t; }
function pct(v) { return (Math.round(v * 10) / 10).toFixed(1) + "%"; }
function p0(v) { return Math.round(v) + "%"; }
function sq(v) { return Math.round(v).toLocaleString("en-US"); }
function signed(v, unit) { var r = Math.round(v); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r) + (unit || ""); }
function niceStep(range, n) { var raw = range / (n || 5), p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function mT(m) { return +m.slice(0, 4) + (+m.slice(5) - 0.5) / 12; }
function mL(m) { return MONTHS[+m.slice(5) - 1] + " " + m.slice(0, 4); }
function aOf(s) { return s && s.approx2k ? "≈" : ""; }

// A chart frame on a year axis (x in years, fractions allowed), y from lo to hi
var RPAD = 70;
function frame(svg, x0, x1, lo, hi, st, fmt, ticks) {
  var r = svg.getBoundingClientRect(), w = Math.max(240, r.width), h = Math.max(120, r.height);
  var L = 44, R = w - RPAD, T = 8, B = h - 22;
  var F = { X: function (t) { return L + (x1 > x0 ? (t - x0) / (x1 - x0) : 0.5) * (R - L); }, Y: function (v) { return B - (v - lo) / (hi - lo) * (B - T); }, L: L, R: R, T: T, B: B, h: h, x0: x0, x1: x1 };
  svg.__geo = F;
  var s = "";
  for (var v = lo; v <= hi + st / 2; v += st) {
    s += '<line x1="' + L + '" x2="' + R + '" y1="' + F.Y(v) + '" y2="' + F.Y(v) + '" stroke="#3A3A3C" stroke-width="0.6"/>';
    s += '<text x="' + (L - 6) + '" y="' + (F.Y(v) + 3.5) + '" fill="#98989F" font-size="10" text-anchor="end">' + fmt(v) + '</text>';
  }
  var span = x1 - x0, every = span > 20 ? 5 : span > 10 ? 2 : 1, lastX = -99;
  for (var y = Math.ceil(x0); y <= Math.floor(x1); y++) {
    if (ticks ? ticks.indexOf(y) < 0 : y % every) continue;
    var x = F.X(y);
    if (x - lastX < 28) continue;
    s += '<text x="' + x.toFixed(1) + '" y="' + (h - 6) + '" fill="#98989F" font-size="10" text-anchor="middle">' + (span > 12 ? "’" + String(y).slice(2) : y) + '</text>';
    lastX = x;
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
  return items.map(function (it) {
    return '<text x="' + (F.R + 7) + '" y="' + (it.y + 4).toFixed(1) + '" font-size="11.5" fill="' + it.c + '"><tspan font-weight="700">' + it.v + '</tspan>' +
      (it.t ? '<tspan dx="4" font-size="10.5" fill-opacity="0.85">' + it.t + '</tspan>' : '') + '</text>';
  }).join("");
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
function dots(F, xs, ys, color, r) {
  var s = "";
  for (var i = 0; i < xs.length; i++) if (ys[i] != null) s += '<circle cx="' + F.X(xs[i]).toFixed(1) + '" cy="' + F.Y(ys[i]).toFixed(1) + '" r="' + r + '" fill="' + color + '"/>';
  return s;
}
// the point being read on a chart: under the finger, else the newest
function pick(id, xs) {
  var t = state.cur[id];
  if (t == null || !xs.length) return xs.length - 1;
  var best = 0;
  for (var i = 1; i < xs.length; i++) if (Math.abs(xs[i] - t) < Math.abs(xs[best] - t)) best = i;
  return best;
}
function range(vals, step, floor0) {
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  var st = step || niceStep((hi - lo) || 1, 4);
  lo = floor0 ? 0 : Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; if (hi <= lo) hi = lo + st;
  return { lo: lo, hi: hi, st: st };
}

// 1. New homes: stacked shares by year
function drawNew() {
  var s = NW(), svg = el("c1");
  var F = frame(svg, s.years[0], s.years[s.years.length - 1], 0, 100, 20, function (v) { return v + "%"; }), out = F.head;
  for (var k = 4; k >= 0; k--) {
    var d = "";
    for (var i = 0; i < s.years.length; i++) d += (i ? "L" : "M") + F.X(s.years[i]).toFixed(1) + "," + F.Y(Math.min(100, sum(s.b[i], 0, k + 1))).toFixed(1);
    for (var j = s.years.length - 1; j >= 0; j--) d += "L" + F.X(s.years[j]).toFixed(1) + "," + F.Y(sum(s.b[j], 0, k)).toFixed(1);
    out += '<path d="' + d + 'Z" fill="' + COLORS[k] + '"/>';
  }
  var i0 = pick("c1", s.years), b = s.b[i0], items = [];
  for (var k2 = 0; k2 < 5; k2++) items.push({ y: F.Y(sum(b, 0, k2) + b[k2] / 2), v: p0(b[k2]), t: "", c: COLORS[k2] });
  svg.innerHTML = out + cursorAt(F, state.cur.c1 != null ? s.years[i0] : null) + sideLabels(F, items);
  var back = s.years.indexOf(s.years[i0] - 10);
  el("ro1").innerHTML = esc(s.name) + " in " + s.years[i0] + " <span>· " + aOf(s) + p0(s.u2[i0]) + " under 2,000 sq ft · median " + aOf({ approx2k: true }) + sq(s.med[i0]) + " sq ft</span>";
  el("bk1").innerHTML = rows(s.labels, b, back >= 0 ? s.b[back] : null, back >= 0 ? " pts vs " + s.years[back] : "");
}
function rows(labels, b, was, vs) {
  var h = "";
  for (var k = 4; k >= 0; k--) h += '<div class="bk"><span><i style="background:' + COLORS[k] + '"></i>' + esc(labels[k]) + ' sq ft</span><b>' + pct(b[k]) + '</b><span class="c">' + (was ? signed(b[k] - was[k], vs) : "") + '</span></div>';
  return h;
}
// 2. Existing homes: stacked bars at each survey year
function drawEx() {
  var s = EX(), svg = el("c2");
  if (!s) { svg.innerHTML = ""; el("ro2").textContent = "No American Housing Survey data yet"; el("bk2").innerHTML = ""; return; }
  var F = frame(svg, s.years[0] - 1, s.years[s.years.length - 1] + 1, 0, 100, 20, function (v) { return v + "%"; }, s.years), out = F.head;
  var bw = Math.min(34, (F.R - F.L) / (s.years.length + 1) * 0.6);
  var i0 = pick("c2", s.years);
  for (var i = 0; i < s.years.length; i++) {
    var x = F.X(s.years[i]) - bw / 2;
    for (var k = 0; k < 5; k++) {
      var y1 = F.Y(sum(s.b[i], 0, k + 1)), y0 = F.Y(sum(s.b[i], 0, k));
      out += '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, y0 - y1).toFixed(1) + '" fill="' + COLORS[k] + '"' + (i === i0 ? '' : ' fill-opacity="0.75"') + '/>';
    }
  }
  var b = s.b[i0], items = [];
  for (var k2 = 0; k2 < 5; k2++) items.push({ y: F.Y(sum(b, 0, k2) + b[k2] / 2), v: p0(b[k2]), t: "", c: COLORS[k2] });
  svg.innerHTML = out + sideLabels(F, items);
  el("ro2").innerHTML = esc(s.name) + " in " + s.years[i0] + " <span>· " + p0(s.u2[i0]) + " under 2,000 sq ft · median ≈" + sq(s.med[i0]) + " sq ft · " + (s.n[i0] || 0).toLocaleString("en-US") + " homes in the sample</span>";
  el("bk2").innerHTML = rows(s.labels, b, i0 > 0 ? s.b[0] : null, i0 > 0 ? " pts vs " + s.years[0] : "");
}
// 3. Listings: Realtor.com's median listing size
function drawRdc() {
  var svg = el("c3");
  if (!D.rdc) { svg.innerHTML = ""; el("ro3").textContent = "No Realtor.com data yet"; return; }
  var xs = D.rdc.months.map(mT), ys = D.rdc.med, R = range(ys, 50);
  var F = frame(svg, xs[0], xs[xs.length - 1], R.lo, R.hi, R.st, function (v) { return sq(v); });
  var i0 = pick("c3", xs);
  svg.innerHTML = F.head + path(F, xs, ys, LSTC, 2.2) + cursorAt(F, state.cur.c3 != null ? xs[i0] : null) + sideLabels(F, [{ y: F.Y(ys[i0]), v: sq(ys[i0]), t: "sq ft", c: LSTC }]);
  var ya = i0 >= 12 ? ys[i0 - 12] : null;
  el("ro3").innerHTML = mL(D.rdc.months[i0]) + ": " + sq(ys[i0]) + " sq ft <span>" + (ya != null ? "· " + signed(ys[i0] - ya, " sq ft y/y") : "") + " · all listings, new and existing</span>";
}
// 4 and 5. The overlays: every series on one year axis
function overlay(id, field, fmt, step, title) {
  var svg = el(id), lines = [], x0 = 1e9, x1 = -1e9, vals = [];
  D.newSets.forEach(function (s, k) {
    var c = s.key === "sold" ? SOLDC : k === state.nw ? NEWC : "#B38600";
    if (s.key !== "sold" && k !== state.nw && D.newSets.length > 2) return;
    lines.push({ name: "New: " + s.name.toLowerCase() + (s.approx2k && field === "u2" ? " (≈)" : ""), xs: s.years, ys: s[field], c: c, w: 2.2, dash: s.approx2k ? "4 3" : null, dot: false });
  });
  if (D.ahs) D.ahs.sets.forEach(function (s, k) { lines.push({ name: "Existing: " + s.name.toLowerCase(), xs: s.years, ys: s[field], c: k ? EXB : EXC, w: 2, dash: null, dot: true }); });
  if (field === "med" && D.rdc) lines.push({ name: "Listed for sale (Realtor.com)", xs: D.rdc.months.map(mT), ys: D.rdc.med, c: LSTC, w: 1.8, dash: null, dot: false });
  lines.forEach(function (l) { x0 = Math.min(x0, l.xs[0]); x1 = Math.max(x1, l.xs[l.xs.length - 1]); l.ys.forEach(function (v) { if (v != null) vals.push(v); }); });
  if (!lines.length) { svg.innerHTML = ""; return; }
  var R = range(vals, step), F = frame(svg, Math.floor(x0), Math.ceil(x1), R.lo, R.hi, R.st, fmt), out = F.head, items = [];
  var t = state.cur[id];
  lines.forEach(function (l) {
    out += path(F, l.xs, l.ys, l.c, l.w, l.dash) + (l.dot ? dots(F, l.xs, l.ys, l.c, 3) : "");
    var i = pick(id, l.xs);
    if (t != null && Math.abs(l.xs[i] - t) > 1.6) return;
    items.push({ y: F.Y(l.ys[i]), v: fmt(l.ys[i]), t: "’" + String(Math.floor(l.xs[i])).slice(2), c: l.c });
  });
  svg.innerHTML = out + cursorAt(F, t) + sideLabels(F, items);
  return lines;
}
function legend(id, lines) {
  el(id).innerHTML = (lines || []).map(function (l) { return '<span><i class="' + (l.dash ? "dash" : "") + '" style="background:' + l.c + ';border-color:' + l.c + '"></i>' + esc(l.name) + '</span>'; }).join("");
}
function drawOverlays() {
  var l4 = overlay("c4", "u2", function (v) { return Math.round(v) + "%"; }, 10);
  legend("lg4", l4);
  var l5 = overlay("c5", "med", function (v) { return sq(v); }, null);
  legend("lg5", l5);
  var s = NW(), e = D.ahs && D.ahs.sets[0];
  el("ro4").innerHTML = e ? "New " + esc(s.name.toLowerCase()) + " " + s.years[s.years.length - 1] + ": " + aOf(s) + p0(s.u2[s.u2.length - 1]) + " <span>·</span> existing " + e.years[e.years.length - 1] + ": " + p0(e.u2[e.u2.length - 1]) : "";
  el("ro5").innerHTML = "Median, sq ft <span>· new and survey medians are read off the size buckets (≈)</span>";
}
function renderSched() {
  el("sched").innerHTML = (D.sched || []).map(function (r) {
    return '<div class="sr' + (r.late ? ' late' : '') + '"><b>' + esc(r.name) + '</b><span>Latest: ' + esc(r.latest) + " · Next: " + esc(r.next) + (r.every ? " (" + esc(r.every) + ")" : "") + "</span>" +
      (r.late ? '<span class="why">' + r.lateBy + " days late · was due " + esc(r.due) + " · " + esc(r.why) + "</span>" : "") + "</div>";
  }).join("");
}
function renderPickers() {
  el("newPick").innerHTML = D.newSets.map(function (s, k) { return '<button data-k="' + k + '"' + (k === state.nw ? ' class="on"' : '') + '>' + esc(s.name) + '</button>'; }).join("");
  el("exPick").innerHTML = D.ahs ? D.ahs.sets.map(function (s, k) { return '<button data-k="' + k + '"' + (k === state.ex ? ' class="on"' : '') + '>' + esc(s.name) + '</button>'; }).join("") : "";
}
function renderCharts() { drawNew(); drawEx(); drawRdc(); drawOverlays(); }
function renderAll() {
  renderSched(); renderPickers(); renderCharts();
  var pub = D.newSets.some(function (s) { return s.approx2k; });
  el("note").textContent = "New homes: U.S. Census Bureau Survey of Construction. Started and completed come from Census’s public-use microdata (every new single-family home in the survey, weighted), " +
    "put in the same size buckets as the American Housing Survey so new and existing line up; Sold comes from Census’s published Characteristics of New Housing table, whose buckets split at 1,400, 1,800, 2,400 and 3,000 sq ft" +
    (pub ? ", so its share under 2,000 sq ft is estimated (≈) by splitting the 1,800–2,399 bucket evenly" : "") + ". " +
    "Existing homes: American Housing Survey (Census for HUD), national public-use files, every other year: all single-family homes (detached and attached, occupied or vacant), and owner-occupied homes whose owners moved in during the survey year or the 2 years before, in homes built at least 3 years earlier (a stand-in for existing-home sales). Homes that didn’t report a size are left out. " +
    "Listings: Realtor.com’s national median square feet of active listings, monthly (new and existing homes together). " +
    "Medians marked ≈ are read off the size buckets (straight line inside the bucket the middle falls in). " +
    "A GitHub job reads every source daily and posts the summary this widget downloads" + (D.built ? " (last built " + D.builtCT + ")" : "") + ".";
  el("progress").textContent = D.progress || "";
  el("progress").style.color = /couldn|unreachable|cached|took/i.test(D.progress || "") ? "#FF9F0A" : "";
}

// One finger holds and slides to read a year; a vertical swipe still scrolls
var held = null;
function readAt(id, e) {
  var svg = el(id), F = svg.__geo, r = svg.getBoundingClientRect();
  if (!F) return;
  var f = Math.max(0, Math.min(1, (e.clientX - r.left - F.L) / (F.R - F.L)));
  state.cur[id] = F.x0 + f * (F.x1 - F.x0);
  if (id === "c1") drawNew(); else if (id === "c2") drawEx(); else if (id === "c3") drawRdc(); else drawOverlays();
}
["1", "2", "3", "4", "5"].forEach(function (k) {
  var layer = el("t" + k), id = "c" + k;
  layer.addEventListener("pointerdown", function (e) { held = id; readAt(id, e); });
  layer.addEventListener("pointermove", function (e) { if (held === id) readAt(id, e); });
  function up() { if (held === id) { held = null; state.cur[id] = null; renderCharts(); } }
  layer.addEventListener("pointerup", up);
  layer.addEventListener("pointercancel", up);
  layer.addEventListener("pointerleave", up);
});
document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
el("newPick").addEventListener("click", function (e) { var t = e.target; if (!t || t.getAttribute("data-k") == null) return; state.nw = +t.getAttribute("data-k"); renderPickers(); renderCharts(); });
el("exPick").addEventListener("click", function (e) { var t = e.target; if (!t || t.getAttribute("data-k") == null) return; state.ex = +t.getAttribute("data-k"); renderPickers(); renderCharts(); });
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
  var keepNew = D && D.newSets && D.newSets[state.nw] ? D.newSets[state.nw].key : null;
  D = n; window.__wantData = false;
  state.nw = 0;
  if (keepNew) D.newSets.forEach(function (s, k) { if (s.key === keepNew) state.nw = k; });
  if (D.ahs && state.ex >= D.ahs.sets.length) state.ex = 0;
  state.cur = {};
  safeRender();
};
function lastYearOf() { var s = NW(); return s ? String(s.years[s.years.length - 1]) : ""; }
window.shareInfo = function () { return { title: "Home Size", name: NW() ? NW().name : "", asOf: lastYearOf() }; };

// Share as PDF: three 16:9 slides. 1) new homes by size; 2) existing homes by size and the
// median listing; 3) new vs existing, share under 2,000 sq ft and median size, side by side.
// Each has a headline that states the point, the chart large, and a dark source banner.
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
  var PC = [[52, 128, 196], [50, 128, 62], [196, 152, 30], [214, 118, 60], [146, 62, 170]];
  var CN = [179, 134, 0], CNL = [214, 190, 120], CE = [10, 98, 208], CB = [142, 59, 184], CL = [18, 150, 140], CS = [194, 106, 0];
  function font(bold, size, c) { doc.setFont(FACE, bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(c[0], c[1], c[2]); }
  var pages = 3;
  function headline(text) {
    var size = 21, lines;
    do { font(true, size, INK); lines = doc.splitTextToSize(A(text), W - 72); size -= 1; } while (lines.length > 1 && size > 15);
    doc.text(lines.map(A), 36, 42);
    return 42 + (lines.length - 1) * (size + 4);
  }
  function titles(top, title, sub, cx) {
    font(true, 11.5, INK); doc.text(A(title), cx, top + 30, { align: "center" });
    font(false, 9.5, GRY); doc.text(A(sub), cx, top + 43, { align: "center" });
  }
  function frameP(top, L, R, x0, x1, lo, hi, st, fmt, bot, ticks) {
    var F = { L: L, R: R, T: top + 58, B: bot || H - 92 };
    F.X = function (t) { return F.L + (x1 > x0 ? (t - x0) / (x1 - x0) : 0.5) * (F.R - F.L); };
    F.Y = function (v) { return F.B - (v - lo) / (hi - lo) * (F.B - F.T); };
    doc.setLineWidth(0.5);
    for (var v = lo; v <= hi + st / 2; v += st) {
      doc.setDrawColor(RULE[0], RULE[1], RULE[2]); doc.line(F.L, F.Y(v), F.R, F.Y(v));
      font(false, 8.5, GRY); doc.text(fmt(v), F.L - 6, F.Y(v) + 3, { align: "right" });
    }
    doc.setDrawColor(150, 150, 155); doc.line(F.L, F.B, F.R, F.B);
    var span = x1 - x0, every = span > 20 ? 5 : span > 10 ? 2 : 1, lastX = -99;
    for (var y = Math.ceil(x0); y <= Math.floor(x1); y++) {
      if (ticks ? ticks.indexOf(y) < 0 : y % every) continue;
      var x = F.X(y);
      if (x - lastX < 30) continue;
      doc.setDrawColor(150, 150, 155); doc.line(x, F.B, x, F.B + 3);
      font(false, 8.5, GRY); doc.text(String(y), x, F.B + 13, { align: "center" }); lastX = x;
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
  function lineP(F, xs, ys, c, w, dash) {
    doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(w); if (doc.setLineJoin) doc.setLineJoin("round");
    if (dash && doc.setLineDashPattern) doc.setLineDashPattern([4, 3], 0);
    var px = null, py = null;
    for (var i = 0; i < xs.length; i++) {
      if (ys[i] == null) continue;
      var x = F.X(xs[i]), y = F.Y(ys[i]);
      if (px !== null) doc.line(px, py, x, y);
      px = x; py = y;
    }
    if (dash && doc.setLineDashPattern) doc.setLineDashPattern([], 0);
  }
  function dotsP(F, xs, ys, c) { doc.setFillColor(c[0], c[1], c[2]); for (var i = 0; i < xs.length; i++) if (ys[i] != null) doc.circle(F.X(xs[i]), F.Y(ys[i]), 2.4, "F"); }
  function endLabels(F, items, dx) {
    items.sort(function (p, q) { return p.y - q.y; });
    for (var k = 1; k < items.length; k++) if (items[k].y - items[k - 1].y < 13) items[k].y = items[k - 1].y + 13;
    var ov = items.length ? items[items.length - 1].y - F.B : 0;
    if (ov > 0) items.forEach(function (it) { it.y -= ov; });
    items.forEach(function (it) {
      font(true, 10, it.c); doc.text(A(it.t), F.R + (dx || 8), it.y + 3.5);
      if (it.r) { var tw = doc.getTextWidth(it.t); font(false, 9, it.c); doc.text(it.r, F.R + (dx || 8) + tw + 4, it.y + 3.5); }
    });
  }
  function legendP(F, items, cx) {
    var y = F.B + 30, total = 0;
    font(false, 9, INK);
    items.forEach(function (it) { it.w = doc.getTextWidth(it.t); total += (it.box ? 14 : 22) + it.w + 18; });
    var x = cx - (total - 18) / 2;
    items.forEach(function (it) {
      if (it.box) { doc.setFillColor(it.c[0], it.c[1], it.c[2]); doc.rect(x, y - 7.5, 9, 9, "F"); x += 14; }
      else {
        doc.setLineWidth(it.lw || 2); doc.setDrawColor(it.c[0], it.c[1], it.c[2]);
        if (it.dash && doc.setLineDashPattern) doc.setLineDashPattern([3, 2], 0);
        doc.line(x, y - 3, x + 16, y - 3);
        if (it.dash && doc.setLineDashPattern) doc.setLineDashPattern([], 0);
        x += 22;
      }
      font(false, 9, INK); doc.text(it.t, x, y); x += it.w + 18;
    });
  }
  function banner(page, src, through) {
    var bh = 44, by = H - bh;
    doc.setFillColor(28, 28, 30); doc.rect(0, by, W, bh, "F");
    doc.setFillColor(201, 162, 39); doc.rect(W - 176, by + 6, 2, bh - 12, "F");
    font(false, 7.2, [235, 235, 240]);
    doc.text(doc.splitTextToSize(A(src), W - 176 - 40 - 130), 28, by + 13);
    font(false, 7.5, [200, 200, 205]);
    doc.text("Data through " + through, W - 188, by + 20, { align: "right" });
    doc.text(page + " of " + pages, W - 188, by + 31, { align: "right" });
    font(true, 12.5, [255, 255, 255]);
    doc.text("Home", W - 162, by + 20);
    doc.text("Size", W - 162, by + 34);
  }
  function A(t) { return String(t).split("≈").join("~"); }
  function cap(t) { return t.replace(/(^|[ (])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  var SRC_NEW = "Source: U.S. Census Bureau, Survey of Construction: new single-family homes. Started and completed from Census public-use microdata (weighted); sold from Census Characteristics of New Housing (published buckets; share under 2,000 sq ft estimated).";
  var SRC_EX = "Source: American Housing Survey (U.S. Census Bureau for HUD), national public-use files: single-family homes; recent buyers = owners who moved in within the survey year or 2 years before, homes built 3+ years earlier. Listings: Realtor.com national median square feet of active listings.";

  // ---- 1. New homes by size ----
  var s = NW(), n = s.years.length, lb = s.b[n - 1], y0 = s.years[0], y1 = s.years[n - 1];
  var k10 = s.years.indexOf(y1 - 10);
  var small = s.labels === undefined ? "" : s.labels[0];
  var u2now = s.u2[n - 1], u2was = k10 >= 0 ? s.u2[k10] : null;
  var top = headline(aOf(s) + p0(u2now) + " of New Homes " + cap(s.name) + " in " + y1 + " Were Under 2,000 Sq Ft" + (u2was != null ? ", " + (Math.round(u2now) > Math.round(u2was) ? "Up" : Math.round(u2now) < Math.round(u2was) ? "Down" : "Same as") + " from " + aOf(s) + p0(u2was) + " in " + (y1 - 10) : ""));
  titles(top, "New Single-Family Homes " + cap(s.name) + ", by Size", "Yearly, share of homes by square feet · " + y0 + " to " + y1, W / 2);
  var F = frameP(top, 70, W - 156, y0, y1, 0, 100, 10, function (v) { return v + "%"; }, H - 70);
  for (var k = 4; k >= 0; k--) {
    var pts = [];
    for (var i = 0; i < n; i++) pts.push([F.X(s.years[i]), F.Y(Math.min(100, sum(s.b[i], 0, k + 1)))]);
    for (var j = n - 1; j >= 0; j--) pts.push([F.X(s.years[j]), F.Y(sum(s.b[j], 0, k))]);
    poly(pts, PC[k]);
  }
  var ends = [];
  for (var k2 = 0; k2 < 5; k2++) ends.push({ y: F.Y(sum(lb, 0, k2) + lb[k2] / 2), t: p0(lb[k2]), r: s.labels[k2], c: PC[k2] });
  endLabels(F, ends, 8);
  banner(1, SRC_NEW, String(y1));

  // ---- 2. Existing homes by size, and the median listing ----
  doc.addPage([W, H], "landscape");
  var e = D.ahs && D.ahs.sets[0], halves = [{ L: 62, R: W / 2 - 70 }, { L: W / 2 + 46, R: W - 70 }];
  var r = D.rdc, rn = r ? r.med.length : 0;
  top = headline((e ? p0(e.u2[e.u2.length - 1]) + " of Existing Single-Family Homes Were Under 2,000 Sq Ft in " + e.years[e.years.length - 1] : "Existing Homes by Size") +
    (r ? "; the Median Listing Is " + sq(r.med[rn - 1]) + " Sq Ft" : ""));
  if (e) {
    var cxL = (halves[0].L + halves[0].R) / 2, ne = e.years.length;
    titles(top, "Existing Single-Family Homes, by Size", "American Housing Survey, every 2 years · " + e.years[0] + " to " + e.years[ne - 1], cxL);
    var FL = frameP(top, halves[0].L, halves[0].R, e.years[0] - 1, e.years[ne - 1] + 1, 0, 100, 20, function (v) { return v + "%"; }, null, e.years);
    var bw = Math.min(30, (FL.R - FL.L) / (ne + 1) * 0.6);
    for (var i2 = 0; i2 < ne; i2++) for (var k3 = 0; k3 < 5; k3++) {
      var ya = FL.Y(sum(e.b[i2], 0, k3 + 1)), yb = FL.Y(sum(e.b[i2], 0, k3));
      doc.setFillColor(PC[k3][0], PC[k3][1], PC[k3][2]); doc.rect(FL.X(e.years[i2]) - bw / 2, ya, bw, Math.max(0, yb - ya), "F");
    }
    var le = e.b[ne - 1], el2 = [];
    for (var k4 = 0; k4 < 5; k4++) el2.push({ y: FL.Y(sum(le, 0, k4) + le[k4] / 2), t: p0(le[k4]), c: PC[k4] });
    endLabels(FL, el2, 6);
    legendP(FL, e.labels.map(function (l, k) { return { t: l, c: PC[k], box: true }; }), cxL);
  }
  if (r) {
    var cxR = (halves[1].L + halves[1].R) / 2, xs = r.months.map(mT);
    var RR = range(r.med, 50);
    titles(top, "Median Size of Homes Listed for Sale", "Realtor.com, monthly, sq ft · " + mL(r.months[0]) + " to " + mL(r.months[rn - 1]), cxR);
    var FR = frameP(top, halves[1].L, halves[1].R, xs[0], xs[rn - 1], RR.lo, RR.hi, RR.st, function (v) { return sq(v); });
    lineP(FR, xs, r.med, CL, 2.2);
    endLabels(FR, [{ y: FR.Y(r.med[rn - 1]), t: sq(r.med[rn - 1]), c: CL }], 6);
  }
  banner(2, SRC_EX, r ? mL(r.months[rn - 1]) : e ? String(e.years[e.years.length - 1]) : "");

  // ---- 3. New vs existing ----
  doc.addPage([W, H], "landscape");
  var cmp = D.newSets.slice().sort(function (p, q) { return q.years[q.years.length - 1] - p.years[p.years.length - 1] || (p.key === "completed" ? -1 : 1); })[0] || s;
  var cy = cmp.years[cmp.years.length - 1], cm = cmp.med[cmp.med.length - 1], em = e ? e.med[e.med.length - 1] : null, lm = r ? r.med[rn - 1] : null;
  var gap = lm != null ? cm - lm : em != null ? cm - em : null;
  top = headline(gap != null ? "New Homes " + cap(cmp.name) + " in " + cy + " Ran About " + sq(Math.round(Math.abs(gap) / 10) * 10) + " Sq Ft " + (gap >= 0 ? "Larger" : "Smaller") + " at the Median Than " + (lm != null ? "Homes Listed for Sale" : "Existing Homes") + " (~" + sq(cm) + " vs " + sq(lm != null ? lm : em) + ")" : "New vs Existing Homes by Size");
  function lines(field) {
    var L = [];
    D.newSets.forEach(function (x) { L.push({ t: "New: " + x.name.toLowerCase(), xs: x.years, ys: x[field], c: x.key === "sold" ? CS : x === s ? CN : CNL, w: 2, dash: x.approx2k && field === "u2", dot: false }); });
    if (D.ahs) D.ahs.sets.forEach(function (x, k) { L.push({ t: "Existing: " + x.name.toLowerCase(), xs: x.years, ys: x[field], c: k ? CB : CE, w: 2, dot: true }); });
    if (field === "med" && r) L.push({ t: "Listed (Realtor.com)", xs: r.months.map(mT), ys: r.med, c: CL, w: 1.6, dot: false });
    return L;
  }
  [["u2", "Share Under 2,000 Sq Ft", "Yearly and survey years, % of homes", function (v) { return Math.round(v) + "%"; }, 10],
   ["med", "Median Size", "Sq ft · new and survey medians read off the size buckets (≈)", function (v) { return sq(v); }, null]].forEach(function (spec, hk) {
    var L = lines(spec[0]), vals = [], x0 = 1e9, x1 = -1e9;
    L.forEach(function (l) { x0 = Math.min(x0, l.xs[0]); x1 = Math.max(x1, l.xs[l.xs.length - 1]); l.ys.forEach(function (v) { if (v != null) vals.push(v); }); });
    if (!vals.length) return;
    var RG = range(vals, spec[4]), hv = halves[hk], cx = (hv.L + hv.R) / 2;
    titles(top, spec[1], spec[2], cx);
    var FF = frameP(top, hv.L, hv.R, Math.floor(x0), Math.ceil(x1), RG.lo, RG.hi, RG.st, spec[3], H - 104);
    var items = [];
    L.forEach(function (l) {
      lineP(FF, l.xs, l.ys, l.c, l.w, l.dash);
      if (l.dot) dotsP(FF, l.xs, l.ys, l.c);
      var last = l.ys.length - 1;
      items.push({ y: FF.Y(l.ys[last]), t: spec[3](l.ys[last]), c: l.c });
    });
    endLabels(FF, items, 6);
    var lg = L.map(function (l) { return { t: l.t, c: l.c, lw: l.w, dash: l.dash }; });
    // two legend rows when they don't fit
    var mid = Math.ceil(lg.length / 2);
    legendP({ B: FF.B - 6 }, lg.slice(0, mid), cx);
    legendP({ B: FF.B + 7 }, lg.slice(mid), cx);
  });
  banner(3, "Sources: U.S. Census Bureau Survey of Construction (new homes); American Housing Survey, Census for HUD (existing homes); Realtor.com (listings). Shares under 2,000 sq ft for sold homes and all medians except listings are estimated from size buckets.", String(y1));
  return doc;
};

if (D) window.update(D); else window.__wantData = true;
</script>
__SHARE__
</body>
</html>`;

function progressOf(s, loading) {
  const bits = [];
  if (s.fetchError) bits.push(`GitHub's copy couldn't be checked (${s.fetchError}); showing the saved numbers.`);
  if (loading) bits.push("Checking GitHub for newer numbers…");
  return bits.join(" ");
}
function pagePayload(s, progress) {
  const M = shape(s.raw);
  return { ...M, builtCT: ct(Date.parse(M.built), true), progress };
}
async function openFullScreen(s, loading) {
  const wv = updWV(new WebView());
  await wv.loadHTML(...updArgs(PAGE_HTML.replace("__DATA__", () => "null").replace("__SHARE__", () => "<script>" + SHARE_PAGE_JS + "</script>")));
  let json = JSON.stringify(pagePayload(s, progressOf(s, loading)));
  const push = async () => { try { await wv.evaluateJavaScript(`window.update(${json})`); } catch (e) {} };
  const ask = async (expr) => { try { return await wv.evaluateJavaScript(expr); } catch (e) { return null; } };
  await presentWithSharing(wv, async (isOpen) => {
    await sleep(250);
    for (let i = 0; i < 8 && isOpen(); i++) {
      await push();
      await sleep(400);
      if ((await ask("window.__rendered === true")) === true) break;
    }
    let checked = !loading;
    const t0 = Date.now();
    while (isOpen()) {
      await sleep(700);
      if (!isOpen()) break;
      if ((await ask("window.__wantData === true")) === true) await push();
      if (!checked && Date.now() - t0 > 1200) {
        checked = true;
        const fresh = await refreshWithin(30, true);
        json = JSON.stringify(pagePayload(fresh, progressOf(fresh, false)));
        if (isOpen()) await push();
      }
    }
  });
}

// ---------- Run ----------
if (config.runsInWidget || PREVIEW_WIDGET_IN_APP) {
  let widget;
  try {
    const s = await refreshWithin(WIDGET_BUDGET_S, false);
    widget = finishWidget(smallImage(s, shape(s.raw)));
  } catch (e) {
    widget = errorWidget(`Open the script in Scriptable once to load the numbers. (${e.message || e})`);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentSmall();
} else {
  try {
    const saved = readStore();
    await openFullScreen(saved && saved.raw.built >= BUILTIN.built ? saved : { raw: BUILTIN }, true);
  } catch (e) {
    const a = new Alert();
    a.title = "Couldn't open Home Size";
    a.message = String(e.message || e);
    a.addAction("OK");
    await a.present();
  }
}
Script.complete();
