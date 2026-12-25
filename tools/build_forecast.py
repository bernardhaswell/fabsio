#!/usr/bin/env python3
"""Build the forecast site: one self-contained HTML page laid out like the fab model sheets.

Tables, per section (advanced logic ex-China, DRAM ex-China, China logic, China DRAM):
  logic: one table per company, fab-phase rows grouped by node family (newest first), a subtotal
         per node family, a node recap block and the company total.
  dram:  one table per vendor, fab-phase rows in fab order, then two recap blocks (by node and by
         fab) and the vendor total.
Each row carries five metrics for 2025-2030: year-end capacity (kwpm), EUV installs (all),
EUV Low-NA, EUV High-NA and ArFi installs (ASML revenue-recognition basis).

Reads only the model exports and the registry; the data is inlined into the page. Standard
library only. Usage: python3 site/tools/build_forecast.py [--exports DIR] [--registry DIR] [--out FILE]
"""

import argparse
import csv
import datetime as _dt
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), "site_src")
ROOT = os.path.dirname(os.path.dirname(HERE))

YEARS = list(range(2025, 2031))
METRICS = ["cap", "euv", "lna", "hna", "arfi"]
FOREIGN = ("TSMC", "SK Hynix", "Samsung", "UMC")   # owners of fabs in China that are not Chinese

# Node families for logic, newest first. Anything not listed becomes its own family.
LOGIC_FAMILIES = [
    ("A7", ["A7"]),
    ("A10", ["A10"]),
    ("A14", ["A14"]),
    ("N2/A16", ["N2", "A16"]),
    ("N3", ["N3"]),
    ("N5", ["N5"]),
    ("N7 / N6", ["N7", "N6"]),
    ("Intel 7A", ["Intel 7A"]),
    ("Intel 10A", ["Intel 10A"]),
    ("Intel 14A", ["Intel 14A"]),
    ("Intel 18A", ["Intel 18A"]),
    ("Intel 3 / 4", ["Intel 3", "Intel 4"]),
    ("Intel 7", ["Intel 7"]),
    ("SF1.0", ["SF1.0"]),
    ("SF1.4", ["SF1.4"]),
    ("SF2", ["SF2"]),
    ("SF3", ["SF3"]),
    ("SF4", ["SF4"]),
    ("Rapidus 1.4HP", ["Rapidus 1.4HP"]),
    ("Rapidus 2HP", ["Rapidus 2HP"]),
]
NODE_SHOWN = {"N2": "N2/A16", "A16": "N2/A16"}   # TSMC can run either on the same lines, so capacity is one node
DRAM_NODE_ORDER = ["0b", "0a", "1d", "1c", "1b", "1a", "1z"]

LOGIC_COMPANIES = ["TSMC", "Intel", "TeraFab", "Samsung Foundry", "Rapidus"]
DRAM_COMPANIES = ["Samsung", "SK Hynix", "Micron", "Nanya", "Winbond"]

