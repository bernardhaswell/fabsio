#!/usr/bin/env python3
"""Build the fab tracker review site: one self-contained HTML file.

Reads the model exports (CSV) and the fab-phase registry, and writes a single
index.html with all data, CSS and JS inlined. No network access, no CDN.

Usage:
    python3 tools/build_site.py \
        --exports  /path/to/exports \
        --registry /path/to/data/registry \
        --out      /path/to/site_build/index.html

Only the Python standard library is needed. If PyYAML is installed and an
assumptions folder is given, the key engine assumptions are shown on the
method page; otherwise that table is left out.
"""

import argparse
import csv
import datetime as _dt
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), "site_src")

DEF_EXPORTS = "/home/user/fabs/exports"
DEF_REGISTRY = "/home/user/fabs/data/registry"
DEF_ASSUMPTIONS = "/home/user/fabs/assumptions"
DEF_OUT = "/home/user/fabs/site_build/index.html"

FAMILIES = {"euv_lna": "EUV Low-NA", "euv_hna": "EUV High-NA", "arfi": "ArFi"}


# ---------------------------------------------------------------- helpers

def read_csv(path, required=True):
    if not os.path.exists(path):
        if required:
            sys.exit("missing input: %s" % path)
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def num(v):
    """CSV cell -> float, or None when blank / not a number."""
    if v is None:
        return None
    v = str(v).strip()
    if v == "":
        return None
    try:
        return float(v)
    except ValueError:
        return None


def num0(v):
    x = num(v)
    return 0.0 if x is None else x


def r2(x):
    return None if x is None else round(x, 2)


def qkey(q):
    """'3Q26' -> sortable int (2026*4 + 2)."""
    m = re.fullmatch(r"([1-4])Q(\d\d)", q or "")
    if not m:
        return None
    return (2000 + int(m.group(2))) * 4 + int(m.group(1)) - 1


def qyear(q):
    return 2000 + int(q[-2:])


SHOW_LAST_YEAR = 2030  # shown forecast stops here; the engine and registry keep every phase beyond it


def year_cols(header):
    return [h for h in header if re.fullmatch(r"\d{4}", h) and int(h) <= SHOW_LAST_YEAR]


def quarter_cols(header):
    return [h for h in header if qkey(h) is not None and 2000 + int(h[-2:]) <= SHOW_LAST_YEAR]


# Source names in registry notes are replaced by neutral labels.
_NOTE_SUBS = [
    (re.compile(r"\b(pw|photo)\s+(?:sheet\s+)?row\s+\d+", re.I), lambda m: _seed(m.group(1))),
    (re.compile(r"\bpw\b", re.I), lambda m: "seed B"),
    (re.compile(r"\bphoto\b", re.I), lambda m: "seed A"),
]


def _seed(word):
    return "seed B" if word.lower() == "pw" else "seed A"


def clean_note(s):
    s = s or ""
    for rx, fn in _NOTE_SUBS:
        s = rx.sub(fn, s)
    return s.strip()


def clean_src(s):
    s = (s or "").strip().lower()
    return {"pw": "seed B", "photo": "seed A"}.get(s, s)


# ---------------------------------------------------------------- loaders

def load_annual(path):
    rows = read_csv(path)
    years = year_cols(rows[0].keys()) if rows else []
    litho, other = [], []
    for r in rows:
        vals = [num(r[y]) for y in years]
        rec = {"tool": r["tool"], "basis": r["basis"], "v": vals}
        if r["tool"] in FAMILIES.values():
            litho.append(rec)
        else:
            other.append(rec)
    return years, litho, other


def load_recon(path):
    rows = read_csv(path)
    out = {}
    for r in rows:
        if r.get("scenario", "base") != "base":
            continue
        fam = r["family"]
        out.setdefault(fam, []).append({
            "q": r["quarter"],
            "asml": r2(num(r.get("supply_units", r.get("asml_units_installed")))),
            "demand": r2(num(r["bottom_up_new_demand"])),
            "tracked": r2(num0(r["installed_in_tracked_phases"])),
            "untracked": r2(num0(r["untracked"])),
            "queue": r2(num0(r["queue_carried"])),
            "regime": r["regime"],
        })
    for fam in out:
        out[fam].sort(key=lambda x: qkey(x["q"]))
    return out


def load_ib(path):
    rows = read_csv(path)
    years = year_cols(rows[0].keys()) if rows else []
    out = []
    for r in rows:
        comp = r["company"]
        region = None
        if comp.lower().startswith(("untracked", "euv not yet placed")):
            region = comp.split(":", 1)[1].strip() if ":" in comp else comp
            comp = "Untracked"
        out.append({
            "company": comp, "region": region, "segment": r["segment"],
            "gen": r["generation"], "measure": r["measure"],
            "v": [r2(num0(r[y])) for y in years],
        })
    return years, out


