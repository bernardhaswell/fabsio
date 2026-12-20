(function () {
  "use strict";
  var D = window.FC, Y = D.years;
  var MET = [
    { k: "cap", n: "Capacity", band: "Capacity · kwspm year-end" },
    { k: "euv", n: "EUV all", band: "EUV installs · all" },
    { k: "lna", n: "Low-NA", band: "EUV Low-NA" },
    { k: "hna", n: "High-NA", band: "EUV High-NA" },
    { k: "arfi", n: "ArFi", band: "ArFi (immersion)" }
  ];
  var TABS = [
    { id: "overview", n: "Overview" },
    { id: "logic", n: "Logic" },
    { id: "dram", n: "DRAM" },
    { id: "cn-logic", n: "China logic" },
    { id: "cn-dram", n: "China DRAM" },
    { id: "asml", n: "ASML units" },
    { id: "method", n: "Method" }
  ];
  var narrow = window.matchMedia("(max-width: 800px)").matches;
  var st = { tab: (location.hash || "#overview").slice(1), sel: narrow ? { cap: 1 } : { cap: 1, euv: 1 }, rows: false, q: "", open: {} };
  if (!TABS.some(function (t) { return t.id === st.tab; })) st.tab = "overview";

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(x, k) {
    if (x == null || Math.abs(x) < 0.05) return "–";
    if (k === "cap") return Math.abs(x) >= 100 ? Math.round(x).toLocaleString("en-US") : (Math.round(x * 10) / 10).toString();
    var r = Math.round(x * 10) / 10;
    return Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1);
  }
  function mets() { var r = MET.filter(function (m) { return st.sel[m.k]; }); return r.length ? r : [MET[0]]; }
  function sum(a) { return a.reduce(function (s, x) { return s + (x || 0); }, 0); }

  // ---------- shared table pieces
  var LEFT_LOGIC = [["fab", "Fab", "fab c-fab"], ["node", "Node", "dim c-node opt"], ["hvm", "Tool → HVM", "hvm c-hvm opt"]];
  function colcls(c) { return c[2].split(" ").filter(function (x) { return x.indexOf("c-") === 0 || x === "opt"; }).join(" "); }
  function head(left) {
    var ms = mets(), t = el("thead"), b = el("tr", "band"), h = el("tr");
    b.appendChild(el("th", "l stick", ""));
    for (var i = 1; i < left.length; i++) b.appendChild(el("th", colcls(left[i]), ""));
    ms.forEach(function (m) {
      var th = el("th", "m", esc(m.band)); th.colSpan = Y.length; b.appendChild(th);
    });
    left.forEach(function (c, i) { h.appendChild(el("th", "l " + colcls(c) + (i === 0 ? " stick" : ""), esc(c[1]))); });
    ms.forEach(function (m) {
      Y.forEach(function (y, j) { h.appendChild(el("th", "n" + (j === 0 ? " g" : ""), String(y))); });
    });
    t.appendChild(b); t.appendChild(h); return t;
  }
  function numCells(tr, v) {
    mets().forEach(function (m) {
      var a = v[m.k] || [];
      Y.forEach(function (y, j) { var x = a[j]; tr.appendChild(el("td", "n " + (j === 0 ? "g " : "") + (x && Math.abs(x) >= 0.05 ? "" : "z"), fmt(x, m.k))); });
    });
  }
  function labelRow(cls, label, left, v) {
    var tr = el("tr", cls), td = el("td", "l stick " + colcls(left[0]), label);
    if (left.length > 1) td.colSpan = 1;
    tr.appendChild(td);
    for (var i = 1; i < left.length; i++) tr.appendChild(el("td", colcls(left[i])));
    numCells(tr, v); return tr;
  }
  function match(r) {
    if (!st.q) return true;
    var s = (r.fab + " " + r.loc + " " + r.phase + " " + r.node + " " + r.status).toLowerCase();
    return s.indexOf(st.q) >= 0;
  }

  // ---------- company table (logic or DRAM)
  function companyCard(t, open) {
    var d = el("details", "card"); if (open) d.open = true;
    var k = t.total;
    var s = el("summary", "",
      '<span class="chev">›</span><span class="dot" style="background:' + t.colour + '"></span>' + esc(t.company) +
      '<span class="k"><span>2030 cap <b>' + fmt(k.cap[5], "cap") + '</b></span><span class="o">EUV 2030 <b>' + fmt(k.euv[5], "euv") +
      '</b></span><span class="o">ArFi 2030 <b>' + fmt(k.arfi[5], "arfi") + "</b></span></span>");
    d.appendChild(s);
    var wrap = el("div", "scroll"), tb = el("table");
    tb.appendChild(head(LEFT_LOGIC));
    var body = el("tbody"), any = false;
    // Logic: one group per node family. DRAM: regroup the fab-ordered rows by fab.
    var groups = t.groups;
    if (t.kind === "dram") {
      var byFab = {}, order = [];
      t.groups[0].rows.forEach(function (r) {
        if (!byFab[r.fab]) { byFab[r.fab] = []; order.push(r.fab); }
        byFab[r.fab].push(r);
      });
      var fabRecap = {}; (t.recaps.filter(function (x) { return x.title === "By fab"; })[0] || { rows: [] }).rows.forEach(function (x) { fabRecap[x.name] = x.v; });
      groups = order.map(function (f) { return { name: f, rows: byFab[f], sub: fabRecap[f] }; });
    }
    groups.forEach(function (g) {
      var shown = g.rows.filter(match);
      if (st.q && !shown.length) return;
      any = true;
      var key = t.company + "|" + g.name, open = st.q ? true : (st.open[key] != null ? st.open[key] : st.rows);
      var head = labelRow("sub grp", '<span class="tg">' + (open ? "−" : "+") + "</span>" + esc(g.name) + '<span class="cnt">' + g.rows.length + "</span>", LEFT_LOGIC, g.sub);
      head.onclick = function () { st.open[key] = !open; render(true); };
      body.appendChild(head);
      if (open) shown.forEach(function (r) {
        var tr = el("tr", "kid");
        LEFT_LOGIC.forEach(function (c, i) {
          var v = r[c[0]] || "";
          if (c[0] === "fab" && /unannounced/i.test(v)) v = esc(v) + '<span class="tag">est.</span>'; else v = esc(v);
          if (c[0] === "fab") v += '<span class="ph">' + [r.phase, r.loc, r.status].filter(Boolean).map(esc).join(" · ") + "</span>";
          if (c[0] === "hvm") v = '<span class="ft">' + esc(r.ft || "–") + "</span> → " + esc(r.hvm || "–");
          if (c[0] === "node") v = esc(r.node);
          tr.appendChild(el("td", "l " + c[2] + (i === 0 ? " stick" : ""), v));
        });
        numCells(tr, r.v); body.appendChild(tr);
      });
    });
    if (!any) return null;
    t.recaps.forEach(function (rc) {
      if (rc.title === "By fab" || (t.kind === "logic" && rc.title === "By node")) return;
      var tr = el("tr", "rh"); var td = el("td", "l stick", esc(rc.title)); tr.appendChild(td);
      for (var i = 1; i < LEFT_LOGIC.length; i++) tr.appendChild(el("td", colcls(LEFT_LOGIC[i])));
      numCells(tr, blank()); body.appendChild(tr);
      rc.rows.forEach(function (r) { body.appendChild(labelRow("rc", "+ " + esc(r.name), LEFT_LOGIC, r.v)); });
    });
    body.appendChild(labelRow("tot", "= " + esc(t.company) + (t.kind === "logic" ? " advanced logic" : " DRAM"), LEFT_LOGIC, t.total));
    tb.appendChild(body); wrap.appendChild(tb); d.appendChild(wrap);
    return d;
  }
  function blank() { var o = {}; MET.forEach(function (m) { o[m.k] = []; }); return o; }

  // ---------- simple named-row table (summaries)
  var LEFT_ONE = [["name", "", "fab c-one"]];
  function namedTable(rows, totalRow, extra) {
    var wrap = el("div", "scroll"), tb = el("table", "one");
    tb.appendChild(head(LEFT_ONE));
    var body = el("tbody");
    rows.forEach(function (r) { body.appendChild(labelRow(r.cls === "sub" ? "sub" : "", esc(r.name), LEFT_ONE, r.v)); });
    (extra || []).forEach(function (r) { body.appendChild(labelRow(r.cls || "rc", esc(r.name), LEFT_ONE, r.v)); });
    if (totalRow) body.appendChild(labelRow("tot grand", esc(totalRow.name), LEFT_ONE, totalRow.v));
    tb.appendChild(body); wrap.appendChild(tb); return wrap;
  }

  function companySummary(s) {
    var wrap = el("div", "scroll"), tb = el("table", "one");
    tb.appendChild(head(LEFT_ONE));
    var body = el("tbody");
    s.tables.forEach(function (t) {
      var key = "s|" + s.id + "|" + t.company, open = st.open[key] != null ? st.open[key] : st.rows;
      var parts = t.kind === "logic" ? t.groups.map(function (g) { return { name: g.name, v: g.sub }; })
        : ((t.recaps.filter(function (x) { return x.title === "By fab"; })[0] || { rows: [] }).rows);
      var tr = labelRow("sub grp", '<span class="tg">' + (open ? "−" : "+") + '</span><span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:' + t.colour + '"></span>' + esc(t.company), LEFT_ONE, t.total);
      tr.onclick = function () { st.open[key] = !open; render(true); };
      body.appendChild(tr);
      if (open) parts.forEach(function (p) { body.appendChild(labelRow("kid", esc(p.name), LEFT_ONE, p.v)); });
    });
    body.appendChild(labelRow("tot grand", "= " + esc(s.title), LEFT_ONE, s.total));
    tb.appendChild(body); wrap.appendChild(tb); return wrap;
  }

  // ---------- views
  function section(id) {
    var s = D.sections.filter(function (x) { return x.id === id; })[0], f = document.createDocumentFragment();
    f.appendChild(el("h2", "", esc(s.title)));
    var note = id.indexOf("logic") >= 0
      ? "Each foundry by node family, newest first. Tap + on a node to see its fab phases."
      : "Each vendor by fab. Tap + on a fab to see its phases. A recap by node and the vendor total follow.";
    f.appendChild(el("div", "note", note));
    var c = el("div", "card"); c.appendChild(el("div", "", ""));
    var sum_ = el("details", "card"); sum_.open = true;
    sum_.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(s.title) + " by company"));
    sum_.appendChild(companySummary(s));
    f.appendChild(sum_);
    s.tables.forEach(function (t, i) { var card = companyCard(t, i === 0 || !!st.q); if (card) f.appendChild(card); });
    return f;
  }

  function overview() {
    var f = document.createDocumentFragment(), S = D.summary, g = S.grand;
    var k = el("div", "kpis");
    [["EUV 2026", g.euv[1], "65 = ASML guide"], ["EUV 2027", g.euv[2], "Low-NA + High-NA"], ["EUV 2028", g.euv[3], "Low-NA + High-NA"],
     ["EUV 2030", g.euv[5], "High-NA " + fmt(g.hna[5], "hna")], ["ArFi 2028", g.arfi[3], "ASML maximum"], ["ArFi 2030", g.arfi[5], "supply-capped"]]
      .forEach(function (x) { k.appendChild(el("div", "kpi", '<div class="n">' + x[0] + '</div><div class="v">' + fmt(x[1], "euv") + '</div><div class="s">' + x[2] + "</div>")); });
    f.appendChild(k);
    f.appendChild(el("h2", "", "Totals"));
    f.appendChild(el("div", "note", "Segment totals, then the buckets for fabs not yet tracked. The grand total equals ASML's unit totals (shown in italics for EUV and ArFi)."));
    var card = el("div", "card");
    var extra = S.other.map(function (o) { return { name: "+ " + o.name, v: o.v, cls: "rc" }; });
    var asml = blank(); asml.euv = S.asml.euv; asml.lna = S.asml.lna; asml.hna = S.asml.hna; asml.arfi = S.asml.arfi;
    var wrap = namedTable(S.rows, { name: "= All installs (all fabs and buckets)", v: g }, extra);
    var tbody = wrap.querySelector("tbody"); tbody.appendChild(labelRow("asml", "ASML units (model total)", LEFT_ONE, asml));
    card.appendChild(wrap); f.appendChild(card);
    D.sections.forEach(function (s) {
      var d = el("details", "card"); d.open = true;
      d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(s.title) + ' by company<span class="k"><span>2030 cap <b>' + fmt(s.total.cap[5], "cap") + "</b></span></span>"));
      d.appendChild(namedTable(s.recap, { name: "= " + s.title, v: s.total }));
      f.appendChild(d);
    });
    return f;
  }

  function unitsTable(T, asmlRow, title) {
    var d = el("details", "card"); d.open = true;
    d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(title)));
    var wrap = el("div", "scroll"), tb = el("table", "one"), th = el("thead"), h = el("tr");
    h.appendChild(el("th", "l stick c-one", "Company / model"));
    Y.forEach(function (y, j) { h.appendChild(el("th", "n" + (j === 0 ? " g" : ""), String(y))); });
    th.appendChild(h); tb.appendChild(th);
    var body = el("tbody");
    function row(cls, label, v) {
      var tr = el("tr", cls); tr.appendChild(el("td", "l stick c-one", label));
      Y.forEach(function (y, j) { tr.appendChild(el("td", "n " + (j === 0 ? "g " : "") + (v[j] ? "" : "z"), fmt(v[j], "euv"))); });
      body.appendChild(tr);
    }
    T.groups.forEach(function (g) {
      var key = "u|" + title + "|" + g.name, open = st.open[key] != null ? st.open[key] : st.rows, can = g.rows.length > 0;
      row("sub grp", (can ? '<span class="tg">' + (open ? "−" : "+") + "</span>" : '<span class="tg" style="visibility:hidden">+</span>') +
        '<span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:' + g.colour + '"></span>' + esc(g.name), g.sub);
      if (can) body.lastChild.onclick = function () { st.open[key] = !open; render(true); };
      if (open) g.rows.forEach(function (r) { row("kid", esc(r.name), r.v); });
    });
    row("tot grand", "= Total", T.total);
    row("asml", "ASML units (model total)", asmlRow);
    tb.appendChild(body); wrap.appendChild(tb); d.appendChild(wrap); return d;
  }

  function asmlView() {
    var f = document.createDocumentFragment(), U = D.asml_units;
    f.appendChild(el("h2", "", "ASML units by company and tool model"));
    f.appendChild(el("div", "note", "Every EUV tool is tracked individually with its exact model, set by its order quarter plus lead time. ArFi models follow ASML's roadmap by install year; China gets the export-controlled NXT:1980i/1970i from 3Q25. ArFi history before the forecast has no model split."));
    f.appendChild(unitsTable(U.euv, U.asml.euv, "EUV (Low-NA and High-NA) installs"));
    f.appendChild(unitsTable(U.arfi, U.asml.arfi, "ArFi (immersion) installs"));
    return f;
  }

  function kv(obj, fmtf) {
    if (!obj) return "";
    return Object.keys(obj).map(function (k) { return "<td>" + esc(k) + "</td><td>" + esc(fmtf ? fmtf(obj[k]) : obj[k]) + "</td>"; }).join("");
  }
  function stepTable(title, rows) {
    var years = {}; rows.forEach(function (r) { Object.keys(r[1] || {}).forEach(function (y) { years[y] = 1; }); });
    var ys = Object.keys(years).sort();
    var h = "<table><thead><tr><th class='l stick'>" + esc(title) + "</th>" + ys.map(function (y) { return "<th>" + y + "+</th>"; }).join("") + "</tr></thead><tbody>";
    rows.forEach(function (r) {
      var last = "";
      h += "<tr><td class='l stick fab'>" + esc(r[0]) + "</td>" + ys.map(function (y) { if (r[1] && r[1][y] != null) last = r[1][y]; return "<td>" + esc(r[1] && r[1][y] != null ? r[1][y] : (last === "" ? "–" : "")) + "</td>"; }).join("") + "</tr>";
    });
    return h + "</tbody></table>";
  }
  function methodView() {
    var M = D.method, f = document.createDocumentFragment();
    f.appendChild(el("h2", "", "How the forecast is built"));
    var p = el("div", "card");
    p.innerHTML = '<div style="padding:14px 16px;line-height:1.6;color:var(--tx2);max-width:900px">' +
      "<p><b style='color:var(--tx)'>Capacity first.</b> Every fab phase has a first-tool date, an HVM date and a year-end capacity path (kwspm). Sources, in order: the internal model for logic and DRAM timing, Process Window for DRAM capacity, then company and press sources. Conversions are explicit records that drain the source line, so nothing is counted twice.</p>" +
      "<p><b style='color:var(--tx)'>Tools from capacity.</b> For each phase and quarter: tools needed = capacity × 1,000 × exposures ÷ (wafers per tool-day × 30.4 days × availability). Exposures per layer come only from the WFE model. Wafers per tool-day follow the tool's own model speed at install, so an older tool keeps its slower speed. Tools are whole units, rounded up per phase, and land ahead of HVM over at most six quarters for new phases.</p>" +
      "<p><b style='color:var(--tx)'>ASML as the frame.</b> History to 3Q26 equals ASML's reported units, with every shipped tool placed in a fab. Forecast installs are capped by ASML supply (limits, not targets). Immersion demand runs above supply from 2027, so China and the EUV fabs are served first and the rest queue.</p>" +
      "<p><b style='color:var(--tx)'>Availability.</b> EUV Low-NA: 90% uptime × 0.9 utilisation = 0.81. High-NA: 0.70. ArFi: 0.95.</p></div>";
    f.appendChild(p);

    f.appendChild(el("h2", "", "Exposures per wafer (WFE model)"));
    var c = el("div", "card"), w = el("div", "scroll");
    var h = "<table><thead><tr><th class='l stick'>Node</th><th class='l'>Segment</th><th class='l'>WFE row</th><th>EUV Low-NA</th><th>High-NA</th><th>ArFi</th></tr></thead><tbody>";
    M.layers.forEach(function (r) {
      h += "<tr><td class='l stick fab'>" + esc(r.node) + "</td><td class='l dim'>" + esc(r.segment) + "</td><td class='l dim'>" + esc(r.wfe) + (r.proxy ? "<span class='tag'>proxy</span>" : "") + "</td><td>" + esc(r.euv) + "</td><td>" + esc(r.hna) + "</td><td>" + esc(r.arfi) + "</td></tr>";
    });
    w.innerHTML = h + "</tbody></table>"; c.appendChild(w); f.appendChild(c);

    f.appendChild(el("h2", "", "Tool speed by install year (wafers per hour)"));
    c = el("div", "card"); w = el("div", "scroll");
    w.innerHTML = stepTable("Tool", [["EUV Low-NA (3800E → 3800F → 4200G → 4200H)", M.euv_wph], ["EUV High-NA (EXE:5200B → 5200C → 5200D → 5400E)", M.hna_wph], ["ArFi ex-China (2100i → 2150i → 330 wph)", M.arfi_wph], ["ArFi China (NXT:1980i export variant)", M.arfi_china_wph ? { "2025": M.arfi_china_wph } : null]]);
    c.appendChild(w); f.appendChild(c);

    f.appendChild(el("h2", "", "Wafers per tool-day at reference speed"));
    c = el("div", "card"); w = el("div", "scroll");
    var wp = M.wppd || {}, rows = [];
    Object.keys(wp).forEach(function (fam) { Object.keys(wp[fam]).forEach(function (seg) { rows.push([fam.replace("euv_lna", "EUV Low-NA").replace("euv_hna", "EUV High-NA").replace("arfi_best", "ArFi critical").replace("arfi_std", "ArFi standard") + " · " + seg, wp[fam][seg]]); }); });
    w.innerHTML = stepTable("Family", rows); c.appendChild(w); f.appendChild(c);

    f.appendChild(el("h2", "", "ASML supply limits (units per year)"));
    c = el("div", "card"); w = el("div", "scroll");
    w.innerHTML = stepTable("Limit", [["EUV Low-NA", M.caps.euv_lna], ["EUV High-NA", M.caps.euv_hna], ["ArFi", M.caps.arfi], ["ArFi: China first claim", M.arfi_china_first]]);
    c.appendChild(w); f.appendChild(c);
    return f;
  }

  // ---------- chrome
  function render(keep) {
    var y = window.scrollY, m = document.getElementById("main"), openCards = {};
    m.querySelectorAll("details.card").forEach(function (d, i) { openCards[i] = d.open; });
    m.innerHTML = "";
    var v = st.tab === "overview" ? overview() : st.tab === "asml" ? asmlView() : st.tab === "method" ? methodView() : section(st.tab);
    m.appendChild(v);
    if (keep) { m.querySelectorAll("details.card").forEach(function (d, i) { if (openCards[i] != null) d.open = openCards[i]; }); window.scrollTo(0, y); }
    document.getElementById("metrics").style.visibility = (st.tab === "asml" || st.tab === "method") ? "hidden" : "visible";
  }
  function seg(id, items, key, role) {
    var n = document.getElementById(id); n.innerHTML = "";
    items.forEach(function (it) {
      var b = el("button", "", esc(it.n)); b.setAttribute("role", role);
      b.setAttribute(role === "tab" ? "aria-selected" : "aria-checked", String(st[key] === it.id));
      b.onclick = function () { st[key] = it.id; if (key === "tab") history.replaceState(null, "", "#" + it.id); seg(id, items, key, role); render(); window.scrollTo(0, 0); };
      n.appendChild(b);
    });
  }
  document.getElementById("built").textContent = "Model run " + D.built + " · 2025–2030";
  seg("tabs", TABS, "tab", "tab");
  function chips() {
    var n = document.getElementById("metrics"); n.innerHTML = "";
    var all = MET.every(function (m) { return st.sel[m.k]; });
    var a = el("button", "", "All"); a.setAttribute("aria-checked", String(all));
    a.onclick = function () { st.sel = {}; if (!all) MET.forEach(function (m) { st.sel[m.k] = 1; }); else st.sel = { cap: 1 }; chips(); render(true); };
    n.appendChild(a);
    MET.forEach(function (m) {
      var b = el("button", "", esc(m.n)); b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", String(!!st.sel[m.k]));
      b.onclick = function () { if (st.sel[m.k]) delete st.sel[m.k]; else st.sel[m.k] = 1; if (!Object.keys(st.sel).length) st.sel.cap = 1; chips(); render(true); };
      n.appendChild(b);
    });
  }
  chips();
  var rb = document.getElementById("rows"); rb.onchange = function () { st.rows = rb.checked; st.open = {}; render(true); };
  var q = document.getElementById("q"), tmr;
  q.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { st.q = q.value.trim().toLowerCase(); render(); }, 120); };
  window.addEventListener("hashchange", function () {
    var t = (location.hash || "#overview").slice(1);
    if (t !== st.tab && TABS.some(function (x) { return x.id === t; })) { st.tab = t; seg("tabs", TABS, "tab", "tab"); render(); }
  });
  render();
})();
