(function () {
  "use strict";
  var D = window.FC, Y = D.years;
  var MET = [
    { k: "cap", n: "Capacity", band: "Capacity · kwpm year-end" },
    { k: "euv", n: "EUV all", band: "EUV installs · all" },
    { k: "lna", n: "Low-NA", band: "EUV Low-NA" },
    { k: "hna", n: "High-NA", band: "EUV High-NA" },
    { k: "arfi", n: "ArFi", band: "ArFi (immersion)" }
  ];
  var TABS = [
    { id: "overview", n: "Overview" },
    { id: "logic", n: "Logic" },
    { id: "dram", n: "DRAM" },
    { id: "cn-logic", n: "China Logic" },
    { id: "cn-dram", n: "China DRAM" },
    { id: "asml", n: "ASML" },
    { id: "match", n: "MATCH Act" },
    { id: "updates", n: "Updates" },
    { id: "method", n: "Method" },
    { id: "disclaimer", n: "Disclaimer" }
  ];
  var narrow = window.matchMedia("(max-width: 800px)").matches;
  var st = { tab: (location.hash || "#overview").slice(1), sel: narrow ? { cap: 1 } : { cap: 1, euv: 1 }, rows: false, q: "", open: {} };
  if (!TABS.some(function (t) { return t.id === st.tab; })) st.tab = "overview";

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(x, k) {
    if (x == null || Math.abs(x) < 0.05) return "–";
    if (k === "rev") return x.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); // revenue: always one decimal
    if (k === "cap") { var c = Math.round(x); return c === 0 ? "–" : c.toLocaleString("en-US"); }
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
  function companyCard(t, open, ci, warm) {
    var d = el("details", "card"); if (open) d.open = true;
    var k = t.total;
    var s = el("summary", "",
      '<span class="chev">›</span><span class="dot" style="background:' + (CO[t.company] || CO.Other) + '"></span>' + esc(t.company));
    d.appendChild(s);
    var vk = "v|" + t.company, tlv = !!st.open[vk];
    var vt = el("div", "vt");
    [["Table", false], ["Timeline", true]].forEach(function (o) {
      var b = el("button", "", o[0]); b.setAttribute("aria-pressed", String(tlv === o[1]));
      b.onclick = function () { st.open[vk] = o[1]; render(true); };
      vt.appendChild(b);
    });
    d.appendChild(vt);
    if (tlv) { d.appendChild(cardTimeline(t, ci || 0, !!warm)); return d; }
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
          if (c[0] === "fab") v += '<span class="ph">' + [r.phase, r.loc, r.status].filter(Boolean).map(esc).join(" · ") + "</span>" + (r.buyer ? '<span class="ph">' + esc(r.buyer) + "</span>" : "");
          if (c[0] === "hvm") v = !r.ft && !r.hvm && /^Pilot/.test(r.status) ? '<span class="ft">' + esc(r.status) + "</span>" : '<span class="ft">' + esc(r.ft || "–") + "</span> → " + esc(r.hvm || "–");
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
    body.appendChild(labelRow("tot", "= " + esc(t.company), LEFT_LOGIC, t.total));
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
      var tr = labelRow("sub grp", '<span class="tg">' + (open ? "−" : "+") + '</span><span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:' + (CO[t.company] || CO.Other) + '"></span>' + esc(t.company), LEFT_ONE, t.total);
      tr.onclick = function () { st.open[key] = !open; render(true); };
      body.appendChild(tr);
      if (open) parts.forEach(function (p) { body.appendChild(labelRow("kid", esc(p.name), LEFT_ONE, p.v)); });
    });
    body.appendChild(labelRow("tot grand", "= Total", LEFT_ONE, s.total));
    tb.appendChild(body); wrap.appendChild(tb); return wrap;
  }

  // ---------- views

  var HERO_TXT = {
    "logic": ["Advanced logic", "Outside China. Leading-edge foundry and IDM capacity at 7 nm-class and below, with the EUV and immersion scanners it implies."],
    "dram": ["DRAM", "Outside China. Capacity by maker and node, from 1z to 0b, with the EUV layers each node adds."],
    "cn-logic": ["Logic in China", "Advanced logic built without EUV. Every critical layer runs on export-licensed immersion tools."],
    "cn-dram": ["DRAM in China", "Memory capacity in China, including foreign-owned fabs, on immersion only."]
  };
  function sum6(a) { return (a || []).reduce(function (x, y) { return x + (y || 0); }, 0); }
  function coColour(name, i, warm) { return CO[name] || (warm ? ramp(45, 6) : ramp(250, 6))[Math.min(i, 5)]; }
  function pageHero(s) {
    var T = s.total, t5 = T.cap.length - 1, warm = s.id.indexOf("cn") === 0, hx = HERO_TXT[s.id] || [s.title, ""];
    var lead = s.tables.slice().sort(function (a, b) { return b.total.cap[t5] - a.total.cap[t5]; })[0];
    var share = T.cap[t5] ? Math.round(100 * lead.total.cap[t5] / T.cap[t5]) : 0;
    var c1 = warm ? "#dd8123" : s.id === "dram" ? "#8b7cf6" : "#2a71e5";
    var tiles = [["Capacity", fmt(T.cap[0], "cap") + "<em>→</em>" + fmt(T.cap[t5], "cap"), "kwpm, end-" + Y[0] + " to end-" + Y[t5] + " · " + (T.cap[0] ? mult(T.cap) : ""), spark(T.cap, c1, "line", "cap")]];
    if (sum6(T.euv)) tiles.push(["EUV installs", fmt(sum6(T.euv), "euv"), "units " + Y[0] + "–" + Y[t5] + (sum6(T.hna) ? " · High-NA " + fmt(sum6(T.hna), "euv") : ""), spark(T.euv, "#3987e6", "bar", "euv")]);
    tiles.push(["Immersion installs", fmt(sum6(T.arfi), "arfi"), "units " + Y[0] + "–" + Y[t5], spark(T.arfi, "#dd8123", "bar", "arfi")]);
    var shares = s.tables.map(function (t, i) { return [t.company, T.cap[t5] ? t.total.cap[t5] / T.cap[t5] : 0, coColour(t.company, i, warm)]; }).filter(function (x) { return x[1] > 0.004; }).sort(function (a, b) { return b[1] - a[1]; });
    var bar = '<div class="shr">' + shares.map(function (x) { return '<i style="flex:' + x[1] + ';background:' + x[2] + '" title="' + esc(x[0]) + '"></i>'; }).join("") + "</div>" +
      '<div class="shl">' + shares.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + esc(x[0]) + " <b>" + Math.round(100 * x[1]) + "%</b></span>"; }).join("") + "</div>";
    tiles.push(["Share of " + Y[t5] + " capacity", esc(lead.company) + " <em></em>" + share + "%", "largest of " + s.tables.length + " companies", bar]);
    var h = el("div", "hero" + (warm ? " warm" : ""));
    h.innerHTML = '<div class="hl">' + esc(hx[0]) + "<span>" + esc(hx[1]) + "</span></div>" +
      '<div class="tiles" style="grid-template-columns:repeat(' + tiles.length + ',minmax(0,1fr))">' + tiles.map(function (t) { return '<div class="tile"><div class="k">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="s">' + t[2] + "</div>" + t[3] + "</div>"; }).join("") + "</div>";
    return h;
  }
  function sectionCharts(s) {
    var f = document.createDocumentFragment(), warm = s.id.indexOf("cn") === 0, g = el("div", "charts");
    var big = s.tables.filter(function (t) { return Math.max.apply(null, t.total.cap) > 0; });
    var cos = big.map(function (t, i) { return { name: t.company, v: t.total.cap, c: coColour(t.company, i, warm) }; });
    g.appendChild(stackChart("Capacity by company", "kwpm", cos, "kwpm", "cap", 0, true));
    var tot = big.map(function (t) { return t.total; }).reduce(function (a, t) { Object.keys(t).forEach(function (k) { a[k] = a[k] || Y.map(function () { return 0; }); t[k].forEach(function (v, j) { a[k][j] += v || 0; }); }); return a; }, {});
    if (sum6(s.total.euv)) g.appendChild(stackChart("EUV installs by company", "units", big.map(function (t, i) { return { name: t.company, v: t.total.euv, c: coColour(t.company, i, warm) }; }).filter(function (x) { return sum6(x.v); }), "units", "euv", 0, true));
    g.appendChild(stackChart("Immersion installs by company", "units", big.map(function (t, i) { return { name: t.company, v: t.total.arfi, c: coColour(t.company, i, warm) }; }).filter(function (x) { return sum6(x.v); }), "units", "arfi", 0, true));
    if (!sum6(s.total.euv)) {
      var lead = big.slice().sort(function (a, b) { return sum6(b.total.cap) - sum6(a.total.cap); })[0];
      var ser = tone(nodeSeries(lead), s.id === "cn-dram" || s.id === "dram" ? 290 : 255);
      if (ser.length) g.appendChild(stackChart(lead.company + " by node", "kwpm", ser, "kwpm", "cap"));
    }
    f.appendChild(g);
    return f;
  }
  // HBM against ordinary DRAM, for the makers that build HBM
  function hbmBlock(s, warm) {
    var f = document.createDocumentFragment(), g = el("div", "charts"), H = s.hbm;
    var all = function (k) { return Y.map(function (y, j) { return H.reduce(function (a, r) { return a + r[k][j]; }, 0); }); };
    f.appendChild(el("h2", "", "HBM and ordinary DRAM"));
    f.appendChild(el("div", "note", warm ? "CXMT’s HBM is our own estimate. Ordinary DRAM is the rest of its capacity." : "HBM takes the wafers AI accelerators need, up to each maker’s capacity. Ordinary DRAM is the rest."));
    g.appendChild(stackChart("HBM and ordinary DRAM", "kwpm", [{ name: "HBM", v: all("hbm"), c: "#dd8123" }, { name: "Ordinary DRAM", v: all("rest"), c: "#8b7cf6" }], "kwpm", "cap", 0, true));
    if (H.length > 1) ["hbm", "rest"].forEach(function (k) {
      g.appendChild(stackChart(k === "hbm" ? "HBM by maker" : "Ordinary DRAM by maker", "kwpm", H.map(function (r) { return { name: r.name, v: r[k], c: CO[r.name] }; }), "kwpm", "cap", 0, true));
    });
    f.appendChild(g);
    var d = el("details", "card"), wrap = el("div", "scroll"), tb = el("table", "one u"), th = el("thead"), h = el("tr"), body = el("tbody"); d.open = true;
    d.appendChild(el("summary", "", '<span class="chev">›</span>HBM and ordinary DRAM by maker, kwpm'));
    h.appendChild(el("th", "l stick c-one", "")); Y.forEach(function (y) { h.appendChild(el("th", "n", String(y))); }); th.appendChild(h); tb.appendChild(th);
    function row(cls, label, v, t) { var tr = el("tr", cls); tr.appendChild(el("td", "l stick c-one", esc(label))); v.forEach(function (x) { tr.appendChild(el("td", "n" + (x ? "" : " z"), t ? t(x) : fmt(x, "cap"))); }); body.appendChild(tr); }
    function rows(name, r) {
      row("sub", name, r.cap); row("kid", "HBM", r.hbm); row("kid", "Ordinary", r.rest);
      row("kid", "HBM share", r.hbm.map(function (x, j) { return r.cap[j] ? 100 * x / r.cap[j] : 0; }), function (x) { return Math.round(x) + "%"; });
    }
    H.forEach(function (r) { rows(r.name, r); });
    if (H.length > 1) rows("All " + H.length + " makers", { cap: all("cap"), hbm: all("hbm"), rest: all("rest") });
    tb.appendChild(body); wrap.appendChild(tb); d.appendChild(wrap); f.appendChild(d);
    return f;
  }
  function section(id) {
    var s = D.sections.filter(function (x) { return x.id === id; })[0], f = document.createDocumentFragment();
    f.appendChild(pageHero(s));
    f.appendChild(sectionCharts(s));
    if (s.hbm) f.appendChild(hbmBlock(s, id.indexOf("cn") === 0));
    f.appendChild(el("h2", "", "Tables"));
    var note = id.indexOf("logic") >= 0
      ? "Each foundry by node family, newest first. Tap + on a node to see its fab phases."
      : "Each vendor by fab. Tap + on a fab to see its phases. A recap by node and the vendor total follow.";
    f.appendChild(el("div", "note", note));
    var c = el("div", "card"); c.appendChild(el("div", "", ""));
    var sum_ = el("details", "card"); sum_.open = true;
    sum_.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(s.title) + " by company"));
    sum_.appendChild(companySummary(s));
    f.appendChild(sum_);
    s.tables.forEach(function (t, i) { var card = companyCard(t, i === 0 || !!st.q, i, id.indexOf("cn") === 0); if (card) f.appendChild(card); });
    return f;
  }

  // ---------- charts (inline SVG, dark palette in fixed slot order) ----------
  var PAL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
  // two families, validated on the dark panel: cool for companies outside China, warm for China, grey for the rest
  var CO = {"TSMC": "#2a71e5", "Samsung": "#2dadc3", "SK Hynix": "#6d52bc", "Micron": "#9cc4f2", "Intel": "#228f61", "Samsung Foundry": "#b57dd6", "CXMT": "#d64a33", "YMTC": "#be9a11", "China DRAM": "#bd3748", "China Logic": "#dd8123", "China Misc": "#ab4261", "Other": "#4a4a50"};
  function oklch(L, C, h) {
    var a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
    var l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    var l = l_ * l_ * l_, m = m_ * m_ * m_, q = s_ * s_ * s_;
    var rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * q, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * q, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * q];
    return "#" + rgb.map(function (x) { x = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; return ("0" + Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16)).slice(-2); }).join("");
  }
  // one-hue tonal ramp, newest (index 0) lightest; validated as ordinal on the dark panel up to 7 steps
  function ramp(h, n) {
    if (n === 1) return [oklch(0.7, 0.15, h)];
    var out = []; for (var i = 0; i < n; i++) { var t = i / (n - 1); out.push(oklch(0.93 - 0.46 * t, 0.04 + 0.13 * Math.sin(Math.PI * (0.15 + 0.7 * t)), h)); } return out;
  }
  var tip;
  function tipShow(ev, html) {
    if (!tip) { tip = el("div", "ctip"); document.body.appendChild(tip); }
    tip.innerHTML = html; tip.style.display = "block";
    var x = ev.clientX + 14, y = ev.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function tipHide() { if (tip) tip.style.display = "none"; }
  function niceStep(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function tickFmt(v) { return v >= 10000 ? Math.round(v / 1000) + "K" : Math.round(v).toLocaleString("en-US"); }
  function topPath(x, y, w, h, r) {
    r = Math.min(r, h, w / 2);
    return "M" + x + "," + (y + h) + "V" + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y + "H" + (x + w - r) +
      "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) + "V" + (y + h) + "Z";
  }
  // series: [{name, v:[6 numbers]}] in slot order; stacked bottom = last series (oldest) so newest sits on top
  var GSEQ = 0;
  function stackChart(title, sub, series, unit, kind, fixMax, bottomFirst, thin) {
    var col = function (i) { return series[i].c || PAL[i]; };
    var card = el("div", "chart");
    var tot0 = Y.map(function (y, j) { return series.reduce(function (a, s) { return a + (s.v[j] || 0); }, 0); });
    var nL = tot0.length - 1, gm = tot0[0] > 0 ? tot0[nL] / tot0[0] : 0;
    card.appendChild(el("div", "ct", '<span class="cn">' + esc(title) + '</span>' + (sub ? '<span class="cs">' + esc(sub) + "</span>" : "")));
    card.appendChild(el("div", "chd", '<b>' + fmt(tot0[nL], kind) + '</b><span>in ' + Y[nL] + (gm ? ' · ' + (gm >= 10 ? Math.round(gm) : gm.toFixed(1)) + '× ' + Y[0] : '') + '</span>'));
    var lg = el("div", "lg");
    series.forEach(function (s, i) { lg.appendChild(el("span", "", '<i style="background:' + col(i) + '"></i>' + esc(s.name))); });
    if (series.length > 1) card.appendChild(lg);
    var W = 360, H = 200, L = 38, R = 6, T = 18, B = 22, pw = W - L - R, ph = H - T - B;
    var tot = Y.map(function (y, j) { return series.reduce(function (a, s) { return a + (s.v[j] || 0); }, 0); });
    var top0 = fixMax || Math.max.apply(null, tot) * 1.08, step = Math.max(1, niceStep(top0 / 4)), nt = Math.ceil(top0 / step) || 1, mx = step * nt;
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("class", "cv"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", title);
    function add(tag, at, par) { var e = document.createElementNS(ns, tag); for (var k in at) e.setAttribute(k, at[k]); (par || svg).appendChild(e); return e; }
    var defs = add("defs", {}), gid = {};
    function grad(c) {
      if (gid[c]) return gid[c];
      var id = "g" + (++GSEQ), lg2 = add("linearGradient", { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      add("stop", { offset: "0", "stop-color": c, "stop-opacity": 1 }, lg2);
      add("stop", { offset: "1", "stop-color": c, "stop-opacity": 0.72 }, lg2);
      return (gid[c] = "url(#" + id + ")");
    }
    for (var t = 0; t <= nt; t++) {
      var gv = step * t, gy = T + ph - ph * t / nt;
      add("line", { x1: L, x2: W - R, y1: gy, y2: gy, class: t ? "gl" : "bl" });
      if (t && t !== nt && t % 2) { continue; }
      var tx = add("text", { x: L - 6, y: gy + 3.5, class: "ax", "text-anchor": "end" }); tx.textContent = tickFmt(gv);
    }
    var band = pw / Y.length, bw = Math.min(26, band * 0.56), cols = [];
    Y.forEach(function (y, j) {
      var cx = L + band * j + band / 2, x = cx - bw / 2, base = T + ph, segs = [], gq = add("g", { class: "col" + (j === Y.length - 1 ? " now" : "") });
      cols.push(gq);
      for (var ii = 0; ii < series.length; ii++) { var i = bottomFirst ? ii : series.length - 1 - ii, v = series[i].v[j] || 0; if (v > 0) segs.push([i, v]); }
      var acc = 0;
      segs.forEach(function (sg, k) {
        var h = ph * sg[1] / mx, y0 = base - ph * (acc + sg[1]) / mx, top = k === segs.length - 1;
        // thin: narrower gaps, so slices of one or two units stay visible
        var gap = thin ? Math.min(2, h * 0.4) : 2, hh = Math.max(0, h - (top ? 0 : gap));
        var p = top ? add("path", { d: topPath(x, y0, bw, hh, 5), fill: grad(col(sg[0])) }, gq) : add("rect", { x: x, y: y0 + gap, width: bw, height: hh, fill: grad(col(sg[0])) }, gq);
        if (!top) p.setAttribute("y", y0 + gap);
        if (top && hh > 0) p.setAttribute("d", topPath(x, y0, bw, hh, 5));
        acc += sg[1];
      });
      var hit = add("rect", { x: cx - band / 2, y: T, width: band, height: ph, fill: "transparent", class: "hit" });
      hit.addEventListener("mousemove", function (ev) {
        var rows = series.map(function (s, i) { return [i, s]; }).filter(function (r) { return r[1].v[j]; })
          .map(function (r) { return '<div class="tr"><i style="background:' + col(r[0]) + '"></i><span>' + esc(r[1].name) + "</span><b>" + fmt(r[1].v[j], kind) + "</b></div>"; }).join("");
        tipShow(ev, '<div class="th">' + y + " · " + esc(title) + "</div>" + rows + (series.length > 1 ? '<div class="tr tt"><span>Total</span><b>' + fmt(tot[j], kind) + " " + unit + "</b></div>" : ""));
      });
      hit.addEventListener("mouseenter", function () { svg.classList.add("hov"); gq.classList.add("on"); });
      hit.addEventListener("mouseleave", function () { tipHide(); svg.classList.remove("hov"); gq.classList.remove("on"); });
      if (tot[j] > 0) { var lb = add("text", { x: cx, y: base - ph * tot[j] / mx - 6, class: "vl" + (j === Y.length - 1 ? " last" : ""), "text-anchor": "middle" }); lb.textContent = fmt(tot[j], kind); }
      var yl = add("text", { x: cx, y: H - 6, class: "ax", "text-anchor": "middle" }); yl.textContent = "’" + String(y).slice(2);
    });
    card.appendChild(svg);
    return card;
  }
  function foldTop(list, n) {
    // list: [{name, v}] ; keep the n largest by 2030 then fold the rest into Other
    var s = list.slice().sort(function (a, b) { return (b.v[5] + b.v[3]) - (a.v[5] + a.v[3]); });
    if (s.length <= n + 1) return s;
    var keep = s.slice(0, n), other = { name: "Other", v: Y.map(function (y, j) { return s.slice(n).reduce(function (a, r) { return a + (r.v[j] || 0); }, 0); }) };
    return keep.concat([other]);
  }
  function nodeSeries(tb) {
    var r = (tb.recaps || []).filter(function (x) { return x.title === "By node"; })[0];
    var rows = (r ? r.rows : []).map(function (x) { return { name: x.name, v: x.v.cap }; }).filter(function (x) { return x.v.some(function (q) { return q > 0; }); });
    if (rows.length > 8) { var o = { name: "Other", v: Y.map(function (y, j) { return rows.slice(7).reduce(function (a, q) { return a + (q.v[j] || 0); }, 0); }) }; rows = rows.slice(0, 7).concat([o]); }
    return rows;
  }
  var DRAM_NODES = ["0b", "0a", "1d", "1c", "1b", "1a", "1z"], DRAM_TONE = ramp(290, 7);
  function tone(rows, h) {
    if (h === 290) { rows.forEach(function (r) { var k = DRAM_NODES.indexOf(r.name); r.c = k >= 0 ? DRAM_TONE[k] : CO.Other; }); return rows; }
    var c = ramp(h, rows.length); rows.forEach(function (r, i) { r.c = c[i]; }); return rows;
  }
  function coCol(rows) { rows.forEach(function (r) { r.c = CO[r.name] || CO.Other; }); return rows; }
  function chartsBlock() {
    var f = document.createDocumentFragment(), S = D.summary, U = D.asml_units;
    // TSMC on its own scale; Intel and Samsung Foundry share one; the DRAM makers share one
    var SKIP = { "Rapidus": 1, "TeraFab": 1, "Nanya": 1, "Winbond": 1 }, secs = D.sections.filter(function (s) { return s.id === "logic" || s.id === "dram"; });
    function grp(s, c) { return s.id === "dram" ? "dram" : c === "TSMC" ? "tsmc" : "logic"; }
    var gmax = {};
    secs.forEach(function (s) { s.tables.forEach(function (tb) { if (SKIP[tb.company]) return; var k = grp(s, tb.company); gmax[k] = Math.max(gmax[k] || 0, Math.max.apply(null, tb.total.cap)); }); });
    secs.forEach(function (s) {
      f.appendChild(el("h2", "", (s.id === "logic" ? "Logic" : "DRAM") + " capacity by node, ex-China"));
      f.appendChild(el("div", "note", s.id === "logic" ? "Year-end kwpm, newest node on top. Intel and Samsung Foundry share a scale; TSMC has its own." : "Year-end kwpm, newest node on top and lightest. Each node keeps the same shade in every chart, and all three share one scale."));
      var g = el("div", "charts");
      s.tables.forEach(function (tb) { if (SKIP[tb.company]) return; var ser = tone(nodeSeries(tb), s.id === "dram" ? 290 : 255); if (ser.length) g.appendChild(stackChart(tb.company, "kwpm", ser, "kwpm", "cap", gmax[grp(s, tb.company)] * 1.08)); });
      f.appendChild(g);
    });
    f.appendChild(el("h2", "", "Tool installs"));
    f.appendChild(el("div", "note", "Units a year, on an ASML revenue-recognition basis."));
    var g1 = el("div", "charts");
    g1.appendChild(stackChart("EUV installs", "units", [{ name: "High-NA", v: S.grand.hna, c: "#90d2ff" }, { name: "Low-NA", v: S.grand.lna, c: "#3987e6" }], "units", "euv"));
    var EORD = ["TSMC", "Samsung", "Intel", "SK Hynix", "Samsung Foundry", "Micron"], eacc = {};
    U.euv.groups.forEach(function (g) { var k = EORD.indexOf(g.name) >= 0 ? g.name : "Other"; eacc[k] = eacc[k] || Y.map(function () { return 0; }); g.sub.forEach(function (v, j) { eacc[k][j] += v || 0; }); });
    var byCo = EORD.concat(["Other"]).filter(function (k) { return eacc[k]; }).map(function (k) { return { name: k, v: eacc[k] }; });
    g1.appendChild(stackChart("EUV installs by company", "units", coCol(byCo), "units", "euv", 0, true));
    // this chart only: every Chinese company sits in China Logic or China DRAM (unnamed China tools count as logic)
    var AGRP = { "Samsung Foundry": "Samsung",
      "CXMT": "China DRAM", "YMTC": "China DRAM", "China other DRAM": "China DRAM", "JHICC": "China DRAM", "SwaySure": "China DRAM",
      "SMIC": "China Logic", "Huawei": "China Logic", "PXW": "China Logic", "Hua Hong (HLMC)": "China Logic", "DGGMT": "China Logic", "China Misc": "China Logic" };
    var AORD = ["TSMC", "Samsung", "Intel", "SK Hynix", "Micron", "China DRAM", "China Logic"], acc = {};
    U.arfi.groups.forEach(function (g) {
      var k = AGRP[g.name] || g.name; if (AORD.indexOf(k) < 0) k = "Other";
      acc[k] = acc[k] || Y.map(function () { return 0; }); g.sub.forEach(function (v, j) { acc[k][j] += v || 0; });
    });
    var ar = AORD.concat(["Other"]).filter(function (k) { return acc[k]; }).map(function (k) { return { name: k, v: acc[k] }; });
    g1.appendChild(stackChart("ArFi installs by company", "units", coCol(ar), "units", "arfi", Math.max.apply(null, S.grand.arfi), true, true));
    f.appendChild(g1);
    return f;
  }

  function spark(vals, colour, kind, fk) {
    var W = 260, H = 96, P = 12, top = 16, bot = 14, mx = Math.max.apply(null, vals) || 1, n = vals.length;
    var X = function (j) { return P + (W - 2 * P) * j / (n - 1); }, Yv = function (v) { return top + (H - top - bot) * (1 - v / mx); }, base = H - bot;
    var o = '<svg viewBox="0 0 ' + W + " " + H + '" class="spk" role="img" aria-label="' + vals.map(function (v, j) { return Y[j] + " " + fmt(v, fk); }).join(", ") + '">';
    if (kind === "bar") {
      var bw = 16, pk2 = Math.max.apply(null, vals);
      vals.forEach(function (v, j) { var cx = X(j), y = Yv(v); o += '<path d="' + topPath(cx - bw / 2, y, bw, base - y, 3) + '" fill="' + colour + '" opacity="' + (j === n - 1 || v === pk2 ? 1 : 0.5) + '"/>'; });
    } else {
      var pts = vals.map(function (v, j) { return X(j) + "," + Yv(v); }).join(" ");
      o += '<polygon points="' + X(0) + "," + base + " " + pts + " " + X(n - 1) + "," + base + '" fill="' + colour + '" opacity="0.12"/>';
      o += '<polyline points="' + pts + '" fill="none" stroke="' + colour + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      vals.forEach(function (v, j) { o += '<circle cx="' + X(j) + '" cy="' + Yv(v) + '" r="' + (j === n - 1 ? 4 : 2.5) + '" fill="' + colour + '" stroke="#0b0b0d" stroke-width="' + (j === n - 1 ? 2 : 1) + '"/>'; });
    }
    vals.forEach(function (v, j) {
      o += '<text x="' + X(j) + '" y="' + (Yv(v) - 6) + '" text-anchor="middle" class="sv' + (j === n - 1 ? " last" : "") + '">' + fmt(v, fk) + "</text>";
      o += '<text x="' + X(j) + '" y="' + (H - 2) + '" text-anchor="middle" class="sy">’' + String(Y[j]).slice(2) + "</text>";
    });
    return o + "</svg>";
  }
  var mult = function (a) { return (a[5] / a[0]).toFixed(1) + "×"; };

  function overview() {
    var f = document.createDocumentFragment(), S = D.summary, g = S.grand;
    var sec = {}; D.sections.forEach(function (x) { sec[x.id] = x.total; });
    var n0 = function (v) { return fmt(v, "cap"); }, u = function (v) { return fmt(v, "euv"); };
    var pk = 0; g.euv.forEach(function (v, j) { if (v > g.euv[pk]) pk = j; });
    var dl = sec.logic.cap, dd = sec.dram.cap.map(function (v, j) { return v + sec["cn-dram"].cap[j]; });
    var hero = el("div", "hero");
    hero.innerHTML =
      '<div class="hl">Inside Advanced Logic and DRAM Fabs<span>Tracking wafer capacity, EUV, and immersion tools, built up fab by fab. Worldwide for DRAM; outside China for logic.</span></div>' +
      '<div class="tiles">' +
      [["Advanced logic, outside China", n0(dl[0]) + "<em>→</em>" + n0(dl[5]), "kwpm, end-2025 to end-2030 · " + mult(dl), spark(dl, "#2a71e5", "line", "cap")],
       ["DRAM, worldwide", n0(dd[0]) + "<em>→</em>" + n0(dd[5]), "kwpm, end-2025 to end-2030 · " + mult(dd), spark(dd, "#8b7cf6", "line", "cap")],
       ["EUV installs, worldwide", u(g.euv[0]) + "<em>→</em>" + u(g.euv[pk]), "units a year · peak in " + Y[pk], spark(g.euv, "#2a71e5", "bar", "euv")],
       ["Immersion installs, worldwide", u(g.arfi[0]) + "<em>→</em>" + u(g.arfi[5]), "units a year · held to ASML supply from 2027", spark(g.arfi, "#dd8123", "bar", "arfi")]]
        .map(function (t) { return '<div class="tile"><div class="k">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="s">' + t[2] + "</div>" + t[3] + "</div>"; }).join("") +
      "</div>" +
      '<div class="rec"><div class="node"><b>Fab capacity</b><span>every phase, every quarter</span></div><div class="arw"><i></i><span>implies</span></div>' +
      '<div class="node"><b>Scanners needed</b><span>by model, from the process flow</span></div><div class="arw eq2"><i></i><span>must equal</span></div>' +
      '<div class="node hi"><b>ASML units sold</b><span>reported every quarter</span></div></div>' +
      '<div class="cap">ASML is the only EUV supplier, so its reported sales test our capacity data and its build limits cap the outlook.</div>';
    f.appendChild(hero);
    f.appendChild(chartsBlock());
    var mp = fabMap(); if (mp) f.appendChild(mp);
    f.appendChild(el("h2", "", "By segment"));
    f.appendChild(el("div", "note", "Capacity by segment. Tool installs add up across segments and the untracked buckets to ASML's units."));
    var card = el("div", "card");
    // the untracked China bucket's tools are shown inside China logic
    var cmisc = S.other.filter(function (o) { return o.name === "China Misc"; })[0];
    var extra = S.other.filter(function (o) { return o !== cmisc; }).map(function (o) { return { name: "+ " + o.name, v: o.v, cls: "rc" }; });
    // capacity is only meaningful per segment; logic and DRAM wafers are never added together
    var segRows = S.rows.filter(function (r) { return r.cls === "seg"; }).map(function (r) {
      if (!cmisc || r.name !== "China logic") return r;
      var v = {}; Object.keys(r.v).forEach(function (k) { v[k] = k === "cap" ? r.v[k] : r.v[k].map(function (x, j) { return (x || 0) + ((cmisc.v[k] || [])[j] || 0); }); });
      return { name: r.name, v: v, cls: r.cls };
    });
    var gt = {}; Object.keys(g).forEach(function (k) { gt[k] = k === "cap" ? g[k].map(function () { return null; }) : g[k]; });
    var wrap = namedTable(segRows, { name: "= Total tool installs", v: gt }, extra);
    card.appendChild(wrap); f.appendChild(card);
    f.appendChild(el("h2", "", "By company"));
    f.appendChild(el("div", "note", "Each segment's own fabs. A company's NAND, mature and R&D tools are in the + rows above. The ASML tab has full company totals."));
    D.sections.forEach(function (s) {
      var d = el("details", "card"); d.open = true;
      d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(s.title) + ' by company'));
      d.appendChild(namedTable(s.recap, { name: "= Total", v: s.total }));
      f.appendChild(d);
    });
    return f;
  }

  function foreignChina() {
    var T = D.foreign_china, d = el("details", "card"); d.open = true;
    d.appendChild(el("summary", "", '<span class="chev">›</span>Foreign-owned fabs in China, immersion installs'));
    var row = function (n, pre, v, cls) {
      var s = pre; v.forEach(function (x) { s += x; });
      return '<tr class="' + cls + '"><td style="text-align:left">' + esc(n) + "</td>" + [pre].concat(v, [s]).map(function (x) { return "<td>" + (x || "–") + "</td>"; }).join("") + "</tr>";
    };
    var sum = T.years.map(function (y, j) { return T.rows.reduce(function (a, r) { return a + r.v[j]; }, 0); }), pre = T.rows.reduce(function (a, r) { return a + r.pre; }, 0);
    d.appendChild(el("div", "scroll", '<table class="mt"><thead><tr><th>Fab</th><th>Before 2019</th>' + T.years.map(function (y) { return "<th>" + y + "</th>"; }).join("") + "<th>Total</th></tr></thead><tbody>" +
      T.rows.map(function (r) { return row(r.name, r.pre, r.v, "kid"); }).join("") + row("Total", pre, sum, "tot") + "</tbody></table>"));
    d.appendChild(el("div", "note", "Units a year. Our estimates from Chinese customs data by province, since neither ASML nor the owners publish them. From 2019 they also count in each owner's immersion total above, while their sales count in China."));
    return d;
  }

  function unitsTable(T, asmlRow, title) {
    var d = el("details", "card"); d.open = true;
    d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(title)));
    var wrap = el("div", "scroll"), tb = el("table", "one u"), th = el("thead"), h = el("tr");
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
        '<span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:' + (CO[g.name] || CO.Other) + '"></span>' + esc(g.name), g.sub);
      if (can) body.lastChild.onclick = function () { st.open[key] = !open; render(true); };
      if (open) g.rows.forEach(function (r) { row("kid", esc(r.name), r.v); });
    });
    row("tot grand", "= Total", T.total);
    (T.donated || []).forEach(function (r) { row("kid", esc(r.name) + " (donated, not in the total)", r.v); });
    tb.appendChild(body); wrap.appendChild(tb); d.appendChild(wrap); return d;
  }

  // ---------- ASML revenue
  function revVal(p, line, k) { var x = D.asml_revenue.p[p].lines[line]; return x ? x[k] : null; }
  function bn(v) { return v == null ? null : v / 1000; }
  function revTable(title, periods, rows, open) {
    var d = el("details", "card"); d.open = open !== false;
    d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(title)));
    var wrap = el("div", "scroll"), tb = el("table", "one u rv"), th = el("thead"), h = el("tr"), body = el("tbody");
    h.appendChild(el("th", "l stick c-one", ""));
    periods.forEach(function (p) { var s = D.asml_revenue.p[p].status; h.appendChild(el("th", "n" + (s === "outlook" ? " ol" : ""), p + (s === "outlook" ? "E" : s === "part outlook" ? "E" : ""))); });
    th.appendChild(h); tb.appendChild(th);
    rows.forEach(function (r) {
      var tr = el("tr", r.cls || ""); tr.appendChild(el("td", "l stick c-one", esc(r.n)));
      periods.forEach(function (p) {
        var v = r.f(p), t = r.blank ? "" : v == null || Math.abs(v) < 1e-9 ? "–" : r.pc ? (v > 0 && !r.plain ? "+" : "") + Math.round(v) + "%" : v.toLocaleString("en-US", { minimumFractionDigits: r.d, maximumFractionDigits: r.d });
        tr.appendChild(el("td", "n" + (t === "–" ? " z" : ""), t));
      });
      body.appendChild(tr);
    });
    tb.appendChild(body); wrap.appendChild(tb); d.appendChild(wrap); return d;
  }
  function revenueBlock() {
    var f = document.createDocumentFragment(), R = D.asml_revenue; if (!R) return f;
    var MN = { arf_dry: "ArF dry", krf: "KrF", iline: "i-line", refurbished: "Refurbished tool" };
    var ys = R.years, yv = function (l) { return ys.map(function (y) { return bn(revVal(y, l, 1)) || 0; }); };
    var from = ys.indexOf(String(Y[0])), cut = function (a) { return a.slice(from); }, add = function (a, b) { return a.map(function (x, j) { return x + b[j]; }); };
    var euv = add(yv("euv_lna"), yv("euv_hna")), tot = yv("total"), arfi = yv("arfi"), ib = yv("installed_base");
    var other = tot.map(function (t, j) { return t - euv[j] - arfi[j] - ib[j]; }), L = Y.length - 1;
    var tile = function (k, a, c, s) { var v = cut(a); return '<div class="tile"><div class="k">' + k + '</div><div class="v">€' + fmt(v[0], "rev") + "<em>→</em>" + fmt(v[L], "rev") + '</div><div class="s">' + s + "</div>" + spark(v, c, "bar", "rev") + "</div>"; };
    var hz = el("div", "hero");
    hz.innerHTML = '<div class="hl">ASML revenue<span>Tools installed times price per tool, plus service and upgrades. History is ASML\'s own reporting; EUV and immersion units come from the fabs in this tracker.</span></div><div class="tiles">' +
      tile("Total net sales", tot, "#a78bfa", "bn, " + Y[0] + " to " + Y[L]) + tile("EUV systems", euv, "#3987e6", "bn, Low-NA and High-NA") +
      tile("Immersion systems", arfi, "#dd8123", "bn, China and the rest") + tile("Service and upgrades", ib, "#2fa58a", "bn, on tools already installed") + "</div>";
    f.appendChild(hz);
    var g = el("div", "charts one"), met = yv("metrology"), sys = other.map(function (v, j) { return v - met[j]; });
    g.appendChild(histChart("ASML Revenue by Line", "€bn a year", [{ name: "EUV", v: euv, c: "#3987e6" }, { name: "Immersion", v: arfi, c: "#dd8123" }, { name: "Dry and refurbished tools", v: sys, c: "#b9a5f5" }, { name: "Metrology and inspection", v: met, c: "#d2699e" }, { name: "Service and upgrades", v: ib, c: "#2fa58a" }], "rev", "bn"));
    g.appendChild(histChart("Refurbished Tools Sold", "units a year", [{ name: "Refurbished", v: ys.map(function (y) { return revVal(y, "used_systems", 0); }), c: "#b9a5f5" }], null));
    f.appendChild(g);
    var rev = function (n, l, cls) { return { n: n, d: 1, cls: cls || "kid", f: function (p) { return bn(revVal(p, l, 1)); } }; };
    var un = function (n, l, cls) { return { n: n, d: 0, cls: cls || "kid", f: function (p) { return revVal(p, l, 0); } }; };
    var pr = function (n, l) { return { n: n, d: 1, cls: "kid", f: function (p) { return revVal(p, l, 2); } }; };
    var hp = function (n) { return { n: n, d: 1, cls: "kid", f: function (p) { // High-NA: the model price in years ASML reported, else sales divided by units
      if (R.p[p].status === "reported") for (var m in R.models) if (R.models[m].family === "euv_hna" && R.models[m].p[p]) return R.models[m].p[p][1];
      return revVal(p, "euv_hna", 2);
    } }; };
    var grow = function (list, step) { return { n: "Growth on the year before", pc: 1, cls: "rc", f: function (p) { var i = list.indexOf(p) - step; return i < 0 ? null : 100 * (revVal(p, "total", 1) / revVal(list[i], "total", 1) - 1); } }; };
    var lines = [["EUV Low-NA", "euv_lna"], ["EUV High-NA", "euv_hna"], ["ArF immersion", "arfi"], ["ArF dry", "arf_dry"], ["KrF", "krf"], ["i-line", "iline"]];
    var mp = ["2024", "2025", "4Q26", "1Q27", "2Q27", "3Q27", "4Q27", "2028", "2029", "2030"], ay = ["4Q26", "2027", "2028", "2029", "2030"], ms = Object.keys(R.models).sort(function (a, b) { var o = ["euv_lna", "euv_hna", "arfi", "arf_dry", "krf", "iline", "refurbished"], d = o.indexOf(R.models[a].family) - o.indexOf(R.models[b].family), w = function (m) { return m.replace(" next", ":9"); }; return d || (w(a) < w(b) ? -1 : 1); });
    var HD = { euv_lna: "EUV Low-NA", euv_hna: "EUV High-NA", arfi: "Immersion", arf_dry: "Other tools" };
    var mrow = function (k, d, scale) { // one row per tool model under a heading per tool type; k: 0 units, 1 price, 2 revenue
      var out = [], last = "";
      ms.forEach(function (m) {
        if (k !== 1 && !ay.some(function (p) { return R.models[m].p[p]; })) return;
        var M = R.models[m], fam = MN[m] ? "arf_dry" : M.family;
        if (fam !== last) { out.push({ n: HD[fam], cls: "sub", blank: 1, f: function () { return null; } }); last = fam; }
        out.push({ n: MN[m] || m + (k === 1 && M.wph && m.indexOf("wph") < 0 ? ", " + M.wph + " wph" : ""), d: MN[m] && k === 1 ? 1 : d, cls: "kid", f: function (p) { if (MN[m] && k === 1 && p < "2026" && p[0] === "2") return revVal(p, m === "refurbished" ? "used_systems" : m, 2); var x = M.p[p] || (MN[m] && k === 1 && M.p["20" + p.slice(2)]); return x ? x[k] / (scale || 1) : null; } });
      });
      return out;
    };
    f.appendChild(revTable("Price per tool model, €m", mp, mrow(1, 1)));
    f.appendChild(el("div", "note", "Within Low-NA and immersion, a tool's price rises in line with its wafers per hour. Low-NA prices also go up for tools ordered from 3Q26, which reaches sales from 3Q27. The NXE:3800E then shows an average, because only some are sold with the productivity upgrade. Immersion prices rise from 4Q26. ASML does not publish prices by model, so these are estimates. For dry and refurbished tools, 2024 and 2025 are ASML's sales divided by units. A dash means none sold, or no separate price known."));
    f.appendChild(revTable("Tools sold per model, units", ay, mrow(0, 0), false));
    f.appendChild(revTable("Revenue per tool model, €bn", ay, mrow(2, 1, 1000), false));
    var qe = R.quarters.filter(function (p) { return +p.slice(2) >= 25 && +p.slice(2) <= 27; }), share = function (l) { return { n: "Share of system sales", pc: 1, cls: "rc", plain: 1, f: function (p) { var a = revVal(p, l, 1), b = revVal(p, "systems", 1); return b ? 100 * a / b : null; } }; };
    var pq = function (n, l) { return [rev(n + ", €bn", l, "sub"), un("Tools sold", l), pr("Average price, €m", l), share(l)]; };
    f.appendChild(revTable("EUV and immersion revenue against average price, by quarter", qe, pq("EUV", "euv").concat(pq("Immersion", "arfi"))));
    f.appendChild(el("div", "note", "For the 2027 quarters, system sales other than EUV and immersion are spread evenly over the year."));
    f.appendChild(revTable("Revenue by line, €bn", ys, lines.map(function (x) { return rev(x[0], x[1]); }).concat([rev("Metrology and inspection", "metrology"), rev("Refurbished tools not in the lines above", "refurbished"),
      rev("= Net system sales", "systems", "sub"), rev("Service and upgrades (installed base)", "installed_base"), rev("= Total net sales", "total", "tot grand"), grow(ys, 1)])));
    f.appendChild(el("div", "note", "ASML counts refurbished tools inside its technology lines and only gives their total, so up to 3Q26 they sit in the lines above. From 4Q26 the lines are new tools and refurbished tools have their own row, so its 2026 figure is the fourth quarter only. The next table has the full year."));
    f.appendChild(revTable("New and refurbished tools", ys, [un("New tools, units", "new_systems"), un("Refurbished tools, units", "used_systems"), un("= Tools sold, units", "systems", "sub"),
      { n: "New tools, €bn", d: 1, cls: "kid", f: function (p) { return bn(revVal(p, "new_systems", 1)); } }, { n: "All refurbished tools, €bn", d: 1, cls: "kid", f: function (p) { return bn(revVal(p, "used_systems", 1)); } },
      pr("Price of a refurbished tool, €m", "used_systems")]));
    f.appendChild(revTable("Units and price by tool type", ys, lines.map(function (x) { return un(x[0] + ", units", x[1]); }).concat(lines.map(function (x) { return x[1] === "euv_hna" ? hp(x[0] + ", €m each") : pr(x[0] + ", €m each", x[1]); })), false));
    f.appendChild(el("div", "note", "ASML's reported High-NA sales for 2024 and 2025 work out lower per system than the price shown. Reported sales are not changed."));
    var qt = R.quarters.filter(function (p) { return R.p[p].lines.total; }), q = qt.slice(-12);
    f.appendChild(revTable("Revenue by quarter, €bn", q, [rev("EUV", "euv"), rev("ArF immersion", "arfi"), rev("Other systems", "other_systems"), rev("= Net system sales", "systems", "sub"), rev("Service and upgrades (installed base)", "installed_base"),
      rev("= Total net sales", "total", "tot grand"), { n: "Growth on the year before", pc: 1, cls: "rc", f: grow(qt, 4).f }, un("New tools, units", "new_systems"), un("Refurbished tools, units", "used_systems")]));
    var G = R.guide, gr = function (a) { return Math.round(100 * (a("2026") / a("2025") - 1)); }, rv = function (l) { return function (p) { return revVal(p, l, 1) || 0; }; }, ev = function (p) { return rv("euv_lna")(p) + rv("euv_hna")(p); }, nx = function (p) { return rv("systems")(p) - ev(p); };
    var gt = function (p) { return "€" + (revVal(p, "total", 1) / 1000).toFixed(1) + "bn"; }, gd = el("details", "card"); gd.open = true;
    gd.innerHTML = '<summary><span class="chev">›</span>2026 against ASML\'s guidance</summary><div class="scroll"><table class="one u"><thead><tr><th class="l stick c-one"></th><th class="n">This tracker</th><th class="n">ASML</th></tr></thead><tbody>' +
      [["4Q26 total net sales", gt("4Q26"), "€" + fmt(G.total_low / 1000, "rev") + "–" + fmt(G.total_high / 1000, "rev") + "bn"], ["2026 total net sales", gt("2026"), "€" + fmt(G.year_low / 1000, "rev") + "–" + fmt(G.year_high / 1000, "rev") + "bn"],
       ["EUV growth", "+" + gr(ev) + "%", "over " + G.growth_euv + "%"], ["Non-EUV growth", "+" + gr(nx) + "%", "around " + G.growth_non_euv + "%"],
       ["Service and upgrades growth", "+" + gr(rv("installed_base")) + "%", "around " + G.growth_installed_base + "%"]].map(function (r) { return '<tr class="kid"><td class="l stick c-one">' + r[0] + '</td><td class="n">' + r[1] + '</td><td class="n">' + r[2] + "</td></tr>"; }).join("") + "</tbody></table></div>";
    f.appendChild(gd);
    f.appendChild(el("div", "note", "Prices from 4Q26, and units for ArF dry, KrF, i-line, metrology and refurbished tools, are our estimates. E marks a year or quarter with outlook in it; 2026 is reported to 3Q26. ASML gives quarterly technology sales as whole percentages, so quarterly lines are rounded."));
    return f;
  }

  // ASML sales by region: product (system) sales, total net sales, and service as the difference
  function regionBlock() {
    var f = document.createDocumentFragment(), G = D.asml_revenue && D.asml_revenue.regions; if (!G) return f;
    var ys = D.asml_revenue.years, C = { "US": "#2a71e5", "Europe": "#9cc4f2", "Japan": "#d2699e", "Taiwan": "#2dadc3", "South Korea": "#6d52bc", "China": "#d64a33", "Other": "#8a8a94" };
    var val = function (m, g, y) { var x = G.p[y] && G.p[y][m]; return x ? x[g] : null; };
    var svc = function (g, y) { var s = val("systems", g, y); return s == null ? null : val("total", g, y) - s; };
    var sum = function (get) { return function (y) { var t = 0, any = false; G.names.forEach(function (g) { var v = get(g, y); if (v != null) { t += v; any = true; } }); return any ? t : null; }; };
    var rows = function (get, label) { var t = sum(get);
      return G.names.map(function (g) { return { n: g, d: 1, cls: "kid", f: function (y) { return bn(get(g, y)); } }; }).concat([{ n: "= " + label, d: 1, cls: "tot grand", f: function (y) { return bn(t(y)); } }]); };
    var shares = function (get) { var t = sum(get);
      return G.names.map(function (g) { return { n: g, pc: 1, plain: 1, cls: "kid", f: function (y) { return t(y) ? 100 * get(g, y) / t(y) : null; } }; }); };
    var sysv = function (g, y) { return val("systems", g, y); }, totv = function (g, y) { return val("total", g, y); };
    f.appendChild(el("h2", "", "ASML sales by region"));
    f.appendChild(el("div", "note", "Where the customer's fab is, not where the customer is based. Product sales are new and refurbished systems; total net sales add service and upgrades. Up to 2025 the figures are ASML's own. 2026 is ASML's to 3Q26 for product sales and to 2Q26 for total net sales, and our outlook after that."));
    var g = el("div", "charts one");
    g.appendChild(histChart("Product Sales by Region", "€bn a year, from 2021", G.names.map(function (n) { return { name: n, v: ys.map(function (y) { return bn(sysv(n, y)) || 0; }), c: C[n] }; }), "rev", "bn"));
    g.appendChild(histChart("Total Net Sales by Region", "€bn a year", G.names.map(function (n) { return { name: n, v: ys.map(function (y) { return bn(totv(n, y)) || 0; }), c: C[n] }; }), "rev", "bn"));
    f.appendChild(g);
    f.appendChild(revTable("Product sales by region, €bn", ys, rows(sysv, "Net system sales")));
    f.appendChild(revTable("Total net sales by region, €bn", ys, rows(totv, "Total net sales")));
    f.appendChild(revTable("Share of product sales", ys, shares(sysv), false));
    f.appendChild(revTable("Share of total net sales", ys, shares(totv), false));
    f.appendChild(revTable("Service and upgrades by region, €bn", ys, rows(svc, "Service and upgrades"), false));
    f.appendChild(el("div", "note", "Europe includes Israel, as in ASML's reports. Other is Singapore, the rest of Asia and, in the outlook, NAND, mature and specialty fabs outside China that we do not place in a country. ASML gives product sales by region as whole percentages, so small regions are rounded. We have no product split for 2019 and 2020."));
    f.appendChild(el("div", "note", "In the outlook each EUV and immersion tool counts at its own price in the country of its fab. Fabs not yet announced count in the company's home country, which matters most in 2030. Dry, KrF, i-line, refurbished and metrology sales are our estimate: China keeps its 2026 share, and the rest follow immersion sales."));
    return f;
  }

  // ---------- MATCH Act scenario (engine/match_act.py). The base outlook elsewhere on the site does not change.
  function matchView() {
    var f = document.createDocumentFragment(), M = D.match_act; if (!M) return f;
    var ys = Object.keys(M.china_total), eu = function (l, y) { return M[l] && M[l][y] ? M[l][y][1] / 1000 : 0; }, un = function (l, y) { return M[l] && M[l][y] ? M[l][y][0] : 0; };
    var b1 = function (v) { return v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }, sg = function (v, d) { return (v < 0 ? "−" : "+") + (d ? b1(Math.abs(v)) : Math.abs(Math.round(v))); };
    var net = function (y) { return eu("asml_after_redirect", y) - eu("asml_base", y); }, before = D.asml_revenue.p[ys[0] - 1].lines.total[1] / 1000;
    var grow = function (l) { return function (y) { return 100 * (eu(l, y) / (y === ys[0] ? before : eu(l, y - 1)) - 1); }; }, g0 = grow("asml_base"), g1 = grow("asml_after_redirect");
    var hz = el("div", "hero");
    hz.innerHTML = '<div class="hl">MATCH Act scenario<span>What the Act could cost ASML each year, after customers outside China buy the tools China cannot. A what-if: the outlook on the other tabs does not include it.</span></div><div class="tiles">' +
      ys.map(function (y) { return '<div class="tile"><div class="k">' + y + ' impact</div><div class="v">' + (net(y) < 0 ? "−" : "+") + "€" + b1(Math.abs(net(y))) + 'bn</div><div class="s">growth ' + Math.round(g1(y)) + "%, against " + Math.round(g0(y)) + "% in our outlook</div></div>"; }).join("") + "</div>";
    f.appendChild(hz);

    function table(title, rows) { // rows: [name, css class, number per year, 0 whole tools | 1 €bn | 2 signed €bn | 3 signed tools | 4 percent]
      var d = el("details", "card"); d.open = true; d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(title)));
      var h = '<div class="scroll mt"><table class="one u"><thead><tr><th class="l stick c-one"></th>' + ys.map(function (y) { return '<th class="n">' + y + "E</th>"; }).join("") + '</tr></thead><tbody>';
      rows.forEach(function (r) {
        var sh = function (v) { return Math.abs(v) < 0.005 ? "–" : r[3] === 0 ? String(Math.round(v)) : r[3] === 1 ? b1(v) : r[3] === 3 ? sg(v) : r[3] === 4 ? Math.round(v) + "%" : sg(v, 1); };
        h += '<tr class="' + r[1] + '"><td class="l stick c-one">' + esc(r[0]) + "</td>" + ys.map(function (y) { return '<td class="n">' + sh(r[2](y)) + "</td>"; }).join("") + "</tr>";
      });
      d.appendChild(el("div", "", h + "</tbody></table></div>")); f.appendChild(d);
    }
    var e = function (l) { return function (y) { return eu(l, y); }; }, u = function (l) { return function (y) { return un(l, y); }; }, dry = ["arf_dry", "krf", "iline", "refurbished", "metrology"];
    f.appendChild(el("h2", "", "With and without China"));
    table("ASML growth and China's share of sales", [["Growth, our outlook", "kid", g0, 4], ["Growth with the Act", "sub", g1, 4], ["China share of sales, our outlook", "kid", function (y) { return 100 * eu("china_total", y) / eu("asml_base", y); }, 4],
      ["China share of sales with the Act", "sub", function (y) { return 100 * (eu("china_total", y) - eu("lost_total", y)) / eu("asml_after_redirect", y); }, 4]]);
    table("ASML total net sales, €bn", [["Our outlook", "sub", e("asml_base"), 1], ["Lost in China", "kid", function (y) { return -eu("lost_total", y); }, 2], ["After losing China", "sub", e("asml_after_loss"), 1],
      ["Tools bought by customers outside China", "kid", e("redirect_tools"), 2], ["Service on those tools", "kid", e("redirect_service"), 2], ["After customers outside China take the tools", "tot", e("asml_after_redirect"), 1],
      ["Yearly impact", "rc", net, 2]]);
    f.appendChild(el("div", "note", "Lost in China counts every blocked tool and half of the service at risk. The bill asks for a licence to service tools but does not presume a refusal, so the half is our estimate."));
    f.appendChild(el("h2", "", "China sales and what is at risk"));
    table("ASML sales to China in our outlook, €bn", [["Immersion tools", "kid", e("china_immersion"), 1], ["Dry, refurbished and metrology tools", "kid", function (y) { return dry.reduce(function (a, k) { return a + eu("china_" + k, y); }, 0); }, 1], ["Service", "kid", e("china_service"), 1], ["Total", "tot", e("china_total"), 1],
      ["Immersion tools, units", "rc", u("china_immersion"), 0], ["ArF dry, units", "rc", u("china_arf_dry"), 0], ["KrF, units", "rc", u("china_krf"), 0], ["i-line, units", "rc", u("china_iline"), 0], ["Refurbished, units", "rc", u("china_refurbished"), 0]]);
    table("Sales at risk, €bn", [["Immersion tools", "kid", e("risk_immersion"), 1], ["Other tools for restricted fabs", "kid", e("risk_other_systems"), 1], ["Service", "kid", e("risk_service"), 1], ["Total", "tot", e("risk_total"), 1], ["Immersion tools blocked, units", "rc", u("risk_immersion"), 0]]);
    f.appendChild(el("h2", "", "Who takes the freed tools"));
    var full = function (y) { return un("redirect_tools", y) === un("risk_immersion", y); };
    var by = Object.keys(M).filter(function (k) { return k.indexOf("redirect_buyer:") === 0 && ys.some(function (y) { return un(k, y); }); }).sort(function (a, b) { return Math.max(un(b, ys[0]), un(b, ys[1])) - Math.max(un(a, ys[0]), un(a, ys[1])); });
    table("China's immersion slots and who takes them, units", [["Blocked in China", "sub", u("risk_immersion"), 0]].concat(by.map(function (k) { return [k.slice(15).replace("Other fabs", "Other fabs (NAND, mature, specialty)"), "kid", u(k), 3]; }), [["Total outside China", "tot", u("redirect_tools"), 3], ["Blocked tools with no buyer", "rc", function (y) { return full(y) ? 0 : un("risk_immersion", y) - un("redirect_buyer:Other fabs", y); }, 0]]));
    var ms = Object.keys(M).filter(function (k) { return k.indexOf("redirect_model:") === 0; }), px = function (l, y) { return un(l, y) ? 1000 * eu(l, y) / un(l, y) : 0; };
    table("What they buy instead, units", ms.reverse().map(function (k) { return [k.slice(15).replace("NXT next (330 wph)", "Next NXT model, 330 wph"), "kid", u(k), 3]; }).concat([["Total outside China", "sub", u("redirect_tools"), 3], ["Average price, €m", "kid", function (y) { return px(full(y) ? "redirect_tools" : "redirect_buyer:Other fabs", y); }, 1], ["China's NXT:1980Di, €m", "kid", function (y) { return px("china_immersion", y); }, 1]]));
    f.appendChild(el("div", "note", "Fabs outside China want more immersion tools than ASML can build in 2027 and 2028, so they can take every tool China cannot. They pay more because they buy newer, faster models. By 2029 the EUV customers have cleared their backlog, and they need fewer tools than before because some arrived early. Other fabs (NAND, mature, specialty) are assumed to buy 15 tools in 2028 and 20 a year from 2029. The count comes from running the fab model again with China stopped."));

    f.appendChild(el("h2", "", "What the Act does"));
    var t = el("div", "mactx"), pc = function (l) { return Math.round(M[l][ys[0]][1]); };
    t.innerHTML = '<div><b>Status on 24 December 2026</b><p>Part of S. 6088. The Senate passed it, and the House followed on 21 December by 331 to 0. President Trump has said he will sign it. It is not law yet.</p></div>' +
      '<div><b>Already blocked</b><p>EUV has never been licensed for China. The newest immersion tools, NXT:2000i and later, need a Dutch licence and have stopped shipping. The NXT:1980i needs a licence too, and still ships.</p></div>' +
      '<div><b>What it adds</b><p>Every immersion tool for a Chinese-owned fab faces a presumed refusal. Any other tool for a fab that makes advanced chips, or is already restricted, does too. Service needs a licence.</p></div>' +
      '<div><b>What stays open</b><p>Dry tools for mature Chinese fabs that are not restricted. Existing fabs in China owned by companies based elsewhere are exempt from the immersion ban.</p></div>' +
      '<div><b>When</b><p>Allies have 150 days to match the rules, with one extension of up to 90 days. We block tools from the third quarter of 2027. A later start would lower the amount at risk.</p></div>' +
      '<div><b>What we estimate</b><p>China takes ' + pc("pct_china_of_other") + '% of dry, refurbished and metrology sales, as in the first nine months of 2026. ' + pc("pct_restricted") + '% of those go to restricted fabs, from the capacity Chinese fabs add by 2029. Rush orders before the rules are not counted.</p></div>';
    f.appendChild(t);
    f.appendChild(el("div", "note", 'Sources: <a href="https://www.govinfo.gov/content/pkg/BILLS-119s6088enr/html/BILLS-119s6088enr.htm">S. 6088 text</a>, <a href="https://investor.asml.com/news-releases/news-release-details/asml-statement-match-act">ASML statement</a>, <a href="https://cbsnews.com/news/trump-says-he-will-sign-export-controls-bill-into-law">CBS News on the signing</a>, ASML annual and interim reports for China sales.'));
    return f;
  }

  function asmlView() {
    var f = document.createDocumentFragment(), U = D.asml_units;
    f.appendChild(revenueBlock());
    f.appendChild(regionBlock());
    if (narrow) setTimeout(function () { document.querySelectorAll("table.rv").forEach(function (t) { t.parentNode.scrollLeft = t.scrollWidth; }); }, 0); // phone: start at the outlook years
    var hz = el("div", "hero");
    var SG = D.summary.grand, t5 = Y.length - 1;
    var mix = function (T) { var acc = {}; T.groups.forEach(function (g) { g.rows.forEach(function (r) { acc[r.name] = acc[r.name] || Y.map(function () { return 0; }); r.v.forEach(function (v, j) { acc[r.name][j] += v || 0; }); }); }); return acc; };
    hz.innerHTML = '<div class="hl">ASML systems<span>EUV and immersion units by company, fab phase and model. History is the units ASML reported in sales; the outlook follows fab demand.</span></div>' +
      '<div class="tiles" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
      [["EUV installs", fmt(sum6(SG.euv), "euv"), "units " + Y[0] + "–" + Y[t5], spark(SG.euv, "#3987e6", "bar", "euv")],
       ["High-NA", fmt(sum6(SG.hna), "euv"), "units " + Y[0] + "–" + Y[t5] + ", within the EUV total", spark(SG.hna, "#90d2ff", "bar", "euv")],
       ["Immersion installs", fmt(sum6(SG.arfi), "arfi"), "units " + Y[0] + "–" + Y[t5], spark(SG.arfi, "#dd8123", "bar", "arfi")]].map(function (t) { return '<div class="tile"><div class="k">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="s">' + t[2] + "</div>" + t[3] + "</div>"; }).join("") + "</div>";
    f.appendChild(hz);
    var HS = D.history, hg = el("div", "charts one"), RV = D.asml_revenue;
    // EUV history as units in ASML's reported sales, the same as the revenue tables above
    var sold = function (l, v) { return HS.years.map(function (y, j) { var p = RV && RV.p[y]; return p && p.status === "reported" ? p.lines[l][0] : v[j]; }); };
    hg.appendChild(histChart("EUV Units, Reported and Outlook", "units a year", [{ name: "Low-NA", v: sold("euv_lna", HS.lna), c: "#3987e6" }, { name: "High-NA", v: sold("euv_hna", HS.hna), c: "#90d2ff" }], "euv"));
    hg.appendChild(histChart("Immersion Units, Reported and Outlook", "units a year", [{ name: "Immersion", v: HS.arfi, c: "#dd8123" }], "arfi"));
    f.appendChild(hg);
    var gm = el("div", "charts two"), em = mix(U.euv), am = mix(U.arfi);
    var mser = function (m, hue) { var ks = Object.keys(m).filter(function (k) { return sum6(m[k]); }); var rp = ramp(hue, Math.max(ks.length, 2)); return ks.map(function (k, i) { return { name: k, v: m[k], c: rp[i] }; }); };
    gm.appendChild(stackChart("EUV installs by model", "units", mser(em, 255), "units", "euv", 0, true));
    gm.appendChild(stackChart("Immersion installs by model", "units", mser(am, 55), "units", "arfi", 0, true));
    f.appendChild(gm);
    f.appendChild(el("h2", "", "ASML units by company and tool model"));
    f.appendChild(el("div", "note", "Installs by company and exact tool model. ASML reports immersion units but not models, so the immersion models up to 3Q26 are our estimate."));
    f.appendChild(unitsTable(U.euv, U.asml.euv, "EUV (Low-NA and High-NA) installs"));
    f.appendChild(unitsTable(U.arfi, U.asml.arfi, "ArFi (immersion) installs"));
    f.appendChild(foreignChina());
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
    var f = document.createDocumentFragment(), M = D.method;
    var r1 = function (x, d) { return x.toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
    var eqn = 0, sn = 0;
    function eq(html) { eqn++; return '<div class="eq"><span class="ex">' + html + '</span><span class="en">(' + eqn + ")</span></div>"; }
    function fr(a, b) { return '<span class="fr"><span>' + a + "</span><span>" + b + "</span></span>"; }
    var v = function (s) { return "<i>" + s + "</i>"; };
    // physics constants (public)
    var hc = 1239.84, k1 = 0.28;
    var tools = [["ArF immersion", 193, 1.35], ["EUV Low-NA", 13.5, 0.33], ["EUV High-NA", 13.5, 0.55]];
    var hp = tools.map(function (t) { return k1 * t[1] / t[2]; });
    var dofRatio = Math.pow(0.55 / 0.33, 2);
    var eEUV = hc / 13.5, eArF = hc / 193, J = 1.602e-19;
    var phot = function (dose, px, lam) { return dose * 1e-3 / 1e14 * px * px / ((hc / lam) * J); };
    var n30 = phot(30, 5, 13.5), n60 = phot(60, 5, 13.5), nArF = phot(30, 5, 193);
    var a = el("article", "method");
    var h = '<header><div class="kick">Method</div><p class="disc">Estimates from public information, for general information only. Not official forecasts and not advice. <a href="#disclaimer">Disclaimer</a>.</p><h1>From cleanroom to scanner</h1><p class="ab">The tracker estimates wafer capacity first, phase by phase, then derives the lithography tools each phase needs from first principles. ' +
      'This page sets out how capacity is sized, how the process flow turns it into tool demand, the physics behind those tool counts, and one worked example: a TSMC N2 phase.</p></header>';
    (function () {
      var P = M.cap * 1000 * M.euv / M.days, sp = M.speed, base = sp["NXE:3800E"];
      var tl = ["NXE:3800E", "NXE:3800F", "NXE:4200G"].map(function (k) { return Math.ceil(P / (M.wppd_lna * sp[k] / base * M.avail_lna)); });
      var st = [["Cleanroom", M.cap + " kwpm", "one N2 phase, sized by floor area"], ["Process Flow", M.euv + " EUV", "exposures per wafer, from the WFE flow"],
        ["Scanner Demand", fmt(Math.round(P), "cap"), "wafer passes a day"], ["Fleet", tl.join(" / "), "tools on 3800E / 3800F / 4200G"]];
      h += '<div class="hero mhero"><div class="tiles" style="grid-template-columns:repeat(4,minmax(0,1fr))">' + st.map(function (t, i) {
        return '<div class="tile"><div class="k">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="s">' + t[2] + "</div>" + (i < 3 ? '<i class="nx"></i>' : "") + "</div>"; }).join("") +
        '</div><div class="cap">Every phase in the tracker runs this chain. Faster scanners shrink the fleet for the same wafers, which is why each tool is assigned its exact model by install date.</div></div>';
    })();
    h += '<section><h2><span>' + (++sn) + '</span>Why scanners anchor the outlook</h2><p>The tracker is a capacity outlook for leading-edge logic and DRAM. Capacity is hard to observe directly: companies announce fabs, not wafer starts, and plans move. Lithography is the one step every advanced wafer repeats on every critical layer, and EUV scanners come from a single supplier that reports its sales each quarter. Because each phase\'s capacity implies a definite fleet of scanners, the two can be reconciled: our modelled fleet must equal what ASML booked as sold. That turns a public, audited unit count into a test of the capacity model, and ASML\'s production limits into a ceiling on how fast new capacity can arrive.</p></section>';
    h += '<section><h2><span>' + (++sn) + '</span>Capacity starts with the cleanroom</h2><p>A fab phase is first a building. Its cleanroom area is fixed when it is built, but how many wafers it can start depends on the node it runs. Each node\'s process flow sets how many tools of each type every thousand wafer starts need, and every tool takes floor space, so</p>' +
      eq(v("C") + "<sub>node</sub> = " + fr(v("A") + "<sub>cleanroom</sub>", "Σ<sub>" + v("k") + "</sub> " + v("n") + "<sub>" + v("k") + "</sub> · " + v("f") + "<sub>" + v("k") + "</sub>")) +
      '<p>where ' + v("n") + '<sub>' + v("k") + '</sub> is the count of tool type ' + v("k") + ' per kwpm and ' + v("f") + '<sub>' + v("k") + '</sub> its footprint. Newer nodes have longer flows, with more deposition, etch and lithography steps per wafer, so the same building holds less capacity at each shrink. A phase announced at a given size is therefore sized for its node: a cleanroom converted from an older node to a newer one loses wafer starts, even with no change in floor space.</p>' +
      '<p>Capacity then ramps from the first tool to volume production along a phase-specific curve. Conversions drain the old node as the new one fills, and late or unannounced phases are added where a company\'s stated plans need more space than its announced fabs provide.</p></section>';
    h += '<section><h2><span>' + (++sn) + '</span>Process flow modelling</h2><p>Tool demand is built bottom-up from each node\'s process flow, taken from our wafer fab equipment model. For every logic and DRAM node it counts lithography exposures by type: Low-NA EUV, High-NA EUV, critical and less critical immersion, dry ArF, KrF and i-line. Multi-patterning is counted in full, so a self-aligned quadruple-patterned layer contributes all of its passes. The same flow drives the deposition, etch and other tool counts behind the cleanroom sizing above.</p>' +
      '<p>Each node keeps one set of counts across every company that runs it, adjusted only where a company\'s flow is known to differ. That keeps tool intensity consistent from node to node, so a change in tool demand always traces back to a change in capacity, timing or node mix.</p></section>';
    if (M.wfe) (function () {
      var N = M.wfe.nodes, TC = { EUV: "#3987e6", ARFI: "#dd8123", DRY: "#a0662a", KRF: "#5a5a62" };
      var keys = [["euv", "EUV", TC.EUV], ["arfi", "Immersion", TC.ARFI], ["dry", "Dry ArF", TC.DRY], ["krf", "KrF", TC.KRF]];
      var mx = Math.max.apply(null, N.map(function (n) { return keys.reduce(function (a, k) { return a + (n[k[0]] || 0); }, 0); }));
      var bars = N.map(function (n) {
        var tot = keys.reduce(function (a, k) { return a + (n[k[0]] || 0); }, 0);
        return '<div class="nb"><div class="nbn">' + n.node + '</div><div class="nbb">' + keys.map(function (k) { var v = n[k[0]] || 0; return v ? '<i style="flex:' + v + ';background:' + k[2] + '"><span>' + (v >= 6 ? v : "") + "</span></i>" : ""; }).join("") +
          '<em style="flex:' + (mx - tot) + '"></em></div><div class="nbm"><b>' + n.masks + "</b> masks</div></div>";
      }).join("");
      var lg = keys.map(function (k) { return '<span><i style="background:' + k[2] + '"></i>' + k[1] + "</span>"; }).join("");
      h += '<section><h2><span>' + (++sn) + '</span>Inside a process flow</h2>' +
        '<p>Each node in our wafer fab equipment model is a full process flow: every mask level, the pitch it prints, the scanner that exposes it and the patterning scheme. A layer goes to the cheapest scanner that can print its pitch inside a workable ' + v("k") + '<sub>1</sub> window; multi-patterning or a finer tool is used only where it cannot. The scanner counts on this site are sums over those layers.</p>' +
        '<div class="wfe"><div class="wfeh"><b>Lithography exposures per wafer, TSMC nodes</b><span class="lgd">' + lg + '</span></div>' + bars + "</div>" +
        '<p>EUV enters at N5, replacing immersion multi-patterning on the tightest layers, and its count rises at each node after. Total masks climb with it, which is the main reason capacity per cleanroom falls at each shrink.</p></section>';
    })();
    h += '<section><h2><span>' + (++sn) + '</span>Resolution sets the tool</h2><p>The smallest printable half-pitch follows the Rayleigh criterion, where ' + v("λ") + ' is the wavelength, ' + v("NA") + ' the numerical aperture and ' + v("k") + '<sub>1</sub> a process factor whose practical floor for one exposure is about 0.25 to 0.30.</p>' +
      eq(v("CD") + " = " + v("k") + "<sub>1</sub> · " + fr(v("λ"), v("NA"))) +
      '<table class="mt"><thead><tr><th>Scanner</th><th>' + v("λ") + ' (nm)</th><th>' + v("NA") + '</th><th>Half-pitch at ' + v("k") + '<sub>1</sub> = ' + k1 + '</th></tr></thead><tbody>' +
      tools.map(function (t, i) { return "<tr><td>" + t[0] + "</td><td>" + t[1] + "</td><td>" + t[2] + "</td><td>" + r1(hp[i], 1) + " nm</td></tr>"; }).join("") + "</tbody></table>" +
      '<p>An N2 metal pitch in the low 20s of nm sits below immersion\'s single-exposure limit, so on immersion it needs self-aligned double or quadruple patterning, which multiplies passes. A single EUV exposure prints it directly. This is why each node\'s EUV and immersion layer counts are taken from the process flow of the WFE model, not assumed.</p></section>';
    h += '<section><h2><span>' + (++sn) + '</span>Focus and the process window</h2><p>Depth of focus shrinks with the square of the aperture:</p>' +
      eq(v("DOF") + " = " + v("k") + "<sub>2</sub> · " + fr(v("λ"), v("NA") + "<sup>2</sup>")) +
      '<p>Moving from 0.33 to 0.55 NA cuts depth of focus by about ' + r1(dofRatio, 1) + '×. The process window is the area of dose and focus over which every feature prints within tolerance. A smaller window needs thinner resists, flatter wafers and tighter dose control, and it is why High-NA is adopted layer by layer rather than wholesale.</p></section>';
    (function () {
      var TL = [["Immersion ArF", 193, 1.35, "#dd8123"], ["EUV 0.33 NA", 13.5, 0.33, "#3987e6"], ["High-NA 0.55", 13.5, 0.55, "#90d2ff"]];
      var K = [0.40, 0.30, 0.25], pitch = function (k, t) { return 2 * k * t[1] / t[2]; }, kOf = function (pt, t) { return (pt / 2) * t[2] / t[1]; };
      // k1 scale graphic
      var W = 760, H = 196, x0 = 30, x1 = W - 20, kmin = 0.18, kmax = 0.66, X = function (k) { return x0 + (x1 - x0) * (kmax - k) / (kmax - kmin); };
      var zones = [[0.66, 0.40, "Comfortable", "rgba(48,209,88,.16)", "#58d68d"], [0.40, 0.30, "Tight", "rgba(255,159,10,.16)", "#ffb347"], [0.30, 0.25, "Extreme", "rgba(255,69,58,.18)", "#ff6b61"], [0.25, 0.18, "Below limit", "url(#hatch)", "#8e8e93"]];
      var g = '<svg viewBox="0 0 ' + W + " " + H + '" class="kw" role="img" aria-label="k1 process window scale"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#141417"/><line x1="0" y1="0" x2="0" y2="6" stroke="#3a3a40" stroke-width="2"/></pattern></defs>';
      zones.forEach(function (z) { g += '<rect x="' + X(z[0]) + '" y="34" width="' + (X(z[1]) - X(z[0])) + '" height="44" rx="6" fill="' + z[3] + '"/><text x="' + (X(z[0]) + X(z[1])) / 2 + '" y="26" text-anchor="middle" class="zt" fill="' + z[4] + '">' + z[2] + "</text>"; });
      [0.6, 0.5, 0.4, 0.3, 0.25, 0.2].forEach(function (k) { g += '<line x1="' + X(k) + '" x2="' + X(k) + '" y1="78" y2="84" stroke="#4a4a50"/><text x="' + X(k) + '" y="96" text-anchor="middle" class="ax">' + k.toFixed(2) + "</text>"; });
      var mk = [["ArFi, 76 nm pitch", kOf(76, TL[0]), TL[0][3], 0], ["EUV, 32 nm pitch", kOf(32, TL[1]), TL[1][3], 1], ["EUV, 24 nm pitch", kOf(24, TL[1]), TL[1][3], 0], ["High-NA, 24 nm pitch", kOf(24, TL[2]), TL[2][3], 1], ["High-NA, 16 nm pitch", kOf(16, TL[2]), TL[2][3], 0]];
      mk.sort(function (a, b) { return b[1] - a[1]; });
      mk.forEach(function (m, r) { var x = X(m[1]), ty = 116 + 17 * r, anc = x > W - 200 ? "end" : "start", tx = anc === "end" ? x - 6 : x + 6;
        g += '<line x1="' + x + '" x2="' + x + '" y1="62" y2="' + (ty - 4) + '" stroke="' + m[2] + '" stroke-opacity=".55"/><circle cx="' + x + '" cy="56" r="6" fill="' + m[2] + '" stroke="#0b0b0d" stroke-width="2"/>' +
          '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anc + '" class="ml">' + m[0] + " · <tspan class=\"mv\">" + m[1].toFixed(2) + "</tspan></text>"; });
      g += "</svg>";
      var rows = TL.map(function (t) { return "<tr><td><i class=\"sw\" style=\"background:" + t[3] + "\"></i>" + t[0] + "</td>" + K.map(function (k) { return "<td>" + r1(pitch(k, t), 0) + " nm</td>"; }).join("") + "</tr>"; }).join("");
      // multi-patterning comparison for a 24 nm metal pitch
      var mp = [["Immersion SAQP", 4, kOf(96, TL[0]), TL[0][3], "one mandrel exposure at 96 nm pitch plus cut and block layers; spacers do the pitch division"],
        ["EUV double patterning", 2, kOf(48, TL[1]), TL[1][3], "two exposures at 48 nm pitch, each comfortable; overlay between them must hold a few nm"],
        ["EUV single exposure", 1, kOf(24, TL[1]), TL[1][3], "one pass, but at k1 near 0.30 the window is thin and dose rises to fight stochastics"],
        ["High-NA single exposure", 1, kOf(24, TL[2]), TL[2][3], "one pass with a comfortable window, at lower throughput and half-field stitching"]];
      var mx = 4, bars = mp.map(function (m) { var zc = m[2] >= 0.4 ? "#58d68d" : m[2] >= 0.3 ? "#ffb347" : "#ff6b61";
        return '<div class="mprow"><div class="mpn">' + m[0] + '</div><div class="mpb">' + Array.apply(null, Array(m[1])).map(function () { return '<i style="background:' + m[3] + '"></i>'; }).join("") + '</div><div class="mpk" style="color:' + zc + '">k<sub>1</sub> ' + m[2].toFixed(2) + '</div><div class="mpd">' + m[4] + "</div></div>"; }).join("");
      h += '<section><h2><span>' + (++sn) + '</span>How hard a layer is: the k<sub>1</sub> window</h2>' +
        '<p>Rearranging the Rayleigh criterion gives ' + v("k") + '<sub>1</sub> for any pattern on any scanner, and ' + v("k") + '<sub>1</sub> is the best single measure of how much process window a layer has left.</p>' +
        eq(v("k") + "<sub>1</sub> = " + fr(v("p") + " · " + v("NA"), "2" + v("λ"))) +
        '<p>Two-beam interference sets a hard floor: no single exposure can print lines and spaces below ' + v("k") + '<sub>1</sub> = 0.25, a pitch of ' + v("λ") + '/(2' + v("NA") + '). Real processes stay well above it. Around <b>0.40</b> a layer has a comfortable window: dose, focus and mask errors can all drift without losing yield, and two-dimensional logic patterns still print. Near <b>0.30</b> the window is tight: only regular one-dimensional gratings with strong off-axis illumination survive, and the mask error factor climbs. Between 0.30 and 0.25 is the extreme zone that only the simplest patterns reach in volume.</p>' +
        '<div class="kwrap">' + g + "</div>" +
        '<p class="src">Immersion is expected to reach a minimum pitch of about 76 nm in one exposure, and 0.33 NA EUV is limited to above about 32 nm pitch for two-dimensional patterns and is challenged below 16 nm half-pitch (<a href="https://en.wikipedia.org/wiki/Multiple_patterning" target="_blank" rel="noopener">multiple patterning overview</a>; <a href="https://www.asml.com/en/technology/lithography-principles/rayleigh-criterion" target="_blank" rel="noopener">ASML on the Rayleigh criterion</a>).</p>' +
        '<table class="mt"><thead><tr><th>Minimum pitch</th><th>Comfortable, ' + v("k") + '<sub>1</sub> 0.40</th><th>Tight, 0.30</th><th>Limit, 0.25</th></tr></thead><tbody>' + rows + "</tbody></table>" +
        '<h3 class="mh3">Single versus multi-patterning</h3><p>When a layer sits below the comfortable line, a fab either splits it across several exposures or moves it to a finer tool. Take a 24 nm metal pitch, typical of N3 and N2:</p>' +
        '<div class="mp">' + bars + '<div class="mpl">Each block is one lithography pass on the scanner shown.</div></div>' +
        '<p>Multi-patterning buys back process window with passes. Every extra exposure adds scanner time, a mask, an etch and deposition loop and an overlay budget between layers, and spacer-based schemes add cut layers on top. Single exposure on a finer tool removes those steps but spends the window it gains on stochastics, which is why tight layers run at higher dose. The tracker counts these choices layer by layer in each node\'s process flow, so a move from immersion quadruple patterning to one EUV pass, or from EUV double patterning to High-NA, shows up directly as fewer immersion passes and more EUV ones.</p></section>';
    })();
    h += '<section><h2><span>' + (++sn) + '</span>Dose, photons and stochastics</h2><p>An EUV photon carries ' + r1(eEUV, 1) + ' eV against ' + r1(eArF, 1) + ' eV for ArF, so the same dose delivers about ' + r1(eEUV / eArF, 0) + '× fewer photons. The number landing on a pixel of side ' + v("a") + ' is</p>' +
      eq(v("N") + " = " + fr(v("D") + " · " + v("a") + "<sup>2</sup> · " + v("λ"), v("h") + v("c")) + ",&nbsp;&nbsp;&nbsp;" + fr(v("σ"), v("N")) + " = " + fr("1", "√" + v("N"))) +
      '<p>For a 5 nm pixel at 30 mJ/cm² EUV gives about <b>' + r1(n30) + '</b> photons (shot noise ' + r1(100 / Math.sqrt(n30), 1) + '%). Doubling the dose to 60 mJ/cm² gives ' + r1(n60) + ' (' + r1(100 / Math.sqrt(n60), 1) + '%), while ArF at 30 mJ/cm² delivers ' + r1(nArF) + '. ' +
      'Shot noise shows up as line-edge roughness, and at the tail as missing or merged contacts. The smaller and more isolated the feature, the fewer photons it collects, so contacts and vias run at higher dose than line-and-space metal, and every shrink pushes dose up.</p>' +
      '<p>Dose costs time. With source power reaching the wafer as intensity ' + v("I") + ', a wafer of ' + v("n") + ' fields of area ' + v("A") + ' takes</p>' +
      eq(v("WPH") + " ≈ " + fr("3600", v("t") + "<sub>oh</sub> + " + v("n") + " · (" + v("t") + "<sub>step</sub> + " + fr(v("D") + " · " + v("A"), v("I")) + ")")) +
      '<p>so a high-dose contact layer runs well below the rated throughput.</p>' +
      '<p><b>Pellicles.</b> A pellicle is a thin membrane over the mask that keeps particles out of focus. EUV masks are reflective, so light crosses the pellicle twice, and the intensity reaching the wafer falls with the square of its transmission ' + v("T") + ':</p>' +
      eq(v("I") + "<sub>wafer</sub> = " + v("I") + "<sub>0</sub> · " + v("T") + "<sup>2</sup>,&nbsp;&nbsp;&nbsp;" + v("T") + " = 0.90 ⇒ " + v("T") + "<sup>2</sup> = 0.81") +
      '<p>At about 90% transmission a fifth of the light is lost, which lengthens the dose term above. Logic fabs, with large dies where one particle can kill a chip, mostly run pellicles. DRAM, with small repeating dies and redundancy, mostly does not, which is one reason DRAM gets more passes a tool-day than logic. Newer carbon-nanotube pellicles transmit well above 90% and narrow that gap.</p>' +
      '<p>Rather than model each layer\'s dose and pellicle use, we use effective wafer passes per tool-day measured across a real layer mix, set separately for logic and DRAM, which already includes these effects.</p></section>';
    // ASML scanner roadmap (public: ASML at SPIE EUVL 2026; earlier models from ASML product pages)
    var RM = [
      { p: "NXE", m: "NXE:3400C", y: 2019, w: 170, d: "20", mmo: "≤1.5", st: "Installed base" },
      { p: "NXE", m: "NXE:3600D", y: 2021, w: 160, d: "30", mmo: "≤1.1", st: "Installed base" },
      { p: "NXE", m: "NXE:3800E", y: 2024, w: 220, d: "30", mmo: "≤0.9", st: "Shipping" },
      { p: "NXE", m: "NXE:3800F", y: 2027, w: 260, d: "30", mmo: "≤0.9", st: "In development" },
      { p: "NXE", m: "NXE:4200G", y: 2029, w: 300, d: "30", mmo: "≤0.8", st: "Roadmap" },
      { p: "NXE", m: "NXE:4200H", y: 2031, w: 330, d: "30", mmo: "≤0.7", st: "Roadmap" },
      { p: "EXE", m: "EXE:5200B", y: 2025, w: 175, d: "50", mmo: "≤0.8", st: "Shipping" },
      { p: "EXE", m: "EXE:5200C", y: 2027, w: 190, d: "50", mmo: "≤0.8", st: "Roadmap" },
      { p: "EXE", m: "EXE:5200D", y: 2029, w: 195, d: "50", mmo: "≤0.8", st: "Roadmap" },
      { p: "EXE", m: "EXE:5400E", y: 2031, w: 210, d: "50", mmo: "<0.7", st: "Roadmap, CNT pellicle" }];
    function roadmapChart() {
      var W = 760, H = 300, L = 44, R = 90, T = 18, B = 28, pw = W - L - R, ph = H - T - B, y0 = 2019, y1 = 2032, w0 = 100, w1 = 350;
      var X = function (y) { return L + pw * (y - y0) / (y1 - y0); }, Yv = function (w) { return T + ph - ph * (w - w0) / (w1 - w0); };
      var o = '<svg viewBox="0 0 ' + W + " " + H + '" class="cv rm" role="img" aria-label="ASML EUV scanner throughput by model and year">';
      for (var w = 100; w <= 350; w += 50) o += '<line class="' + (w === 100 ? "bl" : "gl") + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + Yv(w) + '" y2="' + Yv(w) + '"/><text class="ax" x="' + (L - 6) + '" y="' + (Yv(w) + 3.5) + '" text-anchor="end">' + w + "</text>";
      for (var y = 2019; y <= 2031; y += 2) o += '<text class="ax" x="' + X(y) + '" y="' + (H - 8) + '" text-anchor="middle">' + y + "</text>";
      [["NXE", "#2a71e5", "Low-NA (NXE), 30 mJ/cm²"], ["EXE", "#dd8123", "High-NA (EXE), 50 mJ/cm²"]].forEach(function (g) {
        var pts = RM.filter(function (r) { return r.p === g[0]; });
        o += '<polyline fill="none" stroke="' + g[1] + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts.map(function (r) { return X(r.y) + "," + Yv(r.w); }).join(" ") + '"/>';
        pts.forEach(function (r, i) {
          o += '<circle cx="' + X(r.y) + '" cy="' + Yv(r.w) + '" r="4.5" fill="' + g[1] + '" stroke="#111113" stroke-width="2"><title>' + r.m + ": " + r.w + " WpH at " + r.d + " mJ/cm², MMO " + r.mmo + " nm</title></circle>";
          o += '<text class="vl" x="' + X(r.y) + '" y="' + (Yv(r.w) + (g[0] === "EXE" ? 16 : -9)) + '" text-anchor="middle">' + r.m.split(":")[1] + "</text>";
        });
        var last = pts[pts.length - 1];
        o += '<text class="ax" x="' + (X(last.y) + 10) + '" y="' + (Yv(last.w) + 3.5) + '">' + (g[0] === "NXE" ? "Low-NA" : "High-NA") + "</text>";
      });
      return o + "</svg>";
    }
    h += '<section><h2><span>' + (++sn) + '</span>The scanner roadmap</h2><p>Throughput is the lever that turns passes into tools. ASML\'s roadmap raises Low-NA output by roughly half again between the 3800E and the 4200H, while tightening matched-machine overlay (MMO), the overlay error between two different scanners exposing successive layers of the same wafer. High-NA throughput is quoted at a higher dose and rises more slowly.</p>' +
      '<div class="chart" style="margin:6px 0 14px"><div class="ct">Rated throughput by model<span class="cs">wafers an hour</span></div><div class="lg"><span><i style="background:#2a71e5"></i>Low-NA (NXE), at 30 mJ/cm²</span><span><i style="background:#dd8123"></i>High-NA (EXE), at 50 mJ/cm²</span></div>' + roadmapChart() + "</div>" +
      '<table class="mt"><thead><tr><th>Model</th><th>NA</th><th>Resolution</th><th>Throughput</th><th>MMO</th><th>Status</th></tr></thead><tbody>' +
      RM.map(function (r) { return "<tr><td>" + r.m + "</td><td>" + (r.p === "NXE" ? "0.33" : "0.55") + "</td><td>" + (r.p === "NXE" ? "13 nm" : "8 nm") + "</td><td>" + r.w + " WpH @ " + r.d + " mJ/cm²</td><td>" + r.mmo + " nm</td><td>" + r.st + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<p>Two points matter for the outlook. First, a fab\'s scanner count depends on which generation it installs, so every tool is assigned its exact model by install date and sized at that model\'s speed. Second, rated throughput assumes a fixed dose, and in High-NA\'s case the EXE:5400E figure includes a 95% transmissive carbon-nanotube pellicle; real layer mixes run below rated speed, which the effective passes a day capture. Beyond 2032 ASML plans a high-productivity Low-NA platform (NXE:4600) at 400 WpH or more.</p></section>';
    // Immersion (ArFi) roadmap and China export limits (public: ASML product pages and earnings calls; Dutch/US export rules)
    var IM = [
      { m: "NXT:2000i", y: 2018, w: 275, smo: "–", mmo: "2.0–2.5", st: "Installed base", cn: "None since 2023" },
      { m: "NXT:2050i", y: 2020, w: 295, smo: "–", mmo: "1.5 (2.5 to EUV)", st: "Installed base", cn: "None since 2023" },
      { m: "NXT:2100i", y: 2022, w: 295, smo: "0.9", mmo: "1.3", st: "Shipping", cn: "None since 2023" },
      { m: "NXT:2150i", y: 2024, w: 310, smo: "–", mmo: "1.0", st: "Shipping", cn: "None" },
      { m: "Next NXT", y: 2027, w: 330, smo: "–", mmo: "–", st: "From 2027", cn: "None" }];
    var IMC = [{ m: "NXT:1970i", w: 250, smo: "–", mmo: "3.5", st: "No longer offered", cn: "Dutch licence" },
      { m: "NXT:1980Di", w: 275, smo: "1.6", mmo: "2.5", st: "Older platform", cn: "Dutch licence" },
      { m: "NXT:1980Ei", w: 295, smo: "–", mmo: "2.5", st: "Older platform", cn: "Dutch licence" },
      { m: "NXT:1980Fi", w: 330, smo: "–", mmo: "2.5", st: "Shipping since 2023", cn: "Not confirmed" }];
    // Chinese-owned fabs' immersion fleet by model, cumulative year-end units (Center for Technology & Statecraft)
    function fleetChart() {
      var Y = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "1Q26"];
      var F = [["NXT:1970i and older", "#5c3a17", [37, 40, 40, 40, 40, 40, 44, 45]], ["NXT:1980i", "#dd8123", [0, 14, 27, 44, 79, 170, 258, 270]],
        ["NXT:2050i", "#f2b56b", [0, 0, 2, 6, 22, 22, 22, 22]], ["NXT:2100i", "#fbe3c2", [0, 0, 0, 0, 6, 6, 6, 6]]];
      var W = 760, H = 250, L = 44, R = 12, T = 22, B = 28, pw = W - L - R, ph = H - T - B, mx = 350, bw = 46;
      var Yv = function (n) { return T + ph - ph * n / mx; };
      var o = '<svg viewBox="0 0 ' + W + " " + H + '" class="cv rm" role="img" aria-label="Immersion scanners installed at Chinese-owned fabs by model, 2019 to 1Q26">';
      for (var g = 0; g <= 300; g += 100) o += '<line class="' + (g ? "gl" : "bl") + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + Yv(g) + '" y2="' + Yv(g) + '"/><text class="ax" x="' + (L - 6) + '" y="' + (Yv(g) + 3.5) + '" text-anchor="end">' + g + "</text>";
      Y.forEach(function (y, k) {
        var x = L + pw * (k + 0.5) / Y.length, n = 0;
        F.forEach(function (f) {
          var u = f[2][k]; if (!u) return;
          var y1 = Yv(n + u), h1 = Yv(n) - y1; n += u;
          o += '<rect x="' + (x - bw / 2) + '" y="' + y1 + '" width="' + bw + '" height="' + Math.max(h1 - 1.5, 1.5) + '" rx="1.5" fill="' + f[1] + '"><title>' + y + ", " + f[0] + ": " + u + "</title></rect>";
        });
        o += '<text class="vl" x="' + x + '" y="' + (Yv(n) - 7) + '" text-anchor="middle">' + n + '</text><text class="ax" x="' + x + '" y="' + (H - 8) + '" text-anchor="middle">' + y + "</text>";
      });
      return { svg: o + "</svg>", lg: F.map(function (f) { return '<span><i style="background:' + f[1] + '"></i>' + f[0] + "</span>"; }).join("") };
    }
    function imChart() {
      var W = 760, H = 260, L = 44, R = 150, T = 18, B = 28, pw = W - L - R, ph = H - T - B, y0 = 2018, y1 = 2030, w0 = 200, w1 = 350;
      var X = function (y) { return L + pw * (y - y0) / (y1 - y0); }, Yv = function (w) { return T + ph - ph * (w - w0) / (w1 - w0); };
      var o = '<svg viewBox="0 0 ' + W + " " + H + '" class="cv rm" role="img" aria-label="ASML immersion scanner throughput by model, with the model China is assumed to buy">';
      for (var w = 200; w <= 350; w += 50) o += '<line class="' + (w === 200 ? "bl" : "gl") + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + Yv(w) + '" y2="' + Yv(w) + '"/><text class="ax" x="' + (L - 6) + '" y="' + (Yv(w) + 3.5) + '" text-anchor="end">' + w + "</text>";
      for (var y = 2018; y <= 2030; y += 2) o += '<text class="ax" x="' + X(y) + '" y="' + (H - 8) + '" text-anchor="middle">' + y + "</text>";
      // Model China is assumed to buy: dashed line, secondary text colour, named at its end
      var cy = Yv(275);
      o += '<polyline fill="none" stroke="#a1a1a6" stroke-width="1.5" stroke-dasharray="6 4" points="' + [[2018, 275], [2030, 275]].map(function (q) { return X(q[0]) + "," + Yv(q[1]); }).join(" ") + '"/>';
      o += '<text class="ax" x="' + (W - R + 8) + '" y="' + (cy - 2) + '">China</text><text class="ax" x="' + (W - R + 8) + '" y="' + (cy + 11) + '">NXT:1980Di, 275 (assumed)</text>';
      o += '<polyline fill="none" stroke="#dd8123" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + IM.map(function (r) { return X(r.y) + "," + Yv(r.w); }).join(" ") + '"/>';
      IM.forEach(function (r) {
        o += '<circle cx="' + X(r.y) + '" cy="' + Yv(r.w) + '" r="4.5" fill="#dd8123" stroke="#111113" stroke-width="2"><title>' + r.m + ": " + r.w + " WpH</title></circle>";
        o += '<text class="vl" x="' + X(r.y) + '" y="' + (Yv(r.w) - 9) + '" text-anchor="middle">' + r.m.replace("NXT:", "") + "</text>";
      });
      var last = IM[IM.length - 1];
      o += '<text class="ax" x="' + (X(last.y) + 10) + '" y="' + (Yv(last.w) + 17) + '">Outside China</text>';
      return o + "</svg>";
    }
    h += '<section><h2><span>' + (++sn) + '</span>Immersion scanners and China</h2><p>Immersion (ArF at 193 nm, NA 1.35) still prints most patterned layers on a leading-edge wafer, including the multi-patterned ones EUV does not take. Its throughput has climbed more slowly than EUV\'s, and ASML says its immersion tools move to about 330 wafers an hour from 2027.</p>' +
      '<div class="chart" style="margin:6px 0 14px"><div class="ct">Immersion throughput by model<span class="cs">wafers an hour</span></div><div class="lg"><span><i style="background:#dd8123"></i>Flagship immersion, outside China</span><span><i style="background:transparent;border-top:1.5px dashed #a1a1a6;height:0;border-radius:0;width:12px;vertical-align:3px"></i>1980-series model assumed for China</span></div>' + imChart() + "</div>" +
      '<table class="mt"><thead><tr><th>Model</th><th>Throughput</th><th>SMO (nm)</th><th>MMO (nm)</th><th>Status</th><th>China</th></tr></thead><tbody>' +
      IM.map(function (r) { return "<tr><td>" + r.m + "</td><td>" + r.w + " WpH</td><td>" + r.smo + "</td><td>" + r.mmo + "</td><td>" + r.st + "</td><td>" + r.cn + "</td></tr>"; }).join("") +
      IMC.map(function (r) { return "<tr><td>" + r.m + "</td><td>" + r.w + " WpH</td><td>" + r.smo + "</td><td>" + r.mmo + "</td><td>" + r.st + "</td><td>" + r.cn + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<p class="src">Sources: ASML product pages and <a href="https://lithowar.com/lithography-war/">LithoWar</a> where ASML does not publish the figure. A dash means we have no figure.</p>' +
      '<p><b>Two kinds of overlay.</b> Single-machine overlay (SMO) is the placement error when both layers run on the same scanner and wafer chuck. Matched-machine overlay (MMO) is the error between two different scanners, typically 1.5 to 2 times worse. Fabs run on matched sets, because holding every wafer to one machine would stall the line. Resolution has not moved since NA 1.35, so each new immersion model has mainly bought tighter overlay and more wafers an hour.</p>' +
      '<p><b>Overlay is the control line.</b> Export rules use single-machine overlay, because it decides whether a tool can multi-pattern at advanced nodes. The Netherlands has required a licence for the NXT:2000i and later (1.5 nm or tighter) since September 2023, and for the NXT:1970i and 1980i since September 2024. US rules from October 2023 also cover tools between 1.5 and 2.4 nm at advanced fabs. The NXT:1965Ci falls outside the rules but is no longer sold new. In practice, nothing newer than the NXT:1980i has reached China since the end of 2023.</p>' +
      (function () { var fc = fleetChart(); return '<div class="chart" style="margin:6px 0 14px"><div class="ct">China\'s immersion fleet by model<span class="cs">scanners at Chinese-owned fabs, year end</span></div><div class="lg">' + fc.lg + "</div>" + fc.svg + "</div>"; })() +
      '<p class="src">Source: <a href="https://techstatecraft.org/duv/">Center for Technology &amp; Statecraft</a> estimates; excludes foreign-owned fabs in China. The six NXT:2100i are attributed to CXMT.</p>' +
      '<p><b>Who buys the tools.</b> Each tool is shown at the fab whose capacity needs it, which does not mean ASML sold it to that fab. Where the fab\'s owner is on the US Entity List, or no owner is known, the row says the tool buyer is not disclosed. Dutch exports sit outside the US list\'s foreign-product rule, so sales to those fabs depend on Dutch licences, which are not public. SMIC\'s SN1 and SN2 tools are dated to 2021 to 2023, because it is reported to have <a href="https://www.csis.org/analysis/deepseek-huawei-export-controls-and-future-us-china-ai-race">stockpiled scanners</a> before the Dutch rules. The exact quarters are our estimate.</p>' +
      '<p><b>How models are assigned.</b> ASML reports immersion units, not models. For 2019 to 2023, China\'s units and models follow the Center for Technology &amp; Statecraft counts. Every other split up to 3Q26 is our own estimate. Fabs outside China move from the NXT:2000i to the 2050i, 2100i and 2150i. From 2024 China takes the 1980 series, and we assume all of it is the Di (275 wafers an hour), in history and in the outlook. The faster Fi (330) has shipped since 2023, but ASML does not name its buyers, no published count puts it in China, and its licence status is not confirmed.</p>' +
      (function () {
        var cell = function (l) { var n = l.reduce(function (a, m) { return a + m[1]; }, 0); return "<td><b>" + n + "</b><br><small>" + l.map(function (m) { return m[1] + " " + m[0].replace("NXT:", ""); }).join(", ") + "</small></td>"; };
        return '<table class="mt"><thead><tr><th>Year</th><th>EUV customers</th><th>Chinese-owned fabs</th><th>Foreign-owned fabs in China</th><th>Other fabs</th></tr></thead><tbody>' +
          (D.arfi_split || []).map(function (r) { return "<tr><td>" + r.y + "</td>" + cell(r.euv) + cell(r.cn) + cell(r.fo) + cell(r.oth) + "</tr>"; }).join("") + "</tbody></table>" +
          '<p class="src">Reported immersion units by customer group and model. Yearly totals are ASML\'s.</p>';
      })() +
      '<p><b>Working around the limit.</b> A fab with looser tools can still reach a tighter node by paying in capacity: holding wafers to one machine or a very small matched set, measuring more alignment marks at lower speed, or reworking lots that miss overlay. A 30% rework rate needs about 30% more exposures. The tracker does not add this penalty, so immersion need at China\'s most advanced fabs could be higher than shown.</p>' +
      '<p><b>Why overlay locks in ASML.</b> An etch tool only has to match others working on the same layer, so each layer can use a different supplier. A scanner has to land on patterns made by every scanner before it, so the whole stack has to match. At N3 and N2 the whole overlay budget for a critical layer pair is only a few nanometres, and the immersion layers that sit beside EUV layers must land on the EUV tool\'s grid. ASML matches its immersion fleet to its own EUV fleet, sharing grid calibration and metrology, so a fab that runs ASML EUV buys ASML immersion for those layers. The EUV monopoly therefore extends into immersion: the tracker gives EUV fabs no Nikon immersion share, and Nikon\'s share sits only in fabs without EUV.</p>' +
      '<p>The overlay limit compounds. Without EUV, Chinese 7 nm and 5 nm-class flows rely on self-aligned double and quadruple patterning, so each wafer needs several times the immersion passes of an EUV flow, on tools with looser overlay. China therefore needs far more immersion scanners per wafer than fabs elsewhere, which is why it takes a large share of ASML\'s immersion output and why each China tool is sized at its own model\'s speed.</p></section>';
    if (M) {
      var pd = M.cap * 1000 * M.euv / M.days, eff = M.wppd_lna * M.avail_lna, t = pd / eff;
      var spd = M.speed || {}, base = spd["NXE:3800E"] || 220;
      var rows = Object.keys(spd).map(function (k) { var e = eff * spd[k] / base; return "<tr><td>" + k + "</td><td>" + spd[k] + "</td><td>" + r1(e) + "</td><td>" + r1(pd / e, 1) + "</td><td><b>" + Math.ceil(pd / e - 1e-9) + "</b></td></tr>"; }).join("");
      var pa = M.cap * 1000 * M.arfi_best / M.days, ps = M.cap * 1000 * M.arfi_std / M.days;
      var ta = pa / (M.wppd_ab * M.avail_arfi), ts = ps / (M.wppd_as * M.avail_arfi);
      h += '<section><h2><span>' + (++sn) + '</span>Worked example: one N2 phase</h2><p>Take a ' + M.cap + ' kwpm N2 phase, one standard TSMC cleanroom at this node. The process flow has <b>' + M.euv + '</b> EUV exposures per wafer. The scanners must deliver</p>' +
        eq(v("P") + " = " + fr(v("C") + " · " + v("E"), v("d")) + " = " + fr(r1(M.cap * 1000) + " × " + M.euv, M.days) + " = " + r1(pd) + " passes a day") +
        '<p>Each Low-NA tool manages about ' + r1(M.wppd_lna) + ' effective passes a day across the logic layer mix, available ' + r1(M.avail_lna * 100) + '% of the time once uptime and utilisation are counted. Tools are whole units, so the count rounds up:</p>' +
        eq(v("T") + " = ⌈" + fr(v("P"), v("W") + " · " + v("α")) + "⌉ = ⌈" + fr(r1(pd), r1(M.wppd_lna) + " × " + M.avail_lna) + "⌉ = ⌈" + r1(t, 1) + "⌉ = " + Math.ceil(t)) +
        '<p>Faster generations need fewer tools for the same phase. Throughput scales with the model installed:</p>' +
        '<table class="mt"><thead><tr><th>Model</th><th>WPH</th><th>Effective passes a day</th><th>Before rounding</th><th>Tools installed</th></tr></thead><tbody>' + rows + "</tbody></table>" +
        '<p>The same phase also runs ' + M.arfi_best + ' critical and ' + M.arfi_std + ' less critical immersion exposures. Each tool type is rounded up to whole scanners on its own:</p>' +
        eq(v("T") + "<sub>ArFi</sub> = ⌈" + r1(ta, 1) + "⌉ + ⌈" + r1(ts, 1) + "⌉ = " + Math.ceil(ta) + " + " + Math.ceil(ts) + " = " + (Math.ceil(ta) + Math.ceil(ts))) +
        '<p>so <b>' + (Math.ceil(ta) + Math.ceil(ts)) + '</b> immersion scanners sit alongside the EUV fleet. Fractions never appear in the outlook: a phase that needs 8.1 tools gets 9.</p></section>';
    }
    h += '<section><h2><span>' + (++sn) + '</span>The moving parts</h2><p>A tool count is the product of many inputs, and each is tracked separately so that any number can be traced to its source:</p><div class="parts">' +
      [["Cleanroom", "area per phase, fixed when built"], ["Node", "sets tools per kwpm and so capacity per area"], ["Process flow", "exposures by type, multi-patterning in full"],
       ["Ramp", "first tool to volume, at most six quarters for a new fab"], ["Conversions", "old node drains as the new one fills"], ["Scanner model", "throughput and overlay of the generation actually installed"],
       ["Availability", "uptime and utilisation by tool type and year"], ["Dose and pellicles", "layer mix and pellicle loss, inside the effective passes a day"], ["Recognition", "installs dated when ASML books the revenue"],
       ["Supply", "ASML build limits; excess demand queues"], ["Export rules", "China limited to the licensed NXT:1980 series, at its own speed"], ["History", "every past tool placed and matched to ASML"]]
      .map(function (x) { return "<div><b>" + x[0] + "</b><span>" + x[1] + "</span></div>"; }).join("") + "</div></section>";
    h += '<section><h2><span>' + (++sn) + '</span>How it is accounted</h2><ul>' +
      "<li><b>Every tool is placed.</b> Each scanner has a model, an install quarter and a fab phase. History reconciles exactly to ASML's reported units.</li>" +
      "<li><b>Timing.</b> Tools arrive ahead of volume production and ramp over at most six quarters for a new fab. Installs count when ASML recognises revenue.</li>" +
      "<li><b>Conversions.</b> When a line moves to a new node, the old capacity drains as the new one fills, so nothing is counted twice.</li>" +
      "<li><b>Supply.</b> Where demand runs ahead of what ASML can build, installs queue into later quarters rather than being scaled to fit.</li>" +
      "<li><b>No tuning.</b> When a total looks wrong, capacity, timing or conversions are fixed at the source. Outputs are never scaled to land a number.</li></ul></section>";
    a.innerHTML = h; f.appendChild(a);
    return f;
  }

  // ---------- chrome

  function disclaimerView() {
    var f = document.createDocumentFragment(), a = el("article", "method legal");
    a.innerHTML = '<header><div class="kick">Disclaimer</div><h1>About these figures</h1><p class="ab">An independent outlook for fab capacity and lithography tools, built from public information, for general information only.</p></header>' +
      '<section><h2><span>1</span>About this site</h2><p>ProcessWindow Global Fab Tracker is an independent, non-commercial project that follows semiconductor fab capacity and lithography tool installs. It is provided for general information and educational purposes only.</p></section>' +
      '<section><h2><span>2</span>Estimates, not forecasts</h2><p>The figures are our own estimates of capacity in wafers and of scanner units, built from public information and the engineering assumptions on the <a href="#method">Method</a> page. They are not official forecasts and do not represent the views, guidance or plans of any company named here. Actual outcomes may differ materially.</p></section>' +
      '<section><h2><span>3</span>Not advice</h2><p>Nothing here is investment, financial, legal or tax advice, or a recommendation to take any action. Please do not rely on it for investment or business decisions.</p></section>' +
      '<section><h2><span>4</span>Sources</h2><p>The site uses only publicly available information, such as company reports, filings, technical papers, conference material and press coverage, together with our own calculations.</p></section>' +
      '<section><h2><span>5</span>Accuracy</h2><p>We aim to be accurate but cannot guarantee it. Public information can be incomplete or wrong, our estimates involve judgement, and figures, including history, are revised as new information appears.</p></section>' +
      '<section><h2><span>6</span>Independence</h2><p>The site is not affiliated with, sponsored by or endorsed by any company it covers. Company and product names are trademarks of their owners and are used only to identify them. To the extent permitted by law, we accept no liability for any loss arising from use of the site.</p></section>' +
      '<section><h2><span>7</span>Corrections</h2><p>If you spot something wrong, please send a correction with a public source and we will review it.</p></section>';
    f.appendChild(a); return f;
  }

  var SMALL = { a: 1, an: 1, and: 1, as: 1, at: 1, by: 1, for: 1, from: 1, in: 1, nor: 1, of: 1, on: 1, or: 1, per: 1, the: 1, to: 1, vs: 1, via: 1, with: 1 };
  function tc(str) {
    var first = true;
    return str.replace(/[A-Za-z][A-Za-z'’]*/g, function (w, off, all) {
      var prev = all.slice(0, off), isFirst = !/[A-Za-z0-9]/.test(prev) || /[:—–]\s*$/.test(prev);
      var lw = w.toLowerCase();
      if (!isFirst && SMALL[lw] && w === lw) return w;
      if (w !== lw && w !== w[0] + w.slice(1).toLowerCase()) return w; // keep ASML, EUV, kwpm-like mixed
      if (/^(kwpm|wph|nm|mm|k|bn|m)$/i.test(w)) return w;
      return w[0].toUpperCase() + w.slice(1);
    });
  }
  function titleCase(root) {
    var sel = "h1, h2, h3, .hl, .ct .cn, details.card > summary, .chart .ct, .tile .k, .kick, .node b";
    root.querySelectorAll(sel).forEach(function (e) {
      e.childNodes.forEach(function (n) { if (n.nodeType === 3 && n.nodeValue.trim()) n.nodeValue = tc(n.nodeValue); });
      e.querySelectorAll(":scope > .cn").forEach(function (c) { c.textContent = tc(c.textContent); });
    });
  }
  // ---------- quarters, timelines, map, history, updates, CSV
  function qIdx(q) { var m = /^([1-4])Q(\d{2})$/.exec(q || ""); return m ? (2000 + +m[2] - Y[0]) * 4 + (+m[1] - 1) : null; }
  function allRows(filter) {
    var out = [];
    D.sections.forEach(function (s) {
      var warm = s.id.indexOf("cn") === 0;
      s.tables.forEach(function (t, i) {
        t.groups.forEach(function (g) { g.rows.forEach(function (r) { if (!filter || filter(r, s, t)) out.push({ r: r, s: s, t: t, c: coColour(t.company, i, warm) }); }); });
      });
    });
    return out;
  }
  // Gantt of phases: faint from first tool to volume production, then solid while capacity ramps
  function timeline(items, opts) {
    opts = opts || {};
    var NQ = Y.length * 4, rowH = 22, L = narrow ? 120 : 250, R = 54, W = 1100, T = 22, H = T + items.length * rowH + 6;
    var pw = W - L - R, qx = function (i) { return L + pw * Math.max(0, Math.min(NQ, i)) / NQ; };
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("class", "tl"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", opts.label || "Phase timeline");
    function add(tag, at, par) { var e = document.createElementNS(ns, tag); for (var k in at) e.setAttribute(k, at[k]); (par || svg).appendChild(e); return e; }
    Y.forEach(function (y, j) {
      var x = qx(j * 4); add("line", { x1: x, x2: x, y1: T - 6, y2: H, class: "tg" });
      var t = add("text", { x: x + pw / Y.length / 2, y: 12, class: "ax", "text-anchor": "middle" }); t.textContent = String(y);
    });
    items.forEach(function (it, k) {
      var r = it.r, y = T + k * rowH, cy = y + rowH / 2, f = qIdx(r.ft), h = qIdx(r.hvm), cap = r.v.cap || [];
      var g = add("g", { class: "tr" });
      add("rect", { x: 0, y: y, width: W, height: rowH, class: "rowbg" }, g);
      var lb = add("text", { x: L - 10, y: cy + 4, class: "lb", "text-anchor": "end" }, g);
      var lt = (opts.co ? it.t.company + " · " : "") + r.fab + (r.phase ? " " + r.phase : ""); lb.textContent = lt.length > 34 ? lt.slice(0, 33) + "…" : lt;
      var nd = add("text", { x: L - 10, y: cy + 4, class: "nd", "text-anchor": "end" }, g); nd.textContent = "";
      if (f != null && (h == null || h > f)) add("rect", { x: qx(f), y: cy - 3, width: Math.max(2, qx(h == null ? NQ : h) - qx(f)), height: 6, rx: 3, fill: it.c, opacity: 0.32 }, g);
      if (h != null && h < NQ) add("rect", { x: qx(h), y: cy - 5, width: Math.max(3, qx(NQ) - qx(h)), height: 10, rx: 5, fill: it.c }, g);
      if (h != null && h < 0 && f == null) add("rect", { x: qx(0), y: cy - 5, width: qx(NQ) - qx(0), height: 10, rx: 5, fill: it.c }, g);
      if (f != null && f >= 0 && f < NQ) add("circle", { cx: qx(f), cy: cy, r: 3, fill: it.c }, g);
      var c5 = cap[cap.length - 1];
      if (c5) { var v = add("text", { x: W - 6, y: cy + 4, class: "cv5", "text-anchor": "end" }, g); v.textContent = fmt(c5, "cap"); }
      var hit = add("rect", { x: 0, y: y, width: W, height: rowH, fill: "transparent" }, g);
      hit.addEventListener("mousemove", function (ev) {
        tipShow(ev, '<div class="th">' + esc(it.t.company) + " · " + esc(r.fab) + (r.phase ? " " + esc(r.phase) : "") + "</div>" +
          '<div class="tr"><span>Node</span><b>' + esc(r.node || "–") + "</b></div>" +
          '<div class="tr"><span>Location</span><b>' + esc(r.loc || "–") + "</b></div>" +
          '<div class="tr"><span>First tool</span><b>' + esc(r.ft || "–") + '</b></div><div class="tr"><span>Volume production</span><b>' + esc(r.hvm || "–") + "</b></div>" +
          '<div class="tr tt"><span>Capacity end-' + Y[Y.length - 1] + "</span><b>" + fmt(c5, "cap") + " kwpm</b></div>");
        g.classList.add("on");
      });
      hit.addEventListener("mouseleave", function () { tipHide(); g.classList.remove("on"); });
    });
    var x0 = add("text", { x: W - 6, y: 12, class: "ax", "text-anchor": "end" }); x0.textContent = "kwpm " + Y[Y.length - 1];
    var w = el("div", "tlw"); w.appendChild(svg);
    w.appendChild(el("div", "tlk", '<span><i class="a"></i>First tool to volume production</span><span><i class="b"></i>In volume production</span><span>Value: capacity at end-' + Y[Y.length - 1] + "</span>"));
    return w;
  }
  function cardTimeline(t, i, warm) {
    var NQ = Y.length * 4, items = [];
    t.groups.forEach(function (g) { g.rows.forEach(function (r) {
      var f = qIdx(r.ft), h = qIdx(r.hvm);
      if ((f != null && f >= 0 && f < NQ) || (h != null && h >= 0 && h < NQ)) items.push({ r: r, t: t, c: coColour(t.company, i, warm) });
    }); });
    items.sort(function (a, b) { return (qIdx(a.r.hvm) == null ? 99 : qIdx(a.r.hvm)) - (qIdx(b.r.hvm) == null ? 99 : qIdx(b.r.hvm)); });
    if (!items.length) return el("div", "note pad", "No phases start or reach volume production in " + Y[0] + "–" + Y[Y.length - 1] + ".");
    var w = timeline(items, { label: t.company + " timeline" });
    w.insertBefore(el("div", "note pad", "Phases that get their first tool or reach volume production in " + Y[0] + "–" + Y[Y.length - 1] + ", by start of volume production."), w.firstChild);
    return w;
  }
  function comingOnline() {
    var NQ = Y.length * 4;
    var items = allRows(function (r) { var h = qIdx(r.hvm); return h != null && h >= 4 && h < NQ && (r.v.cap || [])[Y.length - 1] > 0; });
    items.sort(function (a, b) { return b.r.v.cap[Y.length - 1] - a.r.v.cap[Y.length - 1]; });
    items = items.slice(0, 12).sort(function (a, b) { return qIdx(a.r.hvm) - qIdx(b.r.hvm); });
    var c = el("div", "card tlcard");
    c.appendChild(el("div", "ct2", '<span class="cn">Coming Online</span><span class="cs">The 12 largest phases reaching volume production in ' + (Y[0] + 1) + "–" + Y[Y.length - 1] + "</span>"));
    c.appendChild(timeline(items, { co: true, label: "Largest phases coming online" }));
    return c;
  }

  var CITY = {"Austin":[-97.74,30.27],"Beijing":[116.4,39.9],"Boise":[-116.2,43.62],"Chandler":[-111.84,33.3],"Cheongju":[127.49,36.64],"Chitose":[141.65,42.82],"Giheung":[127.1,37.22],"Grimes County":[-96.0,30.55],"Hefei":[117.23,31.82],"Hillsboro":[-122.99,45.52],"Hiroshima":[132.46,34.39],"Hsinchu":[120.97,24.8],"Hwaseong":[126.83,37.2],"Icheon":[127.44,37.27],"Jinjiang":[118.55,24.78],"Kaohsiung":[120.31,22.63],"Kiryat Gat":[34.76,31.61],"Kumamoto":[130.71,32.8],"Leixlip":[-6.5,53.37],"Licking County":[-82.7,40.08],"Manassas":[-77.48,38.75],"Nanjing":[118.8,32.06],"New Taipei":[121.46,25.01],"Onondaga":[-76.15,43.15],"Phoenix":[-112.07,33.45],"Pyeongtaek":[127.11,36.99],"Shanghai":[121.47,31.23],"Shenzhen":[114.06,22.54],"Taichung":[120.68,24.15],"Tainan":[120.21,22.99],"Taoyuan":[121.3,24.99],"Taylor":[-97.41,30.57],"Tongluo":[120.79,24.49],"Wuhan":[114.31,30.59],"Wuxi":[120.31,31.49],"Yongin":[127.18,37.24],"Dresden":[13.74,51.05],"Magdeburg":[11.63,52.12]};
  function cityOf(loc) { var c = String(loc || "").split(",")[0].replace(/\s*\(.*\)/, "").trim(); return CITY[c] ? c : null; }
  function fabMap() {
    var M = window.WMAP; if (!M) return null;
    var k5 = Y.length - 1, agg = {}, seg = st.mapSeg || "logic";
    allRows(function (r, s) { return (s.id.indexOf("dram") >= 0 ? "dram" : "logic") === seg; }).forEach(function (it) {
      var c = cityOf(it.r.loc), v = (it.r.v.cap || [])[k5] || 0; if (!c || v <= 0) return;
      var a = agg[c] = agg[c] || { city: c, loc: it.r.loc.replace(/\s*\(.*\)/, ""), cap: 0, co: {}, n: 0 };
      a.cap += v; a.n++; a.co[it.t.company] = a.co[it.t.company] || { v: 0, c: it.c }; a.co[it.t.company].v += v;
    });
    var pts = Object.keys(agg).map(function (k) { return agg[k]; });
    var proj = function (ll) { var lam = ll[0] * Math.PI / 180, phi = ll[1] * Math.PI / 180; return [M.tx + M.scale * lam, M.ty - M.scale * Math.log(Math.tan(Math.PI / 4 + phi / 2))]; };
    var maxCap = Math.max.apply(null, pts.map(function (p) { return p.cap; }));
    var ns = "http://www.w3.org/2000/svg";
    function panel(vb, zoom, cls) {
      var svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", vb.join(" ")); svg.setAttribute("class", "map " + cls);
      svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Fab map");
      var land = document.createElementNS(ns, "path"); land.setAttribute("d", M.d); land.setAttribute("class", "land"); svg.appendChild(land);
      pts.slice().sort(function (a, b) { return b.cap - a.cap; }).forEach(function (p) {
        var xy = proj(CITY[p.city]), top = Object.keys(p.co).sort(function (a, b) { return p.co[b].v - p.co[a].v; });
        var r = (3 + 17 * Math.sqrt(p.cap / maxCap)) / zoom;
        var g = document.createElementNS(ns, "g"); g.setAttribute("class", "pt");
        var halo = document.createElementNS(ns, "circle"); halo.setAttribute("cx", xy[0]); halo.setAttribute("cy", xy[1]); halo.setAttribute("r", r * 1.9); halo.setAttribute("fill", p.co[top[0]].c); halo.setAttribute("class", "halo"); g.appendChild(halo);
        var c = document.createElementNS(ns, "circle"); c.setAttribute("cx", xy[0]); c.setAttribute("cy", xy[1]); c.setAttribute("r", r); c.setAttribute("fill", p.co[top[0]].c);
        c.setAttribute("stroke", "#0b0b0d"); c.setAttribute("stroke-width", 1.2 / zoom); g.appendChild(c);
        g.addEventListener("mousemove", function (ev) {
          tipShow(ev, '<div class="th">' + esc(p.loc) + "</div>" + top.map(function (n) { return '<div class="tr"><i style="background:' + p.co[n].c + '"></i><span>' + esc(n) + "</span><b>" + fmt(p.co[n].v, "cap") + "</b></div>"; }).join("") +
            '<div class="tr tt"><span>' + p.n + " phase" + (p.n > 1 ? "s" : "") + ", end-" + Y[k5] + "</span><b>" + fmt(p.cap, "cap") + " kwpm</b></div>");
          g.classList.add("on");
        });
        g.addEventListener("mouseleave", function () { tipHide(); g.classList.remove("on"); });
        svg.appendChild(g);
      });
      return svg;
    }
    var a = proj([104, 44]), b = proj([144, 20.5]), z = (M.W) / (b[0] - a[0]);
    var c = el("div", "card mapcard");
    c.appendChild(el("div", "ct2", '<span class="cn">Where the Capacity Sits</span><span class="cs">' + (seg === "logic" ? "Logic" : "DRAM") + " capacity at end-" + Y[k5] + " by city, including China, sized by kwpm and coloured by the largest company there</span>"));
    var vt = el("div", "vt");
    [["Logic", "logic"], ["DRAM", "dram"]].forEach(function (o) { var b = el("button", "", o[0]); b.setAttribute("aria-pressed", String(seg === o[1])); b.onclick = function () { st.mapSeg = o[1]; render(true); }; vt.appendChild(b); });
    c.appendChild(vt);
    var row = el("div", "maps");
    var w1 = el("div", "mp1"); w1.appendChild(panel([0, 0, M.W, M.H], 1, "world")); w1.appendChild(el("div", "mlab", "World"));
    var w2 = el("div", "mp2"); w2.appendChild(panel([a[0], a[1], b[0] - a[0], (b[0] - a[0]) * 0.75], z * 0.75, "asia")); w2.appendChild(el("div", "mlab", "East Asia"));
    row.appendChild(w1); row.appendChild(w2); c.appendChild(row);
    var cos = {}; pts.forEach(function (p) { Object.keys(p.co).forEach(function (n) { cos[n] = cos[n] || { v: 0, c: p.co[n].c }; cos[n].v += p.co[n].v; }); });
    var lg = el("div", "mlg"); Object.keys(cos).sort(function (x, y) { return cos[y].v - cos[x].v; }).slice(0, 12).forEach(function (n) { lg.appendChild(el("span", "", '<i style="background:' + cos[n].c + '"></i>' + esc(n))); });
    c.appendChild(lg);
    return c;
  }

  // reported history then the outlook, on one axis per tool family
  // reported years in a chart with several lines: same hue, darker
  function mute(c) { var n = parseInt(c.slice(1), 16); return "rgb(" + [n >> 16, n >> 8 & 255, n & 255].map(function (v) { return Math.round(v * 0.62); }).join(",") + ")"; }
  function histChart(title, sub, series, kind, tip) {
    var ys = D.history.years, nR = ys.indexOf(Y[0]) + 1;
    var card = el("div", "chart wide");
    var tot = ys.map(function (y, j) { return series.reduce(function (a, s) { return a + (s.v[j] || 0); }, 0); });
    card.appendChild(el("div", "ct", '<span class="cn">' + esc(title) + '</span><span class="cs">' + esc(sub) + "</span>"));
    card.appendChild(el("div", "chd", "<b>" + fmt(tot[ys.length - 1], kind) + "</b><span>in " + ys[ys.length - 1] + " · " + fmt(tot[nR - 1], kind) + " in " + ys[nR - 1] + "</span>"));
    var lg = el("div", "lg"); if (!tip) lg.appendChild(el("span", "", '<i style="background:#5b5b63"></i>Reported'));
    series.forEach(function (s) { lg.appendChild(el("span", "", '<i style="background:' + s.c + '"></i>' + esc(s.name) + (series.length > 1 ? "" : " outlook"))); });
    card.appendChild(lg);
    var W = narrow ? 400 : 760, Hh = narrow ? 230 : 210, L = narrow ? 30 : 38, R = 6, T = 20, B = 22, pw = W - L - R, ph = Hh - T - B;
    var step = niceStep(Math.max.apply(null, tot) * 1.1 / 4), nt = Math.ceil(Math.max.apply(null, tot) * 1.1 / step), mx = step * nt;
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + Hh); svg.setAttribute("class", "cv"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", title);
    function add(tag, at, par) { var e = document.createElementNS(ns, tag); for (var k in at) e.setAttribute(k, at[k]); (par || svg).appendChild(e); return e; }
    for (var t = 0; t <= nt; t++) { var gy = T + ph - ph * t / nt; add("line", { x1: L, x2: W - R, y1: gy, y2: gy, class: t ? "gl" : "bl" }); var tx = add("text", { x: L - 6, y: gy + 3.5, class: "ax", "text-anchor": "end" }); tx.textContent = kind === "rev" ? fmt(step * t, "rev") : tickFmt(step * t); }
    var band = pw / ys.length, bw = Math.min(30, band * 0.58);
    var dx = L + band * nR; add("line", { x1: dx, x2: dx, y1: T - 8, y2: T + ph, class: "div" });
    var lt = add("text", { x: dx - 6, y: T - 8, class: "ax", "text-anchor": "end" }); lt.textContent = "Reported";
    var rt = add("text", { x: dx + 6, y: T - 8, class: "ax", "text-anchor": "start" }); rt.textContent = "Outlook";
    ys.forEach(function (y, j) {
      var cx = L + band * j + band / 2, x = cx - bw / 2, acc = 0, rep = j < nR, gq = add("g", { class: "col" });
      series.forEach(function (s, i) {
        var v = s.v[j] || 0; if (v <= 0) return;
        var h = ph * v / mx, y0 = T + ph - ph * (acc + v) / mx, last = i === series.length - 1 || !series.slice(i + 1).some(function (q) { return q.v[j] > 0; });
        var fill = rep ? (tip ? mute(s.c) : i ? "#7c7c86" : "#5b5b63") : s.c, hh = Math.max(0, h - (last ? 0 : 2));
        if (last) add("path", { d: topPath(x, y0, bw, hh, 5), fill: fill }, gq); else add("rect", { x: x, y: y0 + 2, width: bw, height: hh, fill: fill }, gq);
        acc += v;
      });
      var lb = add("text", { x: cx, y: T + ph - ph * tot[j] / mx - 6, class: "vl" + (j === ys.length - 1 ? " last" : ""), "text-anchor": "middle" }); lb.textContent = fmt(tot[j], kind);
      var yl = add("text", { x: cx, y: Hh - 6, class: "ax", "text-anchor": "middle" }); yl.textContent = "’" + String(y).slice(2);
      var hit = add("rect", { x: cx - band / 2, y: T, width: band, height: ph, fill: "transparent" });
      hit.addEventListener("mousemove", function (ev) {
        tipShow(ev, '<div class="th">' + y + " · " + (rep ? "reported" : y === Y[0] + 1 ? "reported to 3Q26, outlook for 4Q" : "outlook") + "</div>" +
          series.filter(function (s) { return s.v[j]; }).map(function (s) { return '<div class="tr"><i style="background:' + s.c + '"></i><span>' + esc(s.name) + "</span><b>" + fmt(s.v[j], kind) + "</b></div>"; }).join("") +
          (series.length > 1 ? '<div class="tr tt"><span>Total</span><b>' + fmt(tot[j], kind) + " " + (tip || "units") + "</b></div>" : ""));
        svg.classList.add("hov"); gq.classList.add("on");
      });
      hit.addEventListener("mouseleave", function () { tipHide(); svg.classList.remove("hov"); gq.classList.remove("on"); });
    });
    card.appendChild(svg);
    return card;
  }

  function updatesView() {
    var C = D.changes || { log: [], stats: {} }, S = C.stats, f = document.createDocumentFragment();
    var h = el("div", "hero");
    h.innerHTML = '<div class="hl">What Changed<span>Every number on this site traces to a dated change record with its source and confidence.</span></div>' +
      '<div class="tiles" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
      [["Change records", fmt(S.changes, "cap"), "dated edits to the fab registry"], ["Fab phases", fmt(S.phases, "cap"), "touched by at least one change"], ["Linked sources", fmt(S.with_url, "cap"), "from " + S.domains + " publications and company sites"]]
        .map(function (t) { return '<div class="tile"><div class="k">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="s">' + t[2] + "</div></div>"; }).join("") + "</div>";
    f.appendChild(h);
    var g = el("div", "upd");
    var lc = el("div", "card log"); lc.appendChild(el("div", "ct2", '<span class="cn">Change Log</span><span class="cs">Recent changes, newest first</span>'));
    var ul = el("ol", "tlog");
    C.log.slice(0, 8).forEach(function (e) {
      var d = new Date(e.date + "T00:00:00Z");
      ul.appendChild(el("li", "", '<time>' + d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) + "</time><b>" + esc(e.title) + "</b><p>" + esc(e.detail) + "</p>"));
    });
    lc.appendChild(ul); g.appendChild(lc);
    f.appendChild(g);
    return f;
  }

  var DLNS = null;
  try { if (window.claude && window.claude.use) window.claude.use("downloads").then(function (d) { DLNS = d; }, function () {}); } catch (e) {}
  function saveFile(name, text) {
    if (DLNS) { DLNS.save({ filename: name, data: text }).catch(function () {}); return; }
    var a = el("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  function csvOf(tb) {
    var rows = [];
    tb.querySelectorAll("tr").forEach(function (tr) {
      if (tr.classList.contains("band")) return;
      var cells = []; tr.querySelectorAll("th,td").forEach(function (c) {
        var t = (c.querySelector(".ph") ? c.firstChild.textContent : c.textContent).replace(/^[+−=]\s*/, "").replace(/\s+/g, " ").trim();
        if (t === "–") t = ""; cells.push(/[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t);
      });
      rows.push(cells.join(","));
    });
    return rows.join("\n");
  }
  function addDownloads(root) {
    root.querySelectorAll("details.card").forEach(function (d) {
      var tb = d.querySelector(":scope > .scroll > table"), s = d.querySelector(":scope > summary"); if (!tb || !s || s.querySelector(".dl")) return;
      var b = el("button", "dl", "CSV"); b.title = "Download this table as CSV";
      b.onclick = function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var name = (s.textContent.replace("›", "").replace("CSV", "").trim() || "table").replace(/[^\w]+/g, "-").toLowerCase();
        var head = "# " + document.title + " · " + (st.tab) + " · " + mets().map(function (m) { return m.band; }).join(" / ") + " · built " + D.built + "\n";
        saveFile(name + ".csv", head + csvOf(tb));
      };
      s.appendChild(b);
    });
  }

  // ---------- iPhone layout: bottom dock, China switch, More sheet
  var DOCK = [["overview", "Overview", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"], ["logic", "Logic", "M7 7h10v10H7zM4 9h3M4 15h3M17 9h3M17 15h3M9 4v3M15 4v3M9 17v3M15 17v3"],
    ["dram", "DRAM", "M3 7h18v10H3zM7 17v3M11 17v3M15 17v3M7 10h3v4H7zM14 10h3v4h-3z"], ["cn", "China", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"], ["more", "More", "M5 12h.01M12 12h.01M19 12h.01"]];
  function dockTab(t) { return t.indexOf("cn-") === 0 ? "cn" : (t === "asml" || t === "match" || t === "updates" || t === "method" || t === "disclaimer") ? "more" : t; }
  function go(t) { st.tab = t; history.replaceState(null, "", "#" + t); seg("tabs", TABS, "tab", "tab"); buildDock(); render(); window.scrollTo(0, 0); }
  function buildDock() {
    if (!narrow) return;
    var d = document.getElementById("dock"); if (!d) { d = el("nav", "dock"); d.id = "dock"; document.body.appendChild(d); document.body.classList.add("phone"); }
    d.innerHTML = ""; var cur = dockTab(st.tab);
    DOCK.forEach(function (x) {
      var b = el("button", x[0] === cur ? "on" : "", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + x[2] + '"/></svg><span>' + x[1] + "</span>");
      b.onclick = function () { if (x[0] === "more") return sheet(); go(x[0] === "cn" ? (st.tab === "cn-dram" ? "cn-dram" : "cn-logic") : x[0]); };
      d.appendChild(b);
    });
  }
  function sheet() {
    var bg = el("div", "sheetbg"), sh = el("div", "sheet");
    sh.appendChild(el("div", "grab"));
    [["asml", "ASML", "Revenue, and tools by company and model"], ["match", "MATCH Act", "What a China tool ban would cost ASML"], ["updates", "Updates", "Recent changes to the fab record"], ["method", "Method", "How capacity becomes scanners"], ["disclaimer", "Disclaimer", "About these figures"]].forEach(function (x) {
      var b = el("button", st.tab === x[0] ? "on" : "", "<b>" + x[1] + "</b><span>" + x[2] + "</span>");
      b.onclick = function () { bg.remove(); go(x[0]); }; sh.appendChild(b);
    });
    bg.onclick = function (e) { if (e.target === bg) bg.remove(); };
    bg.appendChild(sh); document.body.appendChild(bg);
  }
  function chinaSwitch() {
    var vt = el("div", "vt cnsw");
    [["Logic", "cn-logic"], ["DRAM", "cn-dram"]].forEach(function (o) { var b = el("button", "", o[0]); b.setAttribute("aria-pressed", String(st.tab === o[1])); b.onclick = function () { go(o[1]); }; vt.appendChild(b); });
    return vt;
  }
  function render(keep) {
    var y = window.scrollY, m = document.getElementById("main"), openCards = {};
    m.querySelectorAll("details.card").forEach(function (d, i) { openCards[i] = d.open; });
    m.innerHTML = "";
    var v = st.tab === "overview" ? overview() : st.tab === "asml" ? asmlView() : st.tab === "match" ? matchView() : st.tab === "method" ? methodView() : st.tab === "disclaimer" ? disclaimerView() : st.tab === "updates" ? updatesView() : section(st.tab);
    if (narrow && st.tab.indexOf("cn-") === 0) m.appendChild(chinaSwitch());
    m.appendChild(v);
    titleCase(m);
    addDownloads(m);
    if (keep) { m.querySelectorAll("details.card").forEach(function (d, i) { if (openCards[i] != null) d.open = openCards[i]; }); window.scrollTo(0, y); }
    document.getElementById("metrics").style.visibility = (st.tab === "asml" || st.tab === "match" || st.tab === "method" || st.tab === "disclaimer" || st.tab === "updates") ? "hidden" : "visible";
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
  document.getElementById("built").textContent = "Updated " + new Date(D.built.replace(" UTC", "Z").replace(" ", "T")).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) + " · Outlook " + Y[0] + "–" + Y[Y.length - 1];
  seg("tabs", TABS, "tab", "tab");
  buildDock();
  // the metric bar sticks right under the header, whatever height the header has
  (function () {
    var hd = document.querySelector(".top"), set = function () { document.documentElement.style.setProperty("--hdr", Math.ceil(hd.getBoundingClientRect().height) + "px"); };
    set(); if (window.ResizeObserver) new ResizeObserver(set).observe(hd); window.addEventListener("resize", set);
  })();
  function chips() {
    var n = document.getElementById("metrics"); n.innerHTML = "";
    var all = MET.every(function (m) { return st.sel[m.k]; });
    var a = el("button", "", "All"); a.setAttribute("aria-checked", String(all)); if (narrow) a.style.display = "none";
    a.onclick = function () { st.sel = {}; if (!all) MET.forEach(function (m) { st.sel[m.k] = 1; }); else st.sel = { cap: 1 }; chips(); render(true); };
    n.appendChild(a);
    MET.forEach(function (m) {
      var b = el("button", "", esc(m.n)); b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", String(!!st.sel[m.k]));
      b.onclick = function () { if (narrow) { st.sel = {}; st.sel[m.k] = 1; } else { if (st.sel[m.k]) delete st.sel[m.k]; else st.sel[m.k] = 1; if (!Object.keys(st.sel).length) st.sel.cap = 1; } chips(); render(true); };
      n.appendChild(b);
    });
  }
  chips();
  var rb = document.getElementById("rows"); rb.onchange = function () { st.rows = rb.checked; st.open = {}; render(true); };
  var q = document.getElementById("q"), tmr;
  q.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { st.q = q.value.trim().toLowerCase(); render(); }, 120); };
  window.addEventListener("hashchange", function () {
    var t = (location.hash || "#overview").slice(1);
    if (t !== st.tab && TABS.some(function (x) { return x.id === t; })) { st.tab = t; seg("tabs", TABS, "tab", "tab"); buildDock(); render(); }
  });
  render();
})();
