// Run Affordability Gap in the app against the live internet and report the cost pieces it saved.
const fs = require("fs");
const r = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const st = r.store && r.store["affordability-gap-v1.json"];
const L = [];
L.push("status " + r.status + " · presented " + r.presented + " · pdf " + JSON.stringify(r.pdf) + " · requests " + r.requests);
L.push("pageErrors " + JSON.stringify(r.pageErrors || []));
L.push("httpErrors " + JSON.stringify((r.httpErrors || []).slice(0, 10)));
L.push("fetchErrors " + JSON.stringify((r.fetchErrors || []).slice(0, 10)));
if (!st) L.push("no store"); else {
  L.push("usModified " + st.usModified + " · costError " + st.costError + " · costTriedAt " + st.costTriedAt);
  const c = st.uscost;
  if (c) {
    const n = c.months.length, row = (i) => [c.months[i], c.pi[i], c.tax[i], c.ins[i], c.pmi[i], c.tot[i]].join(" | ");
    L.push("uscost: " + n + " months, forModified " + c.forModified + ", readAt " + new Date(c.readAt).toISOString());
    L.push("```\n" + [0, 1, n - 13, n - 2, n - 1].map(row).join("\n") + "\n```");
  }
}
L.push("logs:\n" + (r.logs || []).join("\n"));
fs.writeFileSync("out/tableau.md", L.join("\n"));
console.log(L.join("\n"));
