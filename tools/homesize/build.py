#!/usr/bin/env python3
"""Home sizes over time, new vs existing, for the Home Size widget.

Reads four public sources, works out how many homes fall in each size bucket, and writes
one small JSON file the phone downloads (from the repo's "data" branch):

1. Census Survey of Construction public-use microdata (SOC PUF): every new single-family
   home in the survey, with its square feet, start and completion dates and a weight. From
   it: new homes STARTED and COMPLETED each year, by size bucket (weighted).
2. Census Characteristics of New Housing, the published table of new homes completed by
   square feet (the official numbers; used to check the microdata totals).
3. American Housing Survey public-use files (AHS PUF, every other year): every existing home
   in the sample with its size category. From it: all single-family homes, existing homes
   bought by recent movers (a stand-in for existing-home sales), and vacant homes for sale.
4. Realtor.com's national inventory history: the median size of homes listed, each month.

Each file is read only when it changed (the results are kept in --cache). Everything the
script saw (columns, codes, counts) also goes in --probe, so a source that changes its
layout can be fixed from the run's output. Nothing is guessed: a file without the columns
it needs is reported, not counted. Python standard library, plus xlrd for Census's old
Excel files when it's installed.
"""
import argparse, csv, html, io, json, os, re, sys, tempfile, time, urllib.error, urllib.parse, urllib.request, zipfile
from datetime import datetime, timezone

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 housing-widgets"
SOC_PAGE = "https://www.census.gov/construction/chars/microdata.html"
CHARS_XLS = {
    "completed": "https://www.census.gov/construction/chars/xls/squarefeet_cust.xls",
    "sold": "https://www.census.gov/construction/chars/xls/soldsquarefeet_cust.xls",
}
AHS_DIR = "https://www2.census.gov/programs-surveys/ahs/{y}/"
RDC_CSV = "https://econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_Country_History.csv"

# the AHS size categories (UNITSIZE, 2015 on); new homes are put in the same buckets
EDGES = [0, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 10 ** 9]
LABELS = ["Under 500", "500-749", "750-999", "1,000-1,499", "1,500-1,999", "2,000-2,499", "2,500-2,999", "3,000-3,999", "4,000+"]

LOG = []
PROBE_PATH = [""]
CACHE_V = 3  # raise when a reader changes, so cached results are read again


