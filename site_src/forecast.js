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
  function companyCard(t, open) {
    var d = el("details", "card"); if (open) d.open = true;
    var k = t.total;
    var s = el("summary", "",
      '<span class="chev">›</span><span class="dot" style="background:' + (CO[t.company] || CO.Other) + '"></span>' + esc(t.company));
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
      var tr = labelRow("sub grp", '<span class="tg">' + (open ? "−" : "+") + '</span><span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:' + t.colour + '"></span>' + esc(t.company), LEFT_ONE, t.total);
      tr.onclick = function () { st.open[key] = !open; render(true); };
      body.appendChild(tr);
      if (open) parts.forEach(function (p) { body.appendChild(labelRow("kid", esc(p.name), LEFT_ONE, p.v)); });
    });
    body.appendChild(labelRow("tot grand", "= Total", LEFT_ONE, s.total));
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

  // ---------- charts (inline SVG, dark palette in fixed slot order) ----------
  var PAL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
  // two families, validated on the dark panel: cool for companies outside China, warm for China, grey for the rest
  var CO = {"TSMC": "#2a71e5", "Samsung": "#2dadc3", "SK Hynix": "#6d52bc", "Micron": "#24b6a1", "Intel": "#228f61", "Samsung Foundry": "#b57dd6", "CXMT": "#d64a33", "YMTC": "#be9a11", "China DRAM": "#bd3748", "China Logic": "#dd8123", "China Misc": "#ab4261", "Other": "#4a4a50"};
  // China entities share one red tonal family so they read as a block
  var CN = ["CXMT", "YMTC", "China DRAM", "China Logic", "China Misc"];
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
  function stackChart(title, sub, series, unit, kind, fixMax, bottomFirst) {
    var col = function (i) { return series[i].c || PAL[i]; };
    var card = el("div", "chart");
    card.appendChild(el("div", "ct", esc(title) + (sub ? '<span class="cs">' + esc(sub) + "</span>" : "")));
    var lg = el("div", "lg");
    series.forEach(function (s, i) { lg.appendChild(el("span", "", '<i style="background:' + col(i) + '"></i>' + esc(s.name))); });
    if (series.length > 1) card.appendChild(lg);
    var W = 360, H = 200, L = 38, R = 6, T = 18, B = 22, pw = W - L - R, ph = H - T - B;
    var tot = Y.map(function (y, j) { return series.reduce(function (a, s) { return a + (s.v[j] || 0); }, 0); });
    var top0 = fixMax || Math.max.apply(null, tot) * 1.08, step = Math.max(1, niceStep(top0 / 4)), nt = Math.ceil(top0 / step) || 1, mx = step * nt;
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("class", "cv"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", title);
    function add(tag, at) { var e = document.createElementNS(ns, tag); for (var k in at) e.setAttribute(k, at[k]); svg.appendChild(e); return e; }
    for (var t = 0; t <= nt; t++) {
      var gv = step * t, gy = T + ph - ph * t / nt;
      add("line", { x1: L, x2: W - R, y1: gy, y2: gy, class: t ? "gl" : "bl" });
      var tx = add("text", { x: L - 6, y: gy + 3.5, class: "ax", "text-anchor": "end" }); tx.textContent = tickFmt(gv);
    }
    var band = pw / Y.length, bw = Math.min(24, band * 0.55);
    Y.forEach(function (y, j) {
      var cx = L + band * j + band / 2, x = cx - bw / 2, base = T + ph, segs = [];
      for (var ii = 0; ii < series.length; ii++) { var i = bottomFirst ? ii : series.length - 1 - ii, v = series[i].v[j] || 0; if (v > 0) segs.push([i, v]); }
      var acc = 0;
      segs.forEach(function (sg, k) {
        var h = ph * sg[1] / mx, y0 = base - ph * (acc + sg[1]) / mx, top = k === segs.length - 1;
        var hh = Math.max(0, h - (top ? 0 : 2));
        var p = top ? add("path", { d: topPath(x, y0, bw, hh, 4), fill: col(sg[0]) }) : add("rect", { x: x, y: y0 + 2, width: bw, height: hh, fill: col(sg[0]) });
        if (!top) p.setAttribute("y", y0 + 2);
        if (top && hh > 0) p.setAttribute("d", topPath(x, y0, bw, hh, 4));
        acc += sg[1];
      });
      var hit = add("rect", { x: cx - band / 2, y: T, width: band, height: ph, fill: "transparent", class: "hit" });
      hit.addEventListener("mousemove", function (ev) {
        var rows = series.map(function (s, i) { return [i, s]; }).filter(function (r) { return r[1].v[j]; })
          .map(function (r) { return '<div class="tr"><i style="background:' + col(r[0]) + '"></i><span>' + esc(r[1].name) + "</span><b>" + fmt(r[1].v[j], kind) + "</b></div>"; }).join("");
        tipShow(ev, '<div class="th">' + y + " · " + esc(title) + "</div>" + rows + (series.length > 1 ? '<div class="tr tt"><span>Total</span><b>' + fmt(tot[j], kind) + " " + unit + "</b></div>" : ""));
      });
      hit.addEventListener("mouseleave", tipHide);
      if (tot[j] > 0) { var lb = add("text", { x: cx, y: base - ph * tot[j] / mx - 5, class: "vl", "text-anchor": "middle" }); lb.textContent = fmt(tot[j], kind); }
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
    f.appendChild(el("h2", "", "Tool installs"));
    f.appendChild(el("div", "note", "Units a year, on an ASML revenue-recognition basis."));
    var g1 = el("div", "charts");
    g1.appendChild(stackChart("EUV installs", "units", [{ name: "High-NA", v: S.grand.hna, c: "#90d2ff" }, { name: "Low-NA", v: S.grand.lna, c: "#3987e6" }], "units", "euv"));
    var EORD = ["TSMC", "Samsung", "Intel", "SK Hynix", "Samsung Foundry", "Micron"], eacc = {};
    U.euv.groups.forEach(function (g) { var k = EORD.indexOf(g.name) >= 0 ? g.name : "Other"; eacc[k] = eacc[k] || Y.map(function () { return 0; }); g.sub.forEach(function (v, j) { eacc[k][j] += v || 0; }); });
    var byCo = EORD.concat(["Other"]).filter(function (k) { return eacc[k]; }).map(function (k) { return { name: k, v: eacc[k] }; });
    g1.appendChild(stackChart("EUV installs by company", "units", coCol(byCo), "units", "euv", 0, true));
    var AGRP = { "Samsung Foundry": "Samsung", "China other DRAM": "China DRAM", "JHICC": "China DRAM", "SwaySure": "China DRAM",
      "SMIC": "China Logic", "Huawei": "China Logic", "PXW": "China Logic", "Hua Hong (HLMC)": "China Logic" };
    var AORD = ["TSMC", "Samsung", "SK Hynix", "Micron"].concat(CN), acc = {};
    U.arfi.groups.forEach(function (g) {
      var k = AGRP[g.name] || g.name; if (AORD.indexOf(k) < 0) k = "Other";
      acc[k] = acc[k] || Y.map(function () { return 0; }); g.sub.forEach(function (v, j) { acc[k][j] += v || 0; });
    });
    var ar = AORD.concat(["Other"]).filter(function (k) { return acc[k]; }).map(function (k) { return { name: k, v: acc[k] }; });
    g1.appendChild(stackChart("ArFi installs by company", "units", coCol(ar), "units", "arfi", 0, true));
    f.appendChild(g1);
    // TSMC on its own scale; Intel and Samsung Foundry share one; the DRAM makers share one
    var SKIP = { "Rapidus": 1, "TeraFab": 1, "Nanya": 1, "Winbond": 1 }, secs = D.sections.filter(function (s) { return s.id === "logic" || s.id === "dram"; });
    function grp(s, c) { return s.id === "dram" ? "dram" : c === "TSMC" ? "tsmc" : "logic"; }
    var gmax = {};
    secs.forEach(function (s) { s.tables.forEach(function (tb) { if (SKIP[tb.company]) return; var k = grp(s, tb.company); gmax[k] = Math.max(gmax[k] || 0, Math.max.apply(null, tb.total.cap)); }); });
    secs.forEach(function (s) {
      f.appendChild(el("h2", "", (s.id === "logic" ? "Logic" : "DRAM") + " capacity by node, ex-China"));
      f.appendChild(el("div", "note", s.id === "logic" ? "Year-end kwspm, newest node on top. Intel and Samsung Foundry share a scale; TSMC has its own." : "Year-end kwspm, newest node on top and lightest. Each node keeps the same shade in every chart, and all three share one scale."));
      var g = el("div", "charts");
      s.tables.forEach(function (tb) { if (SKIP[tb.company]) return; var ser = tone(nodeSeries(tb), s.id === "dram" ? 290 : 255); if (ser.length) g.appendChild(stackChart(tb.company, "kwspm", ser, "kwspm", "cap", gmax[grp(s, tb.company)] * 1.08)); });
      f.appendChild(g);
    });
    return f;
  }

  function overview() {
    var f = document.createDocumentFragment(), S = D.summary, g = S.grand;
    var sec = {}; D.sections.forEach(function (x) { sec[x.id] = x.total; });
    var n0 = function (v) { return fmt(v, "cap"); }, u = function (v) { return fmt(v, "euv"); };
    var pk = 0; g.euv.forEach(function (v, j) { if (v > g.euv[pk]) pk = j; });
    var sm = el("div", "summary");
    var co = function (sid, name) { var x = D.sections.filter(function (q) { return q.id === sid; })[0]; var t = x && x.tables.filter(function (q) { return q.company === name; })[0]; return t ? t.total.cap : [0, 0, 0, 0, 0, 0]; };
    var cagr = function (a) { return a[0] > 0 ? Math.round((Math.pow(a[5] / a[0], 1 / 5) - 1) * 100) + "%" : "–"; };
    var ts = co("logic", "TSMC"), dl = sec.logic.cap, dd = sec.dram.cap;
    sm.innerHTML =
      '<p class="lead">Leading-edge logic capacity outside China more than doubles, from <b>' + n0(dl[0]) + '</b> to <b>' + n0(dl[5]) +
      '</b> kwspm between end-2025 and end-2030 (' + cagr(dl) + ' a year), with TSMC going from ' + n0(ts[0]) + ' to ' + n0(ts[5]) +
      '. Advanced DRAM capacity grows from <b>' + n0(dd[0]) + '</b> to <b>' + n0(dd[5]) + '</b> kwspm (' + cagr(dd) + ' a year).</p>' +
      '<p>EUV installs climb from <b>' + u(g.euv[0]) + '</b> in 2025 to <b>' + u(g.euv[3]) + '</b> in 2028 and peak at <b>' + u(g.euv[pk]) + '</b> in ' + Y[pk] +
      ', with High-NA reaching ' + u(g.hna[5]) + ' tools in 2030. Immersion is limited by ASML supply: ' + u(g.arfi[2]) + ' in 2027, ' + u(g.arfi[3]) +
      ' in 2028 and ' + u(g.arfi[5]) + ' by 2030, with China taking a large share.</p>' +
      '<p class="fine">Capacity is forecast phase by phase for every fab. Tool installs follow from capacity and are counted when ASML recognises them, so history matches ASML\'s reported units.</p>';
    f.appendChild(sm);
    f.appendChild(chartsBlock());
    f.appendChild(el("h2", "", "Totals"));
    f.appendChild(el("div", "note", "Segment totals, then the buckets for fabs not yet tracked. The grand total equals ASML's unit totals."));
    var card = el("div", "card");
    var extra = S.other.map(function (o) { return { name: "+ " + o.name, v: o.v, cls: "rc" }; });
    var wrap = namedTable(S.rows, { name: "= Total, all fabs", v: g }, extra);
    card.appendChild(wrap); f.appendChild(card);
    f.appendChild(el("h2", "", "By company"));
    D.sections.forEach(function (s) {
      var d = el("details", "card"); d.open = true;
      d.appendChild(el("summary", "", '<span class="chev">›</span>' + esc(s.title) + ' by company'));
      d.appendChild(namedTable(s.recap, { name: "= Total", v: s.total }));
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
        '<span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:' + (CO[g.name] || CO.Other) + '"></span>' + esc(g.name), g.sub);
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
    f.appendChild(el("div", "note", "Installs by company and exact tool model. ArFi history before the forecast has no model split."));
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
    var f = document.createDocumentFragment();
    f.appendChild(el("h2", "", "How the forecast is built"));
    var p = el("div", "card"); p.style.maxWidth = "880px";
    var b = function (t) { return "<b style='color:var(--tx)'>" + t + "</b> "; };
    p.innerHTML = '<div style="padding:18px 22px;line-height:1.65;color:var(--tx2);max-width:820px">' +
      "<p>" + b("Capacity first.") + "Each fab phase is tracked by quarter: when its first tools arrive, when it reaches volume production, and how its wafer capacity ramps. Node conversions are modelled explicitly, so capacity is never counted twice.</p>" +
      "<p>" + b("Tools follow capacity.") + "Lithography demand comes from each node's process flow and the throughput of the specific tool generation installed. Every tool is counted individually and assigned to a fab.</p>" +
      "<p>" + b("Anchored to ASML.") + "History matches ASML's reported shipments. The forecast respects ASML's production capacity, so where demand runs ahead of supply, installs queue.</p>" +
      "<p>" + b("Coverage.") + "Leading-edge logic and DRAM worldwide, with China shown separately. Installs are counted when ASML recognises revenue.</p></div>";
    f.appendChild(p);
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