def load_phases(path):
    rows = read_csv(path)
    quarters = quarter_cols(rows[0].keys()) if rows else []
    phases, untracked_arfi = {}, []
    for r in rows:
        vals = [r2(num0(r[q])) for q in quarters]
        if r["phase_id"] in ("untracked", "bucket"):
            untracked_arfi.append({"region": r["company"], "series": r["series"], "v": vals})
            continue
        p = phases.setdefault(r["phase_id"], {
            "id": r["phase_id"], "segment": r["segment"], "company": r["company"],
            "fab": r["fab"], "phase": r["phase"], "node": r["node"],
            "first_tool": r["first_tool"], "hvm": r["hvm"], "s": {},
        })
        s = r["series"]
        if s.startswith("arfi"):
            prev = p["s"].get("arfi")
            p["s"]["arfi"] = vals if prev is None else [r2(a + b) for a, b in zip(prev, vals)]
        elif s == "capacity_kwspm":
            p["s"]["cap"] = vals
        else:
            p["s"][s] = vals
    return quarters, phases, untracked_arfi


def load_byfab(path):
    rows = read_csv(path, required=False)
    if not rows:
        return None
    years = year_cols(rows[0].keys())
    out = {}
    for r in rows:
        k = r["phase_id"]
        d = out.setdefault(k, {"company": r["company"], "fab": r["fab"], "phase": r["phase"], "node": r["node"],
                               "lna": [0] * len(years), "hna": [0] * len(years), "placed": [0] * len(years)})
        v = [r2(num0(r[y])) for y in years]
        m = r["measure"]
        if m.startswith("Low-NA"):
            d["lna"] = v
        elif m.startswith("High-NA"):
            d["hna"] = v
        elif m.startswith("of which placed"):
            d["placed"] = v
    return {"years": years, "rows": list(out.values())}


def load_scenarios(path):
    rows = read_csv(path, required=False)
    if not rows:
        return None
    years = year_cols(rows[0].keys())
    out = []
    for r in rows:
        out.append({"scenario": r["scenario"], "tool": r["tool"], "basis": r["basis"],
                    "v": [r2(num(r[y])) if r.get(y) not in (None, "") else None for y in years]})
    return {"years": years, "rows": out}


def load_registry(reg_dir):
    out = []
    for fn in sorted(os.listdir(reg_dir)):
        if fn.startswith("fab_phases_") and fn.endswith(".csv"):
            out.extend(read_csv(os.path.join(reg_dir, fn)))
    return out


def load_assumptions(path):
    """Optional: a few headline engine assumptions for the method page."""
    if not path or not os.path.isdir(path):
        return None
    try:
        import yaml  # noqa
    except ImportError:
        return None
    merged = {}
    for fn in ("engine_v2.yaml", "engine_v3.yaml"):
        p = os.path.join(path, fn)
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                merged.update(yaml.safe_load(f) or {})
    keep = ["wppd", "uptime", "install_lead_q", "pilot_share", "days_per_month",
            "ship_to_install_lag_q", "queue_release_q", "last_reported_quarter",
            "forecast_generation", "upgrade_eligible_generations"]
    a = {k: merged[k] for k in keep if k in merged}
    return json.loads(json.dumps(a, default=str)) if a else None


# ---------------------------------------------------------------- assemble

