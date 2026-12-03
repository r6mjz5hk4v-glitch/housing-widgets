// One-time probe (branch probe-hoam only): where does the Atlanta Fed HOAM page get its
// "Cost Breakdown" numbers? Opens the page, clicks around, and logs every data request.
const fs = require("fs");
const { chromium } = require("playwright");
const URL0 = "https://www.atlantafed.org/research-and-data/data/home-ownership-affordability-monitor";
const out = [];
const log = (s) => { out.push(s); console.log(s); };
const reqs = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" });
  const page = await ctx.newPage();
  let phase = "load";
  page.on("response", async (res) => {
    const rq = res.request(), t = rq.resourceType();
    if (/image|font|stylesheet|media/.test(t)) return;
    const ct = (res.headers()["content-type"] || "").split(";")[0];
    const r = { phase, t, m: rq.method(), s: res.status(), ct, url: rq.url(), post: (rq.postData() || "").slice(0, 300), len: null, peek: "" };
    try {
      if (/json|csv|text\/plain|xml|javascript/.test(ct) || /xhr|fetch/.test(t)) {
        const b = await res.body(); r.len = b.length;
        if (!/javascript/.test(ct)) r.peek = b.toString("utf8", 0, 600).replace(/\s+/g, " ");
        // scripts: note any data URLs they mention
        if (/javascript/.test(ct)) {
          const s = b.toString("utf8");
          const hits = s.match(/["'`](https?:)?\/\/?[^"'`\s]*?(json|csv|xlsx|api|hoam|HOAM|cost|Cost)[^"'`\s]*["'`]/g) || [];
          if (hits.length) r.peek = "mentions: " + Array.from(new Set(hits)).slice(0, 25).join(" ");
        }
      }
    } catch (e) {}
    reqs.push(r);
  });
  await page.goto(URL0, { waitUntil: "networkidle", timeout: 90000 }).catch((e) => log("goto: " + e.message));
  await sleep(4000);
  log("## Page");
  log("title: " + (await page.title()));
  log("frames: " + page.frames().map((f) => f.url()).join(" | "));
  const scripts = await page.evaluate(() => Array.from(document.scripts).map((s) => s.src || "(inline " + s.textContent.length + " chars)"));
  log("scripts: " + scripts.join(" | "));
  const els = await page.evaluate(() => Array.from(document.querySelectorAll("iframe,embed,object,[data-src],[data-url],[data-json],tableau-viz,canvas,svg")).slice(0, 40).map((e) => e.tagName + " " + ["src", "data-src", "data-url", "data-json", "id", "class"].map((a) => e.getAttribute(a) ? a + "=" + String(e.getAttribute(a)).slice(0, 160) : "").filter(Boolean).join(" ")));
  log("embeds: " + els.join(" | "));
  // inline scripts that mention data
  const inl = await page.evaluate(() => Array.from(document.scripts).filter((s) => !s.src && /json|csv|xlsx|api|hoam|cost/i.test(s.textContent)).map((s) => s.textContent.slice(0, 800).replace(/\s+/g, " ")));
  log("inline scripts mentioning data: " + (inl.length ? "\n" + inl.join("\n---\n") : "none"));
  // click tabs: in every frame, any element whose text is one of these
  const labels = ["National View", "Cost Breakdown", "Metro View", "Cost Breakdown", "County View", "Cost Breakdown"];
  for (const lab of labels) {
    phase = "click " + lab;
    let clicked = 0;
    for (const f of page.frames()) {
      try {
        const loc = f.getByText(lab, { exact: true });
        const n = await loc.count();
        for (let i = 0; i < n && clicked < 3; i++) { if (await loc.nth(i).isVisible()) { await loc.nth(i).click({ timeout: 5000 }).then(() => clicked++).catch(() => {}); } }
      } catch (e) {}
    }
    log("clicked '" + lab + "': " + clicked);
    await sleep(5000);
  }
  await page.screenshot({ path: "out/hoam.png", fullPage: false }).catch(() => {});
  const txt = await page.evaluate(() => document.body.innerText.slice(0, 3000));
  log("\n## Visible text (first 3000 chars)\n" + txt.replace(/\n{2,}/g, "\n"));
  log("\n## Requests (no images/fonts/css), " + reqs.length);
  for (const r of reqs) log(["- [" + r.phase + "]", r.t, r.m, r.s, r.ct, r.len == null ? "" : r.len + "B", r.url.slice(0, 300), r.post ? "POST:" + r.post : "", r.peek ? "\n    " + r.peek.slice(0, 600) : ""].filter(Boolean).join(" "));
  fs.writeFileSync("out/page.md", out.join("\n"));
  await browser.close();
})().catch((e) => { log("probe failed: " + e.stack); fs.writeFileSync("out/page.md", out.join("\n")); });