COMPANY_COLOUR = {
    "TSMC": "#c8102e", "Intel": "#0068b5", "TeraFab": "#5b6b7a", "Samsung Foundry": "#1428a0",
    "Samsung": "#1428a0", "SK Hynix": "#7b2d8b", "Micron": "#0f7b6c", "Nanya": "#b36b00",
    "Winbond": "#8a5a2b", "Rapidus": "#d14d00", "SMIC": "#a83232", "Huawei": "#cf0a2c",
    "CXMT": "#2f6f9f",
}


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def fnum(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def zero():
    return {m: [0.0] * len(YEARS) for m in METRICS}


def add(a, b):
    for m in METRICS:
        a[m] = [x + y for x, y in zip(a[m], b[m])]
    return a


def rnd(v):
    return {m: [round(x, 1) if m == "cap" else round(x, 2) for x in v[m]] for m in METRICS}


def load_registry(reg_dir):
    """phase_id -> registry row; China files win for China phases."""
    reg = {}
    files = [("fab_phases_logic.csv", False), ("fab_phases_dram.csv", False),
             ("fab_phases_unannounced.csv", False),
             (os.path.join("china", "fab_phases_china_logic.csv"), True),
             (os.path.join("china", "fab_phases_china_dram.csv"), True)]
    for fn, is_china in files:
        for r in read_csv(os.path.join(reg_dir, fn)):
            r = dict(r)
            r["_china"] = is_china or r.get("china") == "Y" or r.get("country") == "China"
            if is_china or r["phase_id"] not in reg:
                reg[r["phase_id"]] = r
    return reg


def load_cleanroom(reg_dir):
    return {r["phase_id"]: r for r in read_csv(os.path.join(reg_dir, "cleanroom.csv"))}


def yearly(row, quarters, kind):
    out = []
    for y in YEARS:
        yy = "%02d" % (y % 100)
        if kind == "cap":
            out.append(fnum(row.get("4Q" + yy)))
        else:
            out.append(sum(fnum(row.get("%dQ%s" % (q, yy))) for q in range(1, 5)))
    return out


def load_phases(path):
    rows = read_csv(path)
    phases, buckets = {}, {}
    for r in rows:
        s = r.get("series", "")
        if s.startswith("arfi"):
            k = "arfi"
        elif s == "capacity_kwspm":
            k = "cap"
        elif s == "euv_lna":
            k = "lna"
        elif s == "euv_hna":
            k = "hna"
        else:
            continue
        if r["phase_id"] in ("bucket", "untracked"):
            key = (r["company"], r["fab"], r["phase"])
            b = buckets.setdefault(key, {"label": r["company"], "fab": r["fab"], "phase": r["phase"], "v": zero()})
            b["v"][k] = [a + c for a, c in zip(b["v"][k], yearly(r, None, k))]
            continue
        p = phases.setdefault(r["phase_id"], {
            "id": r["phase_id"], "segment": r["segment"], "company": r["company"], "fab": r["fab"],
            "phase": r["phase"], "node": r["node"], "first_tool": r["first_tool"], "hvm": r["hvm"],
            "v": zero()})
        vals = yearly(r, None, k)
        p["v"][k] = [a + c for a, c in zip(p["v"][k], vals)] if k == "arfi" else vals
    for p in list(phases.values()) + list(buckets.values()):
        p["v"]["euv"] = [a + b for a, b in zip(p["v"]["lna"], p["v"]["hna"])]
    return phases, buckets


def is_empty(v):
    return all(abs(x) < 1e-9 for m in METRICS for x in v[m])


def family_of(node):
    for fam, members in LOGIC_FAMILIES:
        if node in members:
            return fam
    return node or "Other"


def fam_rank(fam):
    names = [f for f, _ in LOGIC_FAMILIES]
    return names.index(fam) if fam in names else len(names)


def dram_node(node):
    m = re.match(r"\s*(0[ab]|1[a-dz])\b", node or "")
    return m.group(1) if m else (node or "n/a")


def dram_rank(n):
    return DRAM_NODE_ORDER.index(n) if n in DRAM_NODE_ORDER else len(DRAM_NODE_ORDER)


def unannounced_label(p):
    """Unannounced capacity keeps its fab name when the site is known."""
    named = p["fab"] and p["fab"] != "Not yet announced"
    return "%s (unannounced)" % p["fab"] if named else "Unannounced capacity"


def starts_in_view(p):
    """First tool is due in the last year shown, though tools and output only follow after it."""
    return bool(p["first_tool"]) and p["first_tool"][2:].isdigit() and YEARS[-1] - 1 < 2000 + int(p["first_tool"][2:]) <= YEARS[-1]


def buyer_of(pid):
    """Buyer label of a China phase, by the longest matching prefix in assumptions/china/buyer_status.csv."""
    if BUYERS is None:
        globals()["BUYERS"] = read_csv(os.path.join(ROOT, "assumptions", "china", "buyer_status.csv"))
    hit = [b for b in BUYERS if pid.startswith(b["phase_prefix"])]
    return max(hit, key=lambda b: len(b["phase_prefix"]))["buyer"] if hit else ""


BUYERS = None


def engine_yaml(key, default):
    """One setting from the engine's assumptions, or the default without them."""
    try:
        import yaml
        with open(os.path.join(ROOT, "assumptions", "engine_v3.yaml"), encoding="utf-8") as f:
            return yaml.safe_load(f).get(key) or default
    except Exception:
        return default


def donated_rows():
    """Tools the maker gave away: installed, but never in its units or revenue."""
    out = []
    for t in engine_yaml("donated_tools", []):
        i = yidx(t["quarter"])
        if i is not None:
            out.append({"name": t["name"], "v": [t["units"] if j == i else 0 for j in range(len(YEARS))]})
    return out


PHASE_NOTES = {r["phase_id"]: r["label"] for r in read_csv(os.path.join(ROOT, "data", "site", "phase_labels.csv"))}   # clearer names on the site


def row_out(p, reg, cr, shown=engine_yaml("first_tool_shown", {})):
    g = reg.get(p["id"], {})
    loc = ", ".join(x for x in (g.get("city", ""), g.get("country", "")) if x and x != "TBA")
    fab = p["fab"] or g.get("fab", "")
    if p["id"].startswith("unannounced-"):
        fab = unannounced_label(p)
    c = cr.get(p["id"], {})
    return {
        "fab": fab, "loc": loc, "phase": PHASE_NOTES.get(p["id"], p["phase"]), "node": NODE_SHOWN.get(p["node"], p["node"]),
        "status": g.get("status", ""), "ft": shown.get(p["id"], p["first_tool"]), "hvm": p["hvm"],
        "cr": c.get("cr_sqft") or c.get("cleanroom_sqft") or "",
        "buyer": "Tool buyer not disclosed" if g.get("_china") and any(p["v"]["arfi"])
                 and buyer_of(p["id"]) == "Buyer not disclosed" else "",
        "v": rnd(p["v"]),
    }


def sort_key_fab(p):
    return (p["id"].startswith("unannounced-"), p["fab"] or "~", p["phase"] or "", p["id"])


def logic_table(company, plist, reg, cr, extra=None):
    groups = {}
    for p in plist:
        groups.setdefault(family_of(p["node"]), []).append(p)
    out_groups, recap, total = [], [], zero()
    for fam in sorted(groups, key=fam_rank):
        rows = sorted(groups[fam], key=lambda p: (p["hvm"][2:] + p["hvm"][:1] if p["hvm"] else "99", sort_key_fab(p)))
        sub = zero()
        for p in rows:
            add(sub, p["v"])
        add(total, sub)
        out_groups.append({"name": fam, "rows": [row_out(p, reg, cr) for p in rows], "sub": rnd(sub)})
        recap.append({"name": fam, "v": rnd(sub)})
    if extra:
        rows = [{"fab": b["fab"], "loc": "", "phase": b["phase"], "node": "", "status": "", "ft": "", "hvm": "",
                 "cr": "", "v": rnd(b["v"])} for b in extra]
        sub = zero()
        for b in extra:
            add(sub, b["v"])
        add(total, sub)
        out_groups.append({"name": "Development and pilot (no wafer capacity)", "rows": rows, "sub": rnd(sub)})
        recap.append({"name": "Development and pilot", "v": rnd(sub)})
    return {"company": company, "colour": COMPANY_COLOUR.get(company, "#555"), "kind": "logic",
            "groups": out_groups, "recaps": [{"title": "By node", "rows": recap}], "total": rnd(total)}, total


def dram_table(company, plist, reg, cr):
    rows = sorted(plist, key=sort_key_fab)
    by_node, by_fab, total = {}, {}, zero()
    for p in rows:
        add(total, p["v"])
        add(by_node.setdefault(dram_node(p["node"]), zero()), p["v"])
        fab = unannounced_label(p) if p["id"].startswith("unannounced-") else (p["fab"] or "TBA")
        add(by_fab.setdefault(fab, zero()), p["v"])
    node_recap = [{"name": n, "v": rnd(by_node[n])} for n in sorted(by_node, key=dram_rank)]
    fab_recap = [{"name": f, "v": rnd(by_fab[f])} for f in by_fab]
    return {"company": company, "colour": COMPANY_COLOUR.get(company, "#555"), "kind": "dram",
            "groups": [{"name": None, "rows": [row_out(p, reg, cr) for p in rows], "sub": None}],
            "recaps": [{"title": "By node", "rows": node_recap}, {"title": "By fab", "rows": fab_recap}],
            "total": rnd(total)}, total


def hbm_split(tables, china):
    """Year-end HBM and ordinary DRAM wafers by maker. HBM comes from the accelerator tracker's demand, limited by
    capacity; the rest of the maker's tracked capacity is ordinary DRAM. In China only CXMT makes HBM: SK Hynix Wuxi does not."""
    path = os.path.join(ROOT, "data", "site", "hbm_wafers.csv")
    hbm = {r["company"]: [fnum(r[str(y)]) for y in YEARS] for r in read_csv(path)} if os.path.exists(path) else {}
    out = []
    for t in tables:
        h, cap = hbm.get(t["company"]), t["total"]["cap"]
        if not h or china != (t["company"] == "CXMT"):
            continue
        if any(a > c + 0.5 for a, c in zip(h, cap)):
            raise SystemExit(f"HBM wafers exceed tracked DRAM capacity at {t['company']}: rerun the HBM split")
        out.append({"name": t["company"], "hbm": h, "cap": cap, "rest": [round(c - a, 1) for a, c in zip(h, cap)]})
    return out or None


def build(exports, reg_dir):
    reg = load_registry(reg_dir)
    cr = load_cleanroom(reg_dir)
    phases, buckets = load_phases(os.path.join(exports, "v3_phase_quarterly.csv"))

    sec = {("logic", False): {}, ("dram", False): {}, ("logic", True): {}, ("dram", True): {}}
    active = {(p["company"], p["node"]) for p in phases.values() if not is_empty(p["v"])}
    for p in phases.values():
        # a node whose only fab starts in the last year shown still gets its line
        pilot = reg.get(p["id"], {}).get("status", "").startswith("Pilot")   # listed though it has no capacity or tools
        if is_empty(p["v"]) and not pilot and ((p["company"], p["node"]) in active or not starts_in_view(p)):
            continue
        g = reg.get(p["id"], {})
        china = bool(g.get("_china")) or g.get("country") == "China"
        seg = p["segment"] if p["segment"] in ("logic", "dram") else (g.get("segment") or "logic")
        sec[(seg, china)].setdefault(p["company"], []).append(p)

    intel_dev = [b for k, b in buckets.items() if b["label"] == "Intel" and not is_empty(b["v"])]

    def order(names, pref):
        return [c for c in pref if c in names] + sorted(c for c in names if c not in pref)

    sections, totals = [], {}
    for (seg, china), title, sid in [(("logic", False), "Advanced logic, ex-China", "logic"),
                                     (("dram", False), "DRAM, ex-China", "dram"),
                                     (("logic", True), "China logic", "cn-logic"),
                                     (("dram", True), "China DRAM", "cn-dram")]:
        comps = sec[(seg, china)]
        tables, seg_total, comp_recap = [], zero(), []
        for c in order(comps, LOGIC_COMPANIES if seg == "logic" else DRAM_COMPANIES):
            if seg == "logic":
                t, tot = logic_table(c, comps[c], reg, cr, intel_dev if (c == "Intel" and not china) else None)
            else:
                t, tot = dram_table(c, comps[c], reg, cr)
            tables.append(t)
            add(seg_total, tot)
            comp_recap.append({"name": c, "v": rnd(tot)})
        totals[sid] = seg_total
        sections.append({"id": sid, "title": title, "tables": tables, "recap": comp_recap, "total": rnd(seg_total),
                         "hbm": hbm_split(tables, china) if seg == "dram" else None})

    # Buckets not tied to a tracked phase (ex the Intel development row already shown).
    other = []
    for k, b in buckets.items():
        if b["label"] == "Intel" or is_empty(b["v"]):
            continue
        # a company's own research line says so, or it reads as a second line for the whole company
        name = b["label"] + " R&D" if b["fab"].startswith("R&D") else \
            f"{b['label']} {b['fab']} {b['phase']}" if b["fab"] else b["label"]
        other.append({"name": name, "v": rnd(b["v"])})
    other_total = zero()
    for o in other:
        add(other_total, o["v"])

    annual = {}
    for r in read_csv(os.path.join(exports, "v3_annual.csv")):
        if r["basis"] == "total installs":
            annual[r["tool"]] = [fnum(r.get(str(y))) for y in YEARS]
    asml = {"lna": annual.get("EUV Low-NA", [0] * 6), "hna": annual.get("EUV High-NA", [0] * 6),
            "arfi": annual.get("ArFi", [0] * 6)}
    asml["euv"] = [a + b for a, b in zip(asml["lna"], asml["hna"])]

    def tot(*ids):
        t = zero()
        for i in ids:
            add(t, totals[i])
        return t

    tracked = tot("logic", "dram", "cn-logic", "cn-dram")
    grand = add(add(zero(), tracked), other_total)
    summary = {
        "rows": [
            {"name": "Advanced logic, ex-China", "v": rnd(totals["logic"]), "cls": "seg"},
            {"name": "DRAM, ex-China", "v": rnd(totals["dram"]), "cls": "seg"},
            {"name": "Logic + DRAM, ex-China", "v": rnd(tot("logic", "dram")), "cls": "sub"},
            {"name": "China logic", "v": rnd(totals["cn-logic"]), "cls": "seg"},
            {"name": "China DRAM", "v": rnd(totals["cn-dram"]), "cls": "seg"},
            {"name": "Logic incl. China", "v": rnd(tot("logic", "cn-logic")), "cls": "sub"},
            {"name": "DRAM incl. China", "v": rnd(tot("dram", "cn-dram")), "cls": "sub"},
            {"name": "All tracked fabs", "v": rnd(tracked), "cls": "sub"},
        ],
        "other": other,
        "grand": rnd(grand),
        "asml": {m: [round(x, 1) for x in asml[m]] for m in ("euv", "lna", "hna", "arfi")},
    }
    asml_units = build_asml(exports, phases, buckets, annual)
    return {
        "method": build_method(),
        "asml_units": asml_units, "asml_revenue": build_revenue(exports),
        "match_act": build_match_act(exports),
        "history": build_history(exports), "arfi_split": build_arfi_split(exports), "foreign_china": build_foreign_china(exports),
        "changes": build_changes(reg_dir),
        "built": _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "years": YEARS, "sections": sections, "summary": summary,
    }


def build_method():
    """Inputs for the method page's worked N2 example, read from the engine's assumptions (none if absent)."""
    try:
        import yaml
        a2 = yaml.safe_load(open(os.path.join(ROOT, "assumptions", "engine_v2.yaml")))
        a3 = yaml.safe_load(open(os.path.join(ROOT, "assumptions", "engine_v3.yaml")))
        exp = {r["node"]: r for r in read_csv(os.path.join(ROOT, "assumptions", "wfe_litho_exposures.csv"))}
    except Exception:
        return None
    n2 = exp.get("TSMC N2")
    if not n2:
        return None

    def at(path, year):
        best = None
        for y, v in sorted(path.items()):
            if int(y) <= year:
                best = v
        return best

    speed = a3.get("euv_model_speed", {}).get("lna", {}).get("speed") or {}
    for blk in a3.values():
        if isinstance(blk, dict):
            for v in blk.values():
                if isinstance(v, dict) and isinstance(v.get("speed"), dict) and "NXE:3800E" in v["speed"]:
                    speed = v["speed"]
    up = a2["uptime"]
    return {
        "cap": 25, "days": a2["days_per_month"],
        "euv": int(n2["euv_exposures"]), "arfi_best": int(n2["arfi_best_exposures"]), "arfi_std": int(n2["arfi_std_exposures"]),
        "wppd_lna": at(a2["wppd"]["euv_lna"]["logic"], 2026), "avail_lna": up["euv_lna"],
        "wppd_ab": at(a2["wppd"]["arfi_best"]["all"], 2026), "wppd_as": at(a2["wppd"]["arfi_std"]["all"], 2026), "avail_arfi": at(a3["arfi_uptime_from"], 2027),
        "speed": {k: speed[k] for k in ("NXE:3800E", "NXE:3800F", "NXE:4200G") if k in speed},
        "wfe": wfe_snippets(),
    }


def wfe_snippets():
    """Per-node exposure and mask counts, extracted from the WFE model by tools/extract_wfe_snippets.py."""
    f = os.path.join(ROOT, "assumptions", "wfe_method_snippets.json")
    try:
        return json.load(open(f))
    except Exception:
        return None


def yidx(q):
    m = re.fullmatch(r"([1-4])Q(\d\d)", q or "")
    if not m:
        return None
    y = 2000 + int(m.group(2))
    return YEARS.index(y) if y in YEARS else None


def build_asml(exports, phases, buckets, annual):
    """Installs by tool model, grouped by company, for EUV and ArFi."""
    def table(fam_rows, total_by_comp, order_pref, extra_rows):
        comp = {}
        for company, model, i in fam_rows:
            c = comp.setdefault(company, {})
            c.setdefault(model, [0] * len(YEARS))[i] += 1
        for company, t in total_by_comp.items():
            c = comp.setdefault(company, {})
            got = [sum(v[i] for v in c.values()) for i in range(len(YEARS))]
            gap = [round(t[i] - got[i], 2) for i in range(len(YEARS))]
            if any(abs(g) > 0.01 for g in gap):
                c["Model not assigned (history)"] = gap
        groups, grand = [], [0.0] * len(YEARS)
        names = [n for n in order_pref if n in comp] + sorted(n for n in comp if n not in order_pref)
        for company in names:
            models = comp[company]
            rows = [{"name": m, "v": [round(x, 1) for x in v]} for m, v in sorted(models.items(), key=lambda kv: (kv[0].startswith("Model"), kv[0].startswith("EXE"), kv[0]))]
            sub = [round(sum(v[i] for v in models.values()), 1) for i in range(len(YEARS))]
            if not any(sub):
                continue
            grand = [a + b for a, b in zip(grand, sub)]
            groups.append({"name": company, "colour": COMPANY_COLOUR.get(company, "#555"), "rows": rows, "sub": sub})
        for name, v in extra_rows:
            if any(v):
                groups.append({"name": name, "colour": "#555", "rows": [], "sub": [round(x, 1) for x in v]})
                grand = [a + b for a, b in zip(grand, v)]
        return {"groups": groups, "total": [round(x, 1) for x in grand]}

    pref = LOGIC_COMPANIES + DRAM_COMPANIES
    euv = []
    for r in read_csv(os.path.join(exports, "v3_euv_tool_register.csv")):
        i = yidx(r["install_quarter"])
        if i is not None:
            euv.append((r["company"] or r["phase_id"].replace("bucket:", ""), r["model"], i))
    euv_tab = table(euv, {}, pref, [])
    euv_tab["donated"] = donated_rows()

    arfi = []
    for r in read_csv(os.path.join(exports, "v3_arfi_tool_register.csv")):
        i = yidx(r["install_quarter"])
        if i is not None:
            arfi.append((r["company"], r["model"], i))
    tot = {}
    for p in phases.values():
        if any(p["v"]["arfi"]):
            t = tot.setdefault(p["company"], [0.0] * len(YEARS))
            tot[p["company"]] = [a + b for a, b in zip(t, p["v"]["arfi"])]
    placed = {c for c, _, _ in arfi}   # untracked-fab buckets carry models too, so they get rows like a company
    extra = []
    for b in buckets.values():
        if b["label"] == "Intel" or not any(b["v"]["arfi"]):
            continue
        if b["label"] in placed:
            tot[b["label"]] = [x + y for x, y in zip(tot.get(b["label"], [0.0] * len(YEARS)), b["v"]["arfi"])]
        else:
            extra.append((b["label"], b["v"]["arfi"]))
    arfi_tab = table(arfi, tot, pref, extra)
    return {"euv": euv_tab, "arfi": arfi_tab,
            "asml": {"euv": [a + b for a, b in zip(annual.get("EUV Low-NA", [0] * 6), annual.get("EUV High-NA", [0] * 6))],
                     "arfi": annual.get("ArFi", [0] * 6)}}


def build_revenue(exports):
    """ASML revenue by line and tool model: years 2019-2030 and quarters 1Q22-4Q28 (EUR m), or None without the export."""
    path = os.path.join(exports, "v3_asml_revenue.csv")
    if not os.path.exists(path):
        return None
    num = lambda x: float(x) if x else None
    periods, years, quarters = {}, [], []
    for r in read_csv(path):
        p = r["period"]
        if p not in periods:
            periods[p] = {"status": r["status"], "lines": {}}
            (quarters if "Q" in p else years).append(p)
        periods[p]["lines"][r["line"]] = [num(r["units"]), num(r["revenue_eur_m"]), num(r["price_eur_m"])]
    models, wph = {}, {r["model"]: r["wph"] for r in read_csv(os.path.join(ROOT, "assumptions", "asml_tool_prices.csv"))}
    for r in read_csv(os.path.join(exports, "v3_euv_tool_register.csv")):   # a model sold with and without its upgrade shows both speeds
        if r["install_quarter"].startswith("4Q27") and r["model"] in wph and r["spec_wph"] and float(r["spec_wph"]) < float(wph[r["model"]].split("–")[-1]):
            wph[r["model"]] = r["spec_wph"].split(".")[0] + "–" + wph[r["model"]].split("–")[-1]
    for r in read_csv(os.path.join(exports, "v3_asml_revenue_by_model.csv")):
        m = models.setdefault(r["model"], {"family": r["family"], "wph": wph.get(r["model"]), "p": {}})
        m["p"][r["period"]] = [num(r["units"]), num(r["price_eur_m"]), num(r["revenue_eur_m"])]
    guide = {r["item"]: num(r["4Q26"]) for r in read_csv(os.path.join(ROOT, "assumptions", "asml_revenue_inputs.csv")) if r["group"] == "guidance"}
    regions, path = None, os.path.join(exports, "v3_asml_revenue_by_region.csv")
    if os.path.exists(path):
        regions = {"names": [], "p": {}}
        for r in read_csv(path):
            if r["region"] not in regions["names"]:
                regions["names"].append(r["region"])
            regions["p"].setdefault(r["period"], {}).setdefault(r["measure"], {})[r["region"]] = float(r["revenue_eur_m"])
    return {"years": sorted(years), "quarters": sorted(quarters, key=lambda q: (q[2:], q[0])), "p": periods, "models": models, "guide": guide, "regions": regions}


def build_match_act(exports):
    """MATCH Act scenario (engine/match_act.py): {line: {year: [units, EUR m]}}, or None without the export."""
    path = os.path.join(exports, "v3_match_act.csv")
    if not os.path.exists(path):
        return None
    out = {}
    for r in read_csv(path):
        out.setdefault(r["line"], {})[r["year"]] = [int(r["units"]) if r["units"] else None, float(r["revenue_eur_m"])]
    return out


def build_history(exports):
    """Annual EUV (Low-NA, High-NA) and immersion installs from 2019 to the last shown year."""
    rows = {}
    for r in read_csv(os.path.join(exports, "v3_annual.csv")):
        if r["basis"] == "total installs":
            rows[r["tool"]] = r
    years = [y for y in range(2019, YEARS[-1] + 1)]
    get = lambda t: [round(float(rows[t].get(str(y)) or 0), 1) if t in rows else 0 for y in years]
    return {"years": years, "lna": get("EUV Low-NA"), "hna": get("EUV High-NA"), "arfi": get("ArFi"),
            "reported_to": "3Q26"}


def build_arfi_split(exports):
    """Reported immersion units by year (2019 on) for EUV customers, China and other fabs, with each group's models."""
    out = {}
    for r in read_csv(os.path.join(exports, "v3_arfi_tool_register.csv")):
        y = 2000 + int(r["install_quarter"][-2:])
        if y > 2025:
            continue
        g = "fo" if r["china"] and r["company"].startswith(FOREIGN) else "cn" if r["china"] else "oth" if r["company"].startswith("Other fabs") else "euv"
        m = out.setdefault(y, {}).setdefault(g, {})
        m[r["model"]] = m.get(r["model"], 0) + 1
    return [{"y": y, **{g: sorted(out[y].get(g, {}).items(), key=lambda kv: -kv[1]) for g in ("euv", "cn", "fo", "oth")}} for y in sorted(out)]


def build_foreign_china(exports):
    """Immersion tools at foreign-owned fabs in China by site: before 2019, then every year to 2030."""
    years = list(range(2019, YEARS[-1] + 1))
    reg = [r for r in read_csv(os.path.join(exports, "v3_arfi_tool_register.csv")) if r["china"] and r["company"].startswith(FOREIGN)]
    rows = [{"name": s["site"], "pre": int(s["before_2019"]),
             "v": [sum(r["phase_id"].startswith(tuple(s["phase_match"].split("|"))) and r["install_quarter"].endswith(str(y)[-2:]) for r in reg) for y in years]}
            for s in read_csv(os.path.join(ROOT, "data", "registry", "china", "foreign_owned_arfi.csv"))]
    assert sum(sum(r["v"]) for r in rows) == sum(2000 + int(r["install_quarter"][-2:]) <= years[-1] for r in reg), "a foreign-owned site in China has no row"
    return {"years": years, "rows": rows}


def build_changes(registry):
    """Public change log (curated) plus counts from the registry change log."""
    log = read_csv(os.path.join(ROOT, "data", "site", "changelog.csv")) if os.path.exists(os.path.join(ROOT, "data", "site", "changelog.csv")) else []
    log = sorted(log, key=lambda r: r["date"], reverse=True)   # newest first, wherever the entry sits in the file
    ups = read_csv(os.path.join(registry, "updates_applied.csv"))
    from urllib.parse import urlparse
    dom = {}
    for r in ups:
        u = (r.get("source_url") or "").strip()
        if u.startswith("http"):
            d = urlparse(u).netloc.replace("www.", "")
            dom[d] = dom.get(d, 0) + 1
    top = sorted(dom.items(), key=lambda kv: -kv[1])[:12]
    return {"log": log, "stats": {"changes": len(ups), "phases": len({r["phase_id"] for r in ups}),
            "with_url": sum(dom.values()), "domains": len(dom), "top": top}}


def render(data, out):
    def rd(n):
        with open(os.path.join(SRC, n), encoding="utf-8") as f:
            return f.read()
    html = rd("forecast.html")
    html = html.replace("/*__CSS__*/", rd("forecast.css"))
    html = html.replace("/*__JS__*/", rd("forecast.js"))
    wm = os.path.join(SRC, "worldmap.json")
    html = html.replace("/*__MAP__*/", ("window.WMAP=" + rd("worldmap.json").strip() + ";") if os.path.exists(wm) else "")
    html = html.replace("/*__DATA__*/", "window.FC=" + json.dumps(data, separators=(",", ":")) + ";")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--exports", default=os.path.join(ROOT, "exports"))
    ap.add_argument("--registry", default=os.path.join(ROOT, "data", "registry"))
    ap.add_argument("--out", default=os.path.join(ROOT, "site_build", "forecast", "index.html"))
    ap.add_argument("--json", help="also write the data as JSON here")
    a = ap.parse_args()
    data = build(a.exports, a.registry)
    if a.json:
        with open(a.json, "w") as f:
            json.dump(data, f, indent=1)
    render(data, a.out)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