def build_data(args):
    years, annual_litho, annual_other = load_annual(os.path.join(args.exports, "v3_annual.csv"))
    recon = load_recon(os.path.join(args.exports, "v3_asml_reconciliation.csv"))
    ib_years, ib = load_ib(os.path.join(args.exports, "v3_euv_installed_base.csv"))
    quarters, phases, untracked_arfi = load_phases(os.path.join(args.exports, "v3_phase_quarterly.csv"))
    pmap = {r["phase_id"]: r for r in read_csv(os.path.join(args.exports, "v3_phase_map.csv"), required=False)}
    registry = load_registry(args.registry)

    hist_q = [x["q"] for fam in recon.values() for x in fam if x["regime"] == "history"]
    last_hist = max(hist_q, key=qkey) if hist_q else None

    # Annual installs split into history-tracked / history-untracked / forecast, from the
    # quarterly reconciliation (so a part-history year, like the current one, splits cleanly).
    ann_split = {}
    for fam, rows in recon.items():
        d = {y: {"hist": 0.0, "untracked": 0.0, "fc": 0.0} for y in years}
        lk = qkey(last_hist) if last_hist else None
        for x in rows:
            y = str(qyear(x["q"]))
            if y not in d:
                continue
            is_hist = lk is not None and qkey(x["q"]) <= lk
            if is_hist:
                d[y]["hist"] += x["tracked"] or 0
                d[y]["untracked"] += x["untracked"] or 0
            else:
                d[y]["fc"] += (x["tracked"] or 0) + (x["untracked"] or 0)
        ann_split[fam] = {k: [r2(d[y][k]) for y in years] for k in ("hist", "untracked", "fc")}

    # Phase table: every registry row, joined to the model where it was modelled.
    table = []
    seen = set()
    for r in registry:
        pid = r["phase_id"]
        seen.add(pid)
        p = phases.get(pid)
        m = pmap.get(pid, {})
        s = p["s"] if p else {}
        lna = s.get("euv_lna") or []
        hna = s.get("euv_hna") or []
        arf = s.get("arfi") or []
        if p:
            modeled = "modelled"
        elif r.get("china") == "Y":
            modeled = "not modelled (China)"
        elif r.get("in_scope") == "N":
            modeled = "not modelled (out of scope)"
        elif m.get("capacity_basis") == "SKIPPED":
            modeled = "not modelled (" + (m.get("note") or "skipped") + ")"
        else:
            modeled = "not modelled"
        table.append({
            "id": pid, "company": r["company"], "segment": r["segment"],
            "country": r.get("country", ""), "city": r.get("city", ""),
            "fab": r["fab"], "phase": r["phase"], "node": r["node"],
            "status": r["status"], "conversion": r.get("conversion", ""),
            "prev_node": r.get("prev_node", ""),
            "first_tool": r["first_tool"], "hvm": r["hvm"],
            "euv_first_tool": r.get("euv_first_tool", "") or r["first_tool"],
            "ramp_q": r.get("ramp_quarters", ""), "ramp_src": r.get("ramp_source", ""),
            "cap_peak": num(r.get("cap_peak_kwspm")),
            "euv_seed": num(r.get("euv_target_seed")),
            "euv": r2(sum(lna) + sum(hna)) if p else None,
            "hna": r2(sum(hna)) if p else None,
            "arfi": r2(sum(arf)) if p else None,
            "notes": clean_note(r.get("notes")),
            "src": {k: clean_src(r.get("src_" + k)) for k in ("timing", "capacity", "node")},
            "wfe_node": m.get("wfe_node", ""), "basis": m.get("capacity_basis", "") if m.get("capacity_basis") != "SKIPPED" else "",
            "map_note": clean_note(m.get("note")),
            "model": modeled, "china": r.get("china", ""),
        })
    for pid, p in phases.items():  # modelled but not in registry (should not happen)
        if pid not in seen:
            table.append({"id": pid, "company": p["company"], "segment": p["segment"], "fab": p["fab"],
                          "phase": p["phase"], "node": p["node"], "status": "", "first_tool": p["first_tool"],
                          "hvm": p["hvm"], "cap_peak": None, "euv": r2(sum(p["s"].get("euv_lna", [])) + sum(p["s"].get("euv_hna", []))),
                          "hna": r2(sum(p["s"].get("euv_hna", []))), "arfi": r2(sum(p["s"].get("arfi", []))),
                          "notes": "", "model": "modelled (not in registry)", "src": {}})

    series = {pid: p["s"] for pid, p in phases.items()}

    return {
        "built": _dt.datetime.now().strftime("%d %b %Y %H:%M"),
        "lastHist": last_hist,
        "years": [int(y) for y in years],
        "quarters": quarters,
        "annual": annual_litho,
        "annualOther": annual_other,
        "annualSplit": ann_split,
        "recon": recon,
        "ibYears": [int(y) for y in ib_years],
        "ib": ib,
        "phases": table,
        "series": series,
        "untrackedArfi": untracked_arfi,
        "assumptions": load_assumptions(args.assumptions),
        "guidance": {"2027": 90, "2028": 110},
        "byFab": load_byfab(os.path.join(args.exports, "v3_euv_by_fab.csv")),
        "scenarios": load_scenarios(os.path.join(args.exports, "v3_scenarios_annual.csv")),
    }


def render(data):
    def rd(name):
        with open(os.path.join(SRC, name), encoding="utf-8") as f:
            return f.read()

    payload = json.dumps(data, separators=(",", ":"), allow_nan=False)
    payload = payload.replace("</", "<\\/").replace("<!--", "<\\!--")
    html = rd("template.html")
    html = html.replace("/*__CSS__*/", rd("styles.css"))
    html = html.replace("/*__JS__*/", rd("charts.js") + "\n" + rd("app.js"))
    html = html.replace("/*__DATA__*/", "window.FT_DATA=" + payload + ";")
    return html


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--exports", default=DEF_EXPORTS, help="folder with v3_*.csv exports")
    ap.add_argument("--registry", default=DEF_REGISTRY, help="folder with fab_phases_*.csv")
    ap.add_argument("--assumptions", default=DEF_ASSUMPTIONS, help="optional folder with engine_*.yaml")
    ap.add_argument("--out", default=DEF_OUT, help="output HTML file")
    args = ap.parse_args(argv)

    data = build_data(args)
    html = render(data)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(html)
    print("wrote %s (%.0f KB, %d phases, last reported quarter %s)"
          % (args.out, len(html) / 1024, len(data["phases"]), data["lastHist"]))


if __name__ == "__main__":
    main()