def say(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True)
    LOG.append(s)


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def request(url, method="GET", tries=3, timeout=120):
    last = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": UA, "Accept": "*/*"})
            return urllib.request.urlopen(req, timeout=timeout)
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code}"
            if e.code in (403, 404, 410):
                break
        except Exception as e:
            last = str(e)
        time.sleep(5 * (k + 1))
    raise RuntimeError(f"couldn't download {url}: {last}")


def get_text(url):
    with request(url) as r:
        return r.read().decode("utf-8", "replace")


def head(url):
    """what identifies this version of a file: Last-Modified, ETag, size"""
    try:
        with request(url, method="HEAD", tries=2, timeout=60) as r:
            h = r.headers
            return {"lastModified": h.get("Last-Modified"), "etag": h.get("ETag"), "size": h.get("Content-Length")}
    except Exception as e:
        return {"err": str(e)}


def download(url, max_mb=900):
    """to a temp file; returns (path, headers)"""
    with request(url, timeout=600) as r:
        hdr = {"lastModified": r.headers.get("Last-Modified"), "etag": r.headers.get("ETag"), "size": r.headers.get("Content-Length")}
        ext = re.search(r"(\.[A-Za-z0-9]{2,5})(?:\?|$)", url)
        fd, p = tempfile.mkstemp(suffix=ext.group(1).lower() if ext else "")  # openpyxl goes by the extension
        n = 0
        with os.fdopen(fd, "wb") as f:
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                n += len(b)
                if n > max_mb << 20:
                    raise RuntimeError(f"{url} is over {max_mb} MB")
                f.write(b)
    return p, hdr


def same_version(a, b):
    if not a or not b or a.get("err") or b.get("err"):
        return False
    keys = [k for k in ("etag", "lastModified", "size") if a.get(k) and b.get(k)]
    return bool(keys) and all(a[k] == b[k] for k in keys)


def links(page_url, text, pattern):
    out = []
    for m in re.finditer(r'href\s*=\s*["\']([^"\']+)["\']', text, re.I):
        u = urllib.parse.urljoin(page_url, html.unescape(m.group(1)))
        if re.search(pattern, u, re.I) and u not in out:
            out.append(u)
    return out


def bucket(sqft):
    for i in range(len(EDGES) - 1):
        if EDGES[i] <= sqft < EDGES[i + 1]:
            return i
    return None


def clean(v):
    """AHS writes codes as quoted strings: "'1'" -> "1" """
    return str(v).strip().strip("'").strip('"').strip()


def num(v):
    try:
        return float(clean(v).replace(",", ""))
    except Exception:
        return None


def find_col(cols, names):
    up = {c.strip().strip('"').upper(): c for c in cols}
    for n in names:
        if n in up:
            return up[n]
    return None


def csv_members(zpath):
    with zipfile.ZipFile(zpath) as z:
        return [i for i in z.infolist() if i.filename.lower().endswith(".csv")]


def table_members(zpath):
    with zipfile.ZipFile(zpath) as z:
        return [i for i in z.infolist() if re.search(r"\.(csv|xls|xlsx|txt)$", i.filename, re.I)]


class Rows:
    """rows of one table in a zip as dicts, whatever its format (csv, xls, xlsx); iterate again to re-read"""

    def __init__(self, zpath, member):
        self.zpath, self.member = zpath, member
        self.ext = member.filename.lower().rsplit(".", 1)[-1]
        self.fieldnames = None
        for _ in self._iter(header_only=True):
            pass

    def _iter(self, header_only=False):
        with zipfile.ZipFile(self.zpath) as z:
            if self.ext in ("csv", "txt"):
                f = io.TextIOWrapper(z.open(self.member), encoding="latin-1", newline="")
                rd = csv.DictReader(f)
                self.fieldnames = rd.fieldnames or []
                if header_only:
                    return
                for r in rd:
                    yield r
                return
            data = z.read(self.member)
        if self.ext == "xls":
            import xlrd
            sh = xlrd.open_workbook(file_contents=data).sheet_by_index(0)
            grid = ([sh.cell_value(r, c) for c in range(sh.ncols)] for r in range(sh.nrows))
        else:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            grid = wb.worksheets[0].iter_rows(values_only=True)
        hdr = None
        for row in grid:
            vals = ["" if v is None else (str(int(v)) if isinstance(v, float) and v == int(v) else str(v)) for v in row]
            if hdr is None:
                if sum(1 for v in vals if v.strip()) >= 3:
                    hdr = [v.strip() for v in vals]
                    self.fieldnames = hdr
                    if header_only:
                        return
                continue
            yield dict(zip(hdr, vals))

    def __iter__(self):
        return self._iter()


def open_csv(zpath, member):
    z = zipfile.ZipFile(zpath)
    f = io.TextIOWrapper(z.open(member), encoding="latin-1", newline="")
    return z, csv.DictReader(f)


def profile(reader, cols_of_interest, limit_rows=None):
    """value counts (top 25) for a few columns, plus the first rows"""
    counts = {c: {} for c in cols_of_interest if c}
    first = []
    n = 0
    for row in reader:
        n += 1
        if len(first) < 3:
            first.append({k: row[k] for k in list(row)[:60]})
        for c in counts:
            v = clean(row.get(c, ""))
            d = counts[c]
            if v in d or len(d) < 400:
                d[v] = d.get(v, 0) + 1
        if limit_rows and n >= limit_rows:
            break
    top = {c: sorted(d.items(), key=lambda x: -x[1])[:25] for c, d in counts.items()}
    return n, first, top


# ---------------------------------------------------------------- 1. SOC microdata
SOC_SQFT = ["SQFS", "SQFT", "FSQFS", "SQFTS"]
SOC_WT = ["WEIGHT", "FNLWGT", "WGT", "FINALWT", "WT"]
SOC_STRT = ["STRT", "START", "STARTDATE", "STRTDATE", "STRT_DATE"]
SOC_COMP = ["COMP", "COMPDATE", "COMPLETE", "COMP_DATE", "CMPL"]
SOC_TYPE = ["TYPE", "CAT", "STRUCTURE", "BLDG"]


def soc_year(v):
    """SOC dates are YYYYMM (or YYYY); 0 or blank = not yet"""
    s = clean(v)
    if not re.match(r"^\d{4,6}$", s):
        return None
    y = int(s[:4])
    return y if 1990 <= y <= 2100 else None


def soc_count(rd, out, sq, wt, st, cp, ty):
    bad = 0
    for row in rd:
        out["rows"] += 1
        s, w = num(row.get(sq)), num(row.get(wt))
        if s is None or w is None or s <= 0 or w <= 0:
            bad += 1
            continue
        b = bucket(s)
        if b is None:
            bad += 1
            continue
        cat = clean(row.get(ty, "")) if ty else ""
        cat = cat if re.match(r"^\d$", cat) else "x"
        for key, col in (("starts", st), ("completions", cp)):
            if not col:
                continue
            y = soc_year(row.get(col))
            if y is None:
                continue
            d = out[key].setdefault(str(y), {}).setdefault(cat, {"w": [0.0] * len(LABELS), "n": 0, "sqft_w": 0.0})
            d["w"][b] += w
            d["n"] += 1
            d["sqft_w"] += s * w
    return bad


def read_table(rd, label, out, probe):
    cols = rd.fieldnames or []
    sq, wt, st, cp, ty = (find_col(cols, x) for x in (SOC_SQFT, SOC_WT, SOC_STRT, SOC_COMP, SOC_TYPE))
    info = {"member": label, "columns": cols[:200], "found": {"sqft": sq, "weight": wt, "start": st, "completion": cp, "type": ty}}
    if not (sq and wt and (st or cp)):
        n, first, top = profile(iter(rd), [c for c in cols[:40]], limit_rows=20000)
        info.update({"rows_seen": n, "first": first, "top": top, "skipped": "no square-feet, weight or date column"})
        probe.append(info)
        return
    n, first, top = profile(iter(rd), [sq, wt, st, cp, ty], limit_rows=50000)
    info.update({"first": first[:1], "top": {k: v[:15] for k, v in top.items()}})
    before = out["rows"]
    info["unusable_rows"] = soc_count(rd, out, sq, wt, st, cp, ty)
    info["rows"] = out["rows"] - before
    probe.append(info)


class Book:
    """an Excel file (xls or xlsx) on disk, read like Rows"""

    def __init__(self, path, ext):
        self.path, self.ext = path, ext
        self.fieldnames = None
        for _ in self._iter(header_only=True):
            pass

    def _iter(self, header_only=False):
        if self.ext == "xls":
            import xlrd
            sh = xlrd.open_workbook(self.path).sheet_by_index(0)
            grid = ([sh.cell_value(r, c) for c in range(sh.ncols)] for r in range(sh.nrows))
        else:
            import openpyxl
            wb = openpyxl.load_workbook(self.path, read_only=True, data_only=True)
            grid = wb.worksheets[0].iter_rows(values_only=True)
        hdr = None
        for row in grid:
            vals = ["" if v is None else (str(int(v)) if isinstance(v, float) and v == int(v) else str(v)) for v in row]
            if hdr is None:
                if sum(1 for v in vals if v.strip()) >= 3:
                    hdr = [v.strip() for v in vals]
                    self.fieldnames = hdr
                    if header_only:
                        return
                continue
            yield dict(zip(hdr, vals))

    def __iter__(self):
        return self._iter()


def read_soc(path, url, probe):
    out = {"starts": {}, "completions": {}, "rows": 0}
    ext = url.lower().rsplit(".", 1)[-1].split("?")[0]
    if ext in ("xlsx", "xls"):
        read_table(Book(path, ext), url.rsplit("/", 1)[-1], out, probe)
        return out
    if not zipfile.is_zipfile(path):
        return {"err": "not a zip", "rows": 0}
    with zipfile.ZipFile(path) as z:
        probe.append({"zip_members": [(i.filename, i.file_size) for i in z.infolist()]})
    for m in table_members(path):
        try:
            rd = Rows(path, m)
        except Exception as e:
            probe.append({"member": m.filename, "err": f"couldn't open: {e}"})
            continue
        read_table(rd, m.filename, out, probe)
    return out


def soc(cache, probe):
    say("SOC microdata: reading", SOC_PAGE)
    page = get_text(SOC_PAGE)
    probe["soc_all_links"] = links(SOC_PAGE, page, r".")
    files = links(SOC_PAGE, page, r"\.(zip|csv|xlsx?)(\?|$)")
    probe["soc_links"] = files
    files = [u for u in files if re.search(r"puf|soc|micro", u, re.I)] or files
    say(f"  {len(files)} file links")
    seen = cache.setdefault("soc_files", {})
    probe["soc_files"] = []
    for u in files:
        h = head(u)
        if u in seen and same_version(seen[u].get("hdr"), h) and "res" in seen[u]:
            continue
        say("  reading", u)
        time.sleep(1)  # census.gov answers too many quick requests with 429
        try:
            p, hdr = download(u)
            items = []
            res = read_soc(p, u, items)
            os.remove(p)
            seen[u] = {"hdr": hdr if not h.get("err") else hdr, "res": res, "at": now_iso()}
            probe["soc_files"].append({"url": u, "items": items, "rows": res.get("rows")})
        except Exception as e:
            seen[u] = {"hdr": h, "err": str(e), "at": now_iso()}
            probe["soc_files"].append({"url": u, "err": str(e)})
            say("   ", e)
    # each yearly file is its own sample of homes (mostly those started that year), so a year's
    # starts or completions are added up over every file that has some; shares are what matter
    series = {"starts": {}, "completions": {}}
    for u, rec in seen.items():
        if u not in files:
            continue
        r = rec.get("res") or {}
        for key in series:
            for y, cats in (r.get(key) or {}).items():
                for cat, d in cats.items():
                    t = series[key].setdefault(y, {}).setdefault(cat, {"w": [0.0] * len(LABELS), "n": 0, "sqft_w": 0.0, "files": 0})
                    t["w"] = [a + b for a, b in zip(t["w"], d["w"])]
                    t["n"] += d["n"]
                    t["sqft_w"] += d["sqft_w"]
                    t["files"] += 1
                    # and the single file with the most homes for that year (no home counted twice)
                    if cat == "all":
                        continue
                bt = series[key].setdefault(y, {})
                tot = {"w": [0.0] * len(LABELS), "n": 0, "sqft_w": 0.0}
                for d in cats.values():
                    tot["w"] = [a + b for a, b in zip(tot["w"], d["w"])]
                    tot["n"] += d["n"]
                    tot["sqft_w"] += d["sqft_w"]
                if "best" not in bt or tot["n"] > bt["best"]["n"]:
                    bt["best"] = dict(tot, file=u.rsplit("/", 1)[-1])
    for key in series:
        for y in series[key]:
            for d in series[key][y].values():
                d["w"] = [round(v) for v in d["w"]]
                d["sqft_w"] = round(d["sqft_w"])
    return series, {u: {k: v for k, v in seen[u].items() if k != "res"} for u in files if u in seen}


# ---------------------------------------------------------------- 2. CHARS published table
def chars(cache, probe):
    """the published table: the United States block, one row per year: total, then the counts
    (thousands) under 1,400 / 1,400-1,799 / 1,800-2,399 / 2,400-2,999 / 3,000-3,999 / 4,000+"""
    try:
        import xlrd
    except ImportError:
        probe["chars"] = "xlrd not installed"
        return {}
    out = {}
    for key, u in CHARS_XLS.items():
        try:
            p, hdr = download(u, max_mb=20)
            # keep the raw file next to the probe (small), for writing the phone's reader
            import shutil
            rawdir = os.path.join(os.path.dirname(os.path.abspath(PROBE_PATH[0])), "raw")
            os.makedirs(rawdir, exist_ok=True)
            shutil.copy(p, os.path.join(rawdir, key + ".xls"))
            book = xlrd.open_workbook(p)
            sh = book.sheet_by_index(0)
            rows = [[str(sh.cell_value(r, c)).strip() for c in range(sh.ncols)] for r in range(sh.nrows)]
            os.remove(p)
            probe.setdefault("chars", {})[key] = {"sheets": book.sheet_names(), "rows": rows[:60]}
            us = next((i for i, r in enumerate(rows) if any(c.lower() == "united states" for c in r[:3])), None)
            if us is None:
                out[key] = {"err": "no 'United States' block", "hdr": hdr}
                continue
            table = []
            for r in rows[us + 1:]:
                if not r or not r[0]:
                    if table:
                        break
                    continue
                m = re.match(r"^(\d{4})(\.0)?$", r[0])
                if not m:
                    break
                vals = [num(c) for c in r[1:8]]
                if None in vals:
                    break
                total, parts = vals[0], vals[1:]
                # a check that the columns are what they should be: the parts add up to the total
                if abs(sum(parts) - total) > max(4, 0.02 * total):
                    raise RuntimeError(f"{key} {m.group(1)}: the size columns add to {sum(parts)}, not the total {total}: the layout changed")
                table.append([int(m.group(1)), total] + parts)
            if not table:
                raise RuntimeError(f"{key}: no year rows under 'United States'")
            out[key] = {"edges": [1400, 1800, 2400, 3000, 4000], "rows": table, "hdr": hdr}
        except Exception as e:
            out[key] = {"err": str(e)}
            say("  CHARS", key, e)
    return out


# ---------------------------------------------------------------- 3. AHS
AHS_COLS = ["UNITSIZE", "TENURE", "BLD", "WEIGHT", "HHMOVE", "YRBUILT", "INTSTATUS", "VACANCY", "MARKETVAL", "CONDO", "NEWHOUSE"]


def ahs_year(y, cache, probe):
    d = AHS_DIR.format(y=y)
    try:
        listing = get_text(d)
    except Exception as e:
        return None, f"no directory: {e}"
    zips = links(d, listing, r"\.zip$")
    cand = [u for u in zips if re.search(r"national", urllib.parse.unquote(u), re.I) and re.search(r"csv", urllib.parse.unquote(u), re.I) and re.search(r"puf", urllib.parse.unquote(u), re.I)]
    probe.setdefault("ahs_dirs", {})[str(y)] = {"zips": zips, "picked": cand}
    if not cand:
        return None, "no national CSV PUF zip in the directory"
    u = sorted(cand)[-1]  # the newest version (v1.1 after v1.0)
    h = head(u)
    seen = cache.setdefault("ahs_files", {})
    if u in seen and same_version(seen[u].get("hdr"), h) and "res" in seen[u]:
        return seen[u]["res"], None
    say("  AHS reading", u)
    p, hdr = download(u)
    members = csv_members(p)
    hh = next((m for m in members if re.search(r"household", m.filename, re.I)), None) or (members[0] if members else None)
    if not hh:
        os.remove(p)
        return None, "no CSV in the zip"
    z, rd = open_csv(p, hh)
    cols = rd.fieldnames or []
    found = {c: find_col(cols, [c]) for c in AHS_COLS}
    z.close()
    z, rd = open_csv(p, hh)
    n, first, top = profile(rd, [found[c] for c in AHS_COLS if found[c] and c not in ("WEIGHT", "MARKETVAL")])
    z.close()
    probe.setdefault("ahs_files", {})[str(y)] = {"url": u, "member": hh.filename, "members": [m.filename for m in members], "columns": cols[:400], "found": found, "rows": n, "first": [{k: r.get(k) for k in AHS_COLS if k in r} for r in first], "top": top}
    if not (found["UNITSIZE"] and found["WEIGHT"]):
        os.remove(p)
        return None, "no UNITSIZE or WEIGHT column"
    res = {"rows": n, "groups": {}}

    def add(g, b, w):
        d = res["groups"].setdefault(g, {"w": [0.0] * len(LABELS), "n": 0, "unsized_w": 0.0})
        if b is None:
            d["unsized_w"] += w
        else:
            d["w"][b] += w
            d["n"] += 1

    z, rd = open_csv(p, hh)
    for row in rd:
        w = num(row.get(found["WEIGHT"]))
        if not w or w <= 0:
            continue
        us = clean(row.get(found["UNITSIZE"], ""))
        b = int(us) - 1 if re.match(r"^[1-9]$", us) else None
        bld = clean(row.get(found["BLD"], "")) if found["BLD"] else ""
        ten = clean(row.get(found["TENURE"], "")) if found["TENURE"] else ""
        ist = clean(row.get(found["INTSTATUS"], "")) if found["INTSTATUS"] else ""
        vac = clean(row.get(found["VACANCY"], "")) if found["VACANCY"] else ""
        mv = num(row.get(found["HHMOVE"])) if found["HHMOVE"] else None
        yb = num(row.get(found["YRBUILT"])) if found["YRBUILT"] else None
        sf = bld in ("02", "03", "2", "3")  # one-unit detached or attached
        if not sf:
            continue
        add("sf_all", b, w)
        if ist == "1":  # occupied
            add("sf_occupied", b, w)
            if ten == "1":
                add("sf_owner", b, w)
                # bought in the 2 years before the survey, in a home built at least 3 years before it
                if mv and y - 2 <= mv <= y and yb and yb <= y - 3:
                    add("sf_recent_buyers_existing", b, w)
        elif ist == "3":  # vacant
            add("sf_vacant_" + (vac or "x"), b, w)
    z.close()
    os.remove(p)
    seen[u] = {"hdr": hdr, "res": res, "at": now_iso()}
    return res, None


def ahs(cache, probe):
    out, errs = {}, {}
    this = datetime.now(timezone.utc).year
    for y in range(2015, this + 1, 2):
        try:
            r, e = ahs_year(y, cache, probe)
        except Exception as ex:
            r, e = None, str(ex)
        if r:
            out[str(y)] = r
        elif e:
            errs[str(y)] = e
            say(f"  AHS {y}: {e}")
    return out, errs


# ---------------------------------------------------------------- 4. Realtor.com
def realtor(probe):
    p, hdr = download(RDC_CSV, max_mb=50)
    with open(p, encoding="utf-8-sig", newline="") as f:
        rd = csv.DictReader(f)
        cols = rd.fieldnames or []
        mcol = find_col(cols, ["MONTH_DATE_YYYYMM", "MONTH_DATE"])
        scol = find_col(cols, ["MEDIAN_SQUARE_FEET"])
        acol = find_col(cols, ["ACTIVE_LISTING_COUNT"])
        rows = list(rd)
    os.remove(p)
    probe["realtor"] = {"columns": cols, "first": rows[:2], "found": {"month": mcol, "sqft": scol, "active": acol}, "rows": len(rows)}
    if not (mcol and scol):
        raise RuntimeError(f"Realtor.com's file has no month or median square feet column (columns: {', '.join(cols[:30])})")
    pts = []
    for r in rows:
        m = re.match(r"^(\d{4})(\d{2})$", clean(r.get(mcol, "")))
        v = num(r.get(scol))
        if m and v:
            pts.append([f"{m.group(1)}-{m.group(2)}", round(v), num(r.get(acol)) if acol else None])
    pts.sort()
    return {"months": pts, "hdr": hdr}


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--probe", required=True)
    a = ap.parse_args()
    PROBE_PATH[0] = a.probe
    cache = json.load(open(a.cache)) if os.path.exists(a.cache) else {}
    if cache.get("v") != CACHE_V:  # the new-home reader changed: read those files again (AHS results stay)
        cache = {"v": CACHE_V, "ahs_files": cache.get("ahs_files", {})}
    old = json.load(open(a.out)) if os.path.exists(a.out) else {}
    probe = {"at": now_iso()}
    out = {"v": 1, "built": now_iso(), "labels": LABELS, "edges": EDGES[:-1], "errors": {}}

    def step(name, fn):
        try:
            return fn()
        except Exception as e:
            out["errors"][name] = str(e)
            say(f"{name}: {e}")
            return None

    r = step("soc", lambda: soc(cache, probe))
    if r:
        out["soc"], out["socFiles"] = r[0], r[1]
    r = step("chars", lambda: chars(cache, probe))
    if r is not None:
        out["chars"] = r
    r = step("ahs", lambda: ahs(cache, probe))
    if r:
        out["ahs"], ae = r
        if ae:
            out["ahsMissing"] = ae
    r = step("realtor", lambda: realtor(probe))
    if r:
        out["realtor"] = r
    # a source that failed this time keeps its last good numbers (and says when they're from)
    for k in ("soc", "socFiles", "chars", "ahs", "realtor"):
        if k not in out and k in old:
            out[k] = old[k]
            out.setdefault("kept", []).append(k)
    probe["log"] = LOG
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(cache, open(a.cache, "w"), separators=(",", ":"))
    json.dump(out, open(a.out, "w"), separators=(",", ":"))
    json.dump(probe, open(a.probe, "w"), indent=1)
    say("errors:", json.dumps(out["errors"]) if out["errors"] else "none")
    # fail the run only when nothing at all could be read
    if not any(k in out for k in ("soc", "ahs", "realtor")):
        sys.exit("no source could be read")


if __name__ == "__main__":
    main()
