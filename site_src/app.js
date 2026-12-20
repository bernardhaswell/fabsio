/* Fab tracker review site: page logic. Data arrives as window.FT_DATA (inlined by tools/build_site.py). */
(function () {
  'use strict';
  var D = window.FT_DATA, FT = window.FT, esc = FT.esc, fmt = FT.fmt;
  var $ = function (id) { return document.getElementById(id); };

  var SLOT = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)'];
  var NEUTRAL = 'var(--neutral)';
  var INK = 'var(--ink)';
  var FAM = { euv_lna: 'EUV Low-NA', euv_hna: 'EUV High-NA', arfi: 'ArFi' };
  var FAM_COLOR = { euv_lna: SLOT[0], euv_hna: SLOT[1], arfi: SLOT[2] };

  // Colour follows the entity: fixed company order, untracked always neutral.
  var CO_ORDER = ['TSMC', 'Samsung Foundry', 'Intel', 'Rapidus', 'Samsung', 'SK Hynix', 'Micron'];
  function companyColor(c) {
    if (c === 'Untracked') return NEUTRAL;
    var i = CO_ORDER.indexOf(c);
    if (i < 0) { CO_ORDER.push(c); i = CO_ORDER.length - 1; }
    return i < SLOT.length ? SLOT[i] : NEUTRAL;
  }
  var GEN_ORDER = ['NXE pre-2019', 'NXE:3400/3600', 'NXE:3800E', 'NXE next (post-3800E)', 'EXE:5000/5200', 'EXE:5200', 'EXE next'];
  function genColor(g) {
    var i = GEN_ORDER.indexOf(g);
    if (i < 0) { GEN_ORDER.push(g); i = GEN_ORDER.length - 1; }
    return i < SLOT.length ? SLOT[i] : NEUTRAL;
  }

  function qk(q) { var m = /^([1-4])Q(\d\d)$/.exec(q || ''); return m ? (2000 + +m[2]) * 4 + (+m[1] - 1) : null; }
  var LAST = D.lastHist, LASTK = qk(LAST);
  var Q = D.quarters, Y = D.years;
  var qFcFrom = (function () { for (var i = 0; i < Q.length; i++) if (qk(Q[i]) > LASTK) return i; return null; })();
  var fcYear = LAST ? (qk(LAST) % 4 === 3 ? 2001 + +LAST.slice(-2) : 2000 + +LAST.slice(-2)) : null;
  var nextQ = qFcFrom !== null ? Q[qFcFrom] : '';
  function yFcFrom(years) { var i = years.indexOf(fcYear); return i < 0 ? null : i; }
  function sum(a) { return a.reduce(function (s, v) { return s + (v || 0); }, 0); }
  function addInto(acc, v) { for (var i = 0; i < v.length; i++) acc[i] = (acc[i] || 0) + (v[i] || 0); return acc; }
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function qTick(i) { return Q[i].charAt(0) === '1' ? '20' + Q[i].slice(-2) : null; }
  function qTitle(i) { return Q[i] + (qk(Q[i]) > LASTK ? ' · forecast' : ' · history'); }
  var lastYear = LAST ? 2000 + +LAST.slice(-2) : null;
  function yTitle(years) {
    return function (i) {
      var y = years[i];
      if (y < fcYear) return y + ' · history';
      if (y === lastYear) return y + ' · history to ' + LAST + ', then forecast';
      return y + ' · forecast';
    };
  }
  function annualRow(tool, basis) {
    for (var i = 0; i < D.annual.length; i++) if (D.annual[i].tool === tool && D.annual[i].basis === basis) return D.annual[i].v;
    return null;
  }
  function seg(node, options, value, onChange) {
    node.innerHTML = options.map(function (o) {
      return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (o[0] === value) + '">' + esc(o[1]) + '</button>';
    }).join('');
    node.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      [].forEach.call(node.children, function (c) { c.setAttribute('aria-pressed', c === b); });
      onChange(b.getAttribute('data-v'));
    });
  }

  /* ================= header ================= */
  $('build-meta').textContent = 'Review build ' + D.built + ' · history to ' + LAST + ' (fitted to ASML reported units), forecast from ' + nextQ + ' · global leading-edge logic and DRAM (China included; China gets no EUV)';

  /* ================= overview ================= */
  var G = D.guidance || {};
  var guideYears = Object.keys(G).map(Number);

  function euvTotal(y) {
    var a = annualRow('EUV Low-NA', 'total installs'), b = annualRow('EUV High-NA', 'total installs');
    var i = Y.indexOf(y); if (i < 0 || !a || !b) return null;
    return (a[i] || 0) + (b[i] || 0);
  }

  function renderKpis() {
    var y0 = 2025, ib = D.ib, iy = D.ibYears.indexOf(y0), base = 0, unt = 0;
    ib.forEach(function (r) {
      if (r.measure !== 'installed_base_year_end' || iy < 0) return;
      base += r.v[iy] || 0; if (r.company === 'Untracked') unt += r.v[iy] || 0;
    });
    var h = '';
    h += '<div class="kpi"><div class="lbl">EUV installed base, end ' + y0 + '</div><div class="val">' + fmt(base, 0) +
      '</div><div class="dl">' + fmt(unt, 0) + ' of these not yet tied to a fab phase</div></div>';
    guideYears.forEach(function (y) {
      var t = euvTotal(y), g = G[y], i = Y.indexOf(y);
      var lna = annualRow('EUV Low-NA', 'total installs'), hna = annualRow('EUV High-NA', 'total installs');
      var d = t - g, pct = g ? Math.round(d / g * 100) : 0;
      h += '<div class="kpi"><div class="lbl">EUV installs ' + y + ' (forecast)</div><div class="val">' + fmt(t, 0) +
        ' <small>vs ~' + g + '</small></div><div class="dl"><b>' + (d >= 0 ? '+' : '−') + fmt(Math.abs(d), 0) + ' (' + (pct >= 0 ? '+' : '−') + Math.abs(pct) + '%)</b> vs ASML guidance (approx.) · Low-NA ' +
        fmt(lna[i], 0) + ', High-NA ' + fmt(hna[i], 0) + '</div></div>';
    });
    var n = 0, ok = 0, worst = 0;
    Object.keys(D.recon).forEach(function (f) {
      D.recon[f].forEach(function (r) {
        if (r.asml === null) return;
        n++; var d = Math.abs((r.tracked || 0) + (r.untracked || 0) - r.asml); worst = Math.max(worst, d);
        if (d < 0.05) ok++;
      });
    });
    h += '<div class="kpi"><div class="lbl">History check vs ASML reported units</div><div class="val">' + ok + ' <small>of ' + n + ' quarters</small></div><div class="dl">match within 0.05 tools (largest gap ' + fmt(worst, 2) + ')</div></div>';
    $('kpis').innerHTML = h;
  }

  function renderEuv() {
    var S = D.annualSplit, L = S.euv_lna, H = S.euv_hna;
    var unt = L.untracked.map(function (v, i) { return (v || 0) + (H.untracked[i] || 0); });
    var series = [
      { name: 'Low-NA, history', color: FAM_COLOR.euv_lna, values: L.hist },
      { name: 'High-NA, history', color: FAM_COLOR.euv_hna, values: H.hist },
      { name: 'Not yet tied to a fab (EUV) / other fabs (ArFi)', color: NEUTRAL, values: unt },
      { name: 'Low-NA, forecast', color: FAM_COLOR.euv_lna, light: true, values: L.fc },
      { name: 'High-NA, forecast', color: FAM_COLOR.euv_hna, light: true, values: H.fc }
    ];
    FT.legend($('lg-euv'), [
      { name: 'Low-NA history', color: FAM_COLOR.euv_lna }, { name: 'Low-NA forecast', color: FAM_COLOR.euv_lna, light: true },
      { name: 'High-NA history', color: FAM_COLOR.euv_hna }, { name: 'High-NA forecast', color: FAM_COLOR.euv_hna, light: true },
      { name: 'Not yet placed / other fabs', color: NEUTRAL }, { type: 'ref', name: 'ASML guidance (approx.), Low-NA + High-NA, with upside' }
    ]);
    var refs = guideYears.map(function (y) { return { i: Y.indexOf(y), v: G[y], label: '~' + G[y] + '+' }; }).filter(function (r) { return r.i >= 0; });
    var labelIdx = [Y.indexOf(fcYear - 1), Y.indexOf(fcYear), Y.length - 1].concat(refs.map(function (r) { return r.i; }));
    FT.columns($('ch-euv'), {
      label: 'EUV installs per year', cats: Y.map(String), series: series, fcFrom: yFcFrom(Y), fcLabel: 'Forecast (from ' + nextQ + ')',
      refs: refs, labelIdx: labelIdx, tipTitle: yTitle(Y),
      tipExtra: function (i) {
        var y = Y[i], h = '';
        if (G[y]) {
          var t = euvTotal(y);
          h += '<div class="x">ASML guidance (approx.): ~' + G[y] + ', with upside. Model ' + (t >= G[y] ? '+' : '−') + fmt(Math.abs(t - G[y]), 0) + '.</div>';
        }
        return h;
      }
    });
    // table view from the annual export
    var head = ['Series'].concat(Y.map(String)), rows = [];
    [['EUV Low-NA', 'Low-NA'], ['EUV High-NA', 'High-NA']].forEach(function (p) {
      ['tracked phases', 'unplaced / other fabs', 'total installs'].forEach(function (b) {
        var v = annualRow(p[0], b); if (!v) return;
        rows.push({ cls: b === 'total installs' ? 'tot' : 'sub', cells: [p[1] + ': ' + b].concat(v.map(function (x) { return x === null ? '' : x; })) });
      });
    });
    rows.push({ cls: 'tot', cells: ['EUV total'].concat(Y.map(function (y) { return euvTotal(y); })) });
    rows.push({ cls: 'sub', cells: ['ASML guidance (approx.)'].concat(Y.map(function (y) { return G[y] ? '~' + G[y] + '+' : ''; })) });
    var fi = yFcFrom(Y);
    FT.table($('tb-euv'), head, rows, { fcCol: function (j) { return fi !== null && j - 1 >= fi; } });
  }

  function renderScenarios() {
    var S = D.scenarios; if (!S) { $('tb-scn').textContent = 'No scenario output.'; return; }
    var head = ['Scenario'].concat(S.years);
    var rows = S.rows.filter(function (r) { return r.tool === 'EUV total'; }).map(function (r) {
      return { cls: r.scenario === 'base' ? 'tot' : 'sub', cells: [r.scenario].concat(r.v.map(function (x) { return x === null ? '' : Math.round(x); })) };
    });
    rows.push({ cls: 'sub', cells: ['ASML guidance (approx.)'].concat(S.years.map(function (y) { return G[y] ? '~' + G[y] + '+' : ''; })) });
    var fi = S.years.indexOf(String(fcYear)); if (fi < 0) fi = S.years.indexOf(fcYear);
    FT.table($('tb-scn'), head, rows, { fcCol: function (j) { return fi >= 0 && j - 1 >= fi; } });
  }
  function renderArfi() {
    var A = D.annualSplit.arfi;
    FT.legend($('lg-arfi'), [
      { name: 'ArFi history', color: FAM_COLOR.arfi }, { name: 'ArFi forecast', color: FAM_COLOR.arfi, light: true },
      { name: 'Not yet placed / other fabs', color: NEUTRAL }
    ]);
    FT.columns($('ch-arfi'), {
      label: 'ArFi installs per year', cats: Y.map(String), fcFrom: yFcFrom(Y), fcLabel: 'Forecast (from ' + nextQ + ')',
      series: [
        { name: 'ArFi, history', color: FAM_COLOR.arfi, values: A.hist },
        { name: 'Not yet placed / other fabs', color: NEUTRAL, values: A.untracked },
        { name: 'ArFi, forecast', color: FAM_COLOR.arfi, light: true, values: A.fc }
      ],
      labelIdx: [Y.indexOf(fcYear - 1), Y.indexOf(fcYear + 1), Y.length - 1], tipTitle: yTitle(Y)
    });
    var rows = [];
    ['tracked phases', 'unplaced / other fabs', 'total installs'].forEach(function (b) {
      var v = annualRow('ArFi', b); if (v) rows.push({ cls: b === 'total installs' ? 'tot' : 'sub', cells: ['ArFi: ' + b].concat(v) });
    });
    var fi = yFcFrom(Y);
    FT.table($('tb-arfi'), ['Series'].concat(Y.map(String)), rows, { fcCol: function (j) { return fi !== null && j - 1 >= fi; } });
  }

  function renderOther() {
    var bases = [];
    D.annualOther.forEach(function (r) { if (bases.indexOf(r.basis) < 0) bases.push(r.basis); });
    if (!bases.length) { $('tb-other').innerHTML = '<p class="empty">No other tool types in the export.</p>'; return; }
    var fi = yFcFrom(Y);
    function draw(b) {
      var rows = D.annualOther.filter(function (r) { return r.basis === b && sum(r.v) > 0; })
        .sort(function (a, c) { return sum(c.v) - sum(a.v); })
        .map(function (r) { return { cells: [r.tool].concat(r.v) }; });
      FT.table($('tb-other'), ['Tool type'].concat(Y.map(String)), rows, { fcCol: function (j) { return fi !== null && j - 1 >= fi; } });
    }
    seg($('other-seg'), bases.map(function (b) { return [b, b.replace(/ \(not anchored\)/, '').replace(/^./, function (c) { return c.toUpperCase(); })]; }), bases[0], draw);
    draw(bases[0]);
  }

  /* ================= installed base ================= */
  var ibMeasure = 'installed_base_year_end';
  function ibAgg(measure, keyFn) {
    var out = {}, n = D.ibYears.length;
    D.ib.forEach(function (r) {
      if (r.measure !== measure) return;
      var k = keyFn(r); out[k] = addInto(out[k] || zeros(n), r.v);
    });
    return out;
  }
  function round1(a) { return a.map(function (v) { return Math.round(v * 10) / 10; }); }
  function renderGen() {
    var IY = D.ibYears, agg = ibAgg(ibMeasure, function (r) { return r.gen; });
    var gens = Object.keys(agg).sort(function (a, b) { genColor(a); genColor(b); return GEN_ORDER.indexOf(a) - GEN_ORDER.indexOf(b); });
    var series = gens.map(function (g) { return { name: g, color: genColor(g), values: round1(agg[g]) }; });
    FT.legend($('lg-gen'), series.map(function (s) { return { name: s.name, color: s.color }; }));
    FT.columns($('ch-gen'), {
      label: 'EUV installed base by generation', cats: IY.map(String), series: series, fcFrom: yFcFrom(IY),
      labelIdx: [IY.indexOf(fcYear - 1), IY.length - 1], tipTitle: yTitle(IY)
    });
    var fi = yFcFrom(IY);
    var rows = series.map(function (s) { return { cells: [s.name].concat(s.values) }; });
    var tot = zeros(IY.length); series.forEach(function (s) { addInto(tot, s.values); });
    rows.push({ cls: 'tot', cells: ['Total'].concat(round1(tot)) });
    FT.table($('tb-gen'), [ibMeasure === 'installs' ? 'Installs' : 'Year-end base'].concat(IY.map(String)), rows, { fcCol: function (j) { return fi !== null && j - 1 >= fi; } });
  }
  function renderCo() {
    var IY = D.ibYears, agg = ibAgg(ibMeasure, function (r) { return r.company; });
    var cos = Object.keys(agg).sort(function (a, b) {
      if (a === 'Untracked') return 1; if (b === 'Untracked') return -1;
      companyColor(a); companyColor(b); return CO_ORDER.indexOf(a) - CO_ORDER.indexOf(b);
    });
    var series = cos.map(function (c) { return { name: c, color: companyColor(c), values: round1(agg[c]) }; });
    var reg = ibAgg(ibMeasure, function (r) { return r.region || ''; });
    FT.legend($('lg-co'), series.map(function (s) { return { name: s.name, color: s.color }; }));
    FT.columns($('ch-co'), {
      label: 'EUV installed base by company', cats: IY.map(String), series: series, fcFrom: yFcFrom(IY),
      labelIdx: [IY.indexOf(fcYear - 1), IY.length - 1], tipTitle: yTitle(IY),
      tipExtra: function (i) {
        var parts = Object.keys(reg).filter(function (k) { return k && reg[k][i] > 0.05; });
        if (!parts.length) return '';
        return '<div class="x">Untracked by region: ' + parts.map(function (k) { return esc(k) + ' ' + fmt(reg[k][i], 1); }).join('; ') + '</div>';
      }
    });
    var fi = yFcFrom(IY);
    var rows = series.map(function (s) { return { cells: [s.name].concat(s.values) }; });
    Object.keys(reg).filter(function (k) { return k; }).forEach(function (k) { rows.push({ cls: 'sub', cells: ['  untracked: ' + k].concat(round1(reg[k])) }); });
    FT.table($('tb-co'), ['Company'].concat(IY.map(String)), rows, { fcCol: function (j) { return fi !== null && j - 1 >= fi; } });
  }
  function renderUpg() {
    var IY = D.ibYears, agg = ibAgg('upgrade_eligible_base', function (r) { return r.gen; });
    var gens = Object.keys(agg).sort(function (a, b) { return GEN_ORDER.indexOf(a) - GEN_ORDER.indexOf(b); });
    var series = gens.map(function (g) { return { name: g, color: genColor(g), values: round1(agg[g]) }; });
    FT.legend($('lg-upg'), series.map(function (s) { return { name: s.name, color: s.color }; }));
    FT.columns($('ch-upg'), {
      label: 'Upgrade-eligible EUV base', cats: IY.map(String), series: series, fcFrom: yFcFrom(IY),
      labelIdx: [IY.indexOf(fcYear - 1), IY.length - 1], tipTitle: yTitle(IY), height: 240
    });
    var byCo = ibAgg('upgrade_eligible_base', function (r) { return r.company; });
    var cos = Object.keys(byCo).sort(function (a, b) { return byCo[b][byCo[b].length - 1] - byCo[a][byCo[a].length - 1]; });
    var fi = yFcFrom(IY);
    FT.table($('tb-upg'), ['Company'].concat(IY.map(String)), cos.map(function (c) { return { cells: [c].concat(round1(byCo[c])) }; }), { fcCol: function (j) { return fi !== null && j - 1 >= fi; } });
  }
  function renderByFab() {
    var B = D.byFab; if (!B) { $('tb-byfab').textContent = 'No data.'; return; }
    var ys = ['2025', '2026', '2028', '2030'];
    var idx = ys.map(function (y) { return B.years.indexOf(y); });
    var head = ['Company', 'Fab', 'Phase', 'Node'].concat(ys.map(function (y) { return 'EUV end ' + y; })).concat(['High-NA end 2030', 'Placed by estimate, end 2025']);
    var rows = B.rows.slice().sort(function (a, b) { return (b.lna[idx[0]] + b.hna[idx[0]]) - (a.lna[idx[0]] + a.hna[idx[0]]); }).map(function (r) {
      return { cells: [r.company, r.fab, r.phase, r.node].concat(idx.map(function (i) { return Math.round(r.lna[i] + r.hna[i]); }))
        .concat([Math.round(r.hna[idx[3]]), Math.round(r.placed[idx[0]])]) };
    });
    var tot = { cls: 'tot', cells: ['All fabs', '', '', ''].concat(idx.map(function (i) { return Math.round(B.rows.reduce(function (s, r) { return s + r.lna[i] + r.hna[i]; }, 0)); }))
      .concat([Math.round(B.rows.reduce(function (s, r) { return s + r.hna[idx[3]]; }, 0)), Math.round(B.rows.reduce(function (s, r) { return s + r.placed[idx[0]]; }, 0))]) };
    FT.table($('tb-byfab'), head, [tot].concat(rows), {});
  }
  function renderBase() { renderByFab(); renderGen(); renderCo(); renderUpg(); }

  /* ================= capacity ================= */
  var capSeg = 'logic';
  var phaseById = {};
  D.phases.forEach(function (p) { phaseById[p.id] = p; });
  function renderCap() {
    var by = {};
    Object.keys(D.series).forEach(function (id) {
      var p = phaseById[id], s = D.series[id];
      if (!p || !s.cap) return;
      if (capSeg !== 'all' && p.segment !== capSeg) return;
      by[p.company] = addInto(by[p.company] || zeros(Q.length), s.cap);
    });
    var cos = Object.keys(by).sort(function (a, b) { companyColor(a); companyColor(b); return CO_ORDER.indexOf(a) - CO_ORDER.indexOf(b); });
    var series = cos.map(function (c) { return { name: c, color: companyColor(c), values: round1(by[c]) }; });
    FT.legend($('lg-cap'), series.map(function (s) { return { name: s.name, color: s.color, type: 'line' }; }));
    FT.lines($('ch-cap'), {
      label: 'Capacity by company', cats: Q, series: series, fcFrom: qFcFrom, fcLabel: 'Forecast (from ' + nextQ + ')',
      xTick: qTick, tipTitle: qTitle, fmt: function (v) { return fmt(v, 0) + ' k'; },
      tipExtra: function (i) {
        var t = 0; series.forEach(function (s) { t += s.values[i] || 0; });
        return '<div class="tot">' + FT.tipRow(null, 'Total', fmt(t, 0) + ' k') + '</div>';
      }
    });
    var q4 = []; Q.forEach(function (q, i) { if (q.charAt(0) === '4') q4.push(i); });
    var fy = q4.map(function (i) { return '20' + Q[i].slice(-2); });
    var rows = series.map(function (s) { return { cells: [s.name].concat(q4.map(function (i) { return s.values[i]; })) }; });
    var tot = q4.map(function (i) { var t = 0; series.forEach(function (s) { t += s.values[i] || 0; }); return t; });
    rows.push({ cls: 'tot', cells: ['Total'].concat(tot) });
    var fyi = fy.indexOf(String(fcYear));
    FT.table($('tb-cap'), ['kwspm, Q4'].concat(fy), rows, { dec: 0, fcCol: function (j) { return fyi >= 0 && j - 1 >= fyi; } });
  }

  /* ================= grouped forecast tables (capacity first) ================= */
  var GT_METRICS = [
    ['cap', 'Capacity'], ['capadd', 'Capacity added'],
    ['euv_lna', 'EUV Low-NA'], ['euv_hna', 'EUV High-NA'], ['arfi', 'ArFi']
  ];
  var gtSeg = 'logic', gtMetric = 'cap', gtCo = '';
  var GY = Y.filter(function (y) { return y >= 2024; });
  function gtUnit() {
    return { cap: 'kwspm, year end', capadd: 'kwspm added in year', euv_lna: 'tools installed in year', euv_hna: 'tools installed in year', arfi: 'tools installed in year' }[gtMetric];
  }
  function phaseYears(s, metric) {
    var out = GY.map(function () { return 0; });
    var key = metric === 'capadd' ? 'cap' : metric, v = s[key];
    if (!v) return out;
    GY.forEach(function (y, j) {
      var yy = String(y).slice(-2), last = null, tot = 0;
      for (var i = 0; i < Q.length; i++) if (Q[i].slice(-2) === yy) { tot += v[i] || 0; last = i; }
      if (metric === 'cap' || metric === 'capadd') {
        var end = last == null ? 0 : (v[last] || 0);
        if (metric === 'cap') out[j] = end;
        else {
          var pyy = String(y - 1).slice(-2), prev = 0;
          for (var k = 0; k < Q.length; k++) if (Q[k].slice(-2) === pyy) prev = v[k] || 0;
          out[j] = end - prev;
        }
      } else out[j] = tot;
    });
    return out;
  }
  // DRAM node labels differ by source (China rows use generation names); group them into standard node classes.
  // Sub-nodes roll into their parent node (A16 and N2P into N2, N3E/N3P into N3, N4 into N5, N6 into N7, SF2P into SF2, 18A-P into 18A).
  // Node families follow the WFE model's node lineage (Logic_Summary "previous node"): A16 is an N2 follow-on, A13/A12 are A14
  // follow-ons, A10 SPR / High-NA are A10 variants, 18A-P follows 18A, 14A2 follows 14A.
  var PARENT = { 'A16': 'N2', 'N2P': 'N2', 'N2X': 'N2', 'N3E': 'N3', 'N3P': 'N3', 'N3X': 'N3', 'N4': 'N5', 'N4P': 'N5', 'N6': 'N7',
                 'A14P': 'A14', 'A13': 'A14', 'A12': 'A14', 'A10 SPR': 'A10', 'A10 High-NA': 'A10', 'A10 SPR High-NA': 'A10',
                 'SF2P': 'SF2', 'SF2X': 'SF2', 'SF3P': 'SF3', 'Intel 18A-P': 'Intel 18A', 'Intel 14A2': 'Intel 14A', 'Intel 14A-E': 'Intel 14A' };
  function nodeGroup(p) {
    var n = (p.node || '').trim();
    if (p.segment !== 'dram') return PARENT[n] || n || 'Unspecified';
    var t = [[/0b/i, '0b'], [/0a/i, '0a'], [/1d/i, '1d'], [/1c/i, '1c'], [/1b|G6/i, '1b-class'], [/1a|G5/i, '1a-class'],
             [/1z|1y|1x|G[1-4]\b|G[1-4]\/|19nm|25nm/i, '1z and older']];
    for (var i = 0; i < t.length; i++) if (t[i][0].test(n)) return t[i][1];
    return 'Unspecified';
  }
  // Cross-company node classes for the aggregate table (logic names differ by company).
  var LOGIC_CLASSES = [
    [/^1[246]\s*\/?\s*1?\d*nm|^16\/12/i, '16-12nm-class'],
    [/A10|10A|SF1\.0/i, '1nm-class (A10, 10A, SF1.0)'], [/A7\b|7A\b/i, 'Sub-1nm-class (A7, Intel 7A)'], [/A14|A13|A12|14A|SF1\.4|1\.4HP/i, '1.4nm-class (A14, 14A, SF1.4, 1.4HP)'], [/A16/i, '2nm-class (N2, A16, 18A, SF2, 2HP)'],
    [/\bN2\b|SF2|18A|2HP/i, '2nm-class (N2, A16, 18A, SF2, 2HP)'], [/N\+3|5nm/i, '5nm-class (N5, SF4, SMIC N+3)'],
    [/\bN3\b|SF3|Intel 3/i, '3nm-class (N3, SF3, Intel 3)'], [/\bN5\b|SF4|Intel 4/i, '5nm-class (N5, SF4, SMIC N+3)'],
    [/N7|N6|Intel 7|7nm|N\+1|N\+2/i, '7nm-class (N7, Intel 7, SMIC N+1/N+2)'], [/16|14|12/i, '16-12nm-class']
  ];
  var CLASS_ORDER = ['16-12nm-class', '7nm-class (N7, Intel 7, SMIC N+1/N+2)', '5nm-class (N5, SF4, SMIC N+3)', '3nm-class (N3, SF3, Intel 3)',
    '2nm-class (N2, A16, 18A, SF2, 2HP)', '1.4nm-class (A14, 14A, SF1.4, 1.4HP)', '1nm-class (A10, 10A, SF1.0)', 'Sub-1nm-class (A7, Intel 7A)',
    '1z and older', '1a-class', '1b-class', '1c', '1d', '0a', '0b', 'Unspecified'];
  function nodeClass(p) {
    if (p.segment === 'dram') return nodeGroup(p);
    var n = p.node || '';
    for (var i = 0; i < LOGIC_CLASSES.length; i++) if (LOGIC_CLASSES[i][0].test(n)) return LOGIC_CLASSES[i][1];
    return 'Unspecified';
  }
  function nodeRank(rows) {
    var m = Infinity;
    rows.forEach(function (r) { var k = qk(r.p.first_tool) || qk(r.p.hvm); if (k != null && k < m) m = k; });
    return m;
  }
  function gtRows() {
    var rows = [];
    D.phases.forEach(function (p) {
      var s = D.series[p.id]; if (!s) return;
      if (gtSeg !== 'all' && p.segment !== gtSeg) return;
      if (gtCo && p.company !== gtCo) return;
      var v = phaseYears(s, gtMetric);
      if (!v.some(function (x) { return Math.abs(x) > 0.05; })) return;
      rows.push({ p: p, v: v });
    });
    return rows;
  }
  function coSort(a, b) {
    var ia = CO_ORDER.indexOf(a), ib = CO_ORDER.indexOf(b);
    if (ia < 0) ia = 99; if (ib < 0) ib = 99;
    return ia - ib || (a < b ? -1 : a > b ? 1 : 0);
  }
  // Flat spreadsheet-style table: group header, then each block's rows followed by its subtotal, then the group total.
  function gtTable(node, groups1, label1Fn, groups2Fn, label3Fn, prefix, grandLabel) {
    var fyi = GY.indexOf(fcYear), dec = 0;
    function cells(v) {
      return v.map(function (x, j) {
        var zero = Math.round(x) === 0;
        var c = (fyi >= 0 && j >= fyi ? 'fc' : '') + (zero ? ' z' : '');
        return '<td class="' + c + '">' + (zero ? '–' : fmt(x, dec)) + '</td>';
      }).join('');
    }
    var ncol = GY.length + 1;
    var h = '<table class="data gt"><thead><tr><th>' + esc(gtUnit()) + '</th><th class="l nd">Node</th><th class="l nd ft-h" data-ft="1" title="Click to show first Low-NA, High-NA and ArFi install and ramp length">First tool ' + (ftOpen ? '◂' : '▸') + '</th>' +
      (ftOpen ? '<th class="l nd">First Low-NA</th><th class="l nd">First High-NA</th><th class="l nd">First ArFi</th><th class="l nd">Ramp (qtrs)</th>' : '') +
      '<th class="l nd">HVM</th>' +
      GY.map(function (y, j) { return '<th' + (fyi >= 0 && j >= fyi ? ' class="fc"' : '') + '>' + y + '</th>'; }).join('') + '</tr></thead><tbody>';
    ncol += 3 + (ftOpen ? 4 : 0);
    var all = GY.map(function () { return 0; });
    groups1.forEach(function (g1) {
      addInto(all, g1.v);
      h += '<tr class="ghead"><td colspan="' + ncol + '">' + esc(label1Fn(g1)) + '</td></tr>';
      groups2Fn(g1).forEach(function (g2) {
        g2.rows.forEach(function (r) { h += '<tr class="g3"><td>' + esc(label3Fn(r)) + '</td><td class="l nd">' + esc(r.p.node || '') + '</td><td class="l nd">' + esc(firstTool(r.p)) + '</td>' + ftDetail(r.p) + '<td class="l nd">' + esc(r.p.hvm || '') + '</td>' + cells(r.v) + '</tr>'; });
        h += '<tr class="g2"><td>' + esc(g2.label) + ' subtotal</td>' + '<td class="nd"></td><td class="nd"></td>' + (ftOpen ? '<td class="nd"></td><td class="nd"></td><td class="nd"></td><td class="nd"></td>' : '') + '<td class="nd"></td>' + cells(g2.v) + '</tr>';
      });
      h += '<tr class="g1"><td>' + esc(g1.key) + ' total</td>' + '<td class="nd"></td><td class="nd"></td>' + (ftOpen ? '<td class="nd"></td><td class="nd"></td><td class="nd"></td><td class="nd"></td>' : '') + '<td class="nd"></td>' + cells(g1.v) + '</tr>';
    });
    if (groups1.length > 1) h += '<tr class="gall"><td>' + esc(grandLabel || 'All companies') + '</td>' + '<td class="nd"></td><td class="nd"></td>' + (ftOpen ? '<td class="nd"></td><td class="nd"></td><td class="nd"></td><td class="nd"></td>' : '') + '<td class="nd"></td>' + cells(all) + '</tr>';
    node.innerHTML = h + '</tbody></table>';
  }
  // Aggregate table: node rows across companies, with each company's share of the node beneath it.
  function gtAgg(node, groups) {
    var fyi = GY.indexOf(fcYear), dec = 0;
    function cells(v) {
      return v.map(function (x, j) {
        var zero = Math.round(x) === 0;
        var c = (fyi >= 0 && j >= fyi ? 'fc' : '') + (zero ? ' z' : '');
        return '<td class="' + c + '">' + (zero ? '–' : fmt(x, dec)) + '</td>';
      }).join('');
    }
    var h = '<table class="data gt"><thead><tr><th>' + esc(gtUnit()) + '</th>' +
      GY.map(function (y, j) { return '<th' + (fyi >= 0 && j >= fyi ? ' class="fc"' : '') + '>' + y + '</th>'; }).join('') + '</tr></thead><tbody>';
    var all = GY.map(function () { return 0; });
    groups.forEach(function (g) {
      addInto(all, g.v);
      if (g.parts.length === 1) { h += '<tr class="g2"><td>' + esc(g.key) + ' · ' + esc(g.parts[0].key) + ' only</td>' + cells(g.v) + '</tr>'; return; }
      g.parts.forEach(function (c) { h += '<tr class="g3"><td>' + esc(c.key) + '</td>' + cells(c.v) + '</tr>'; });
      h += '<tr class="g2"><td>' + esc(g.key) + ' total</td>' + cells(g.v) + '</tr>';
    });
    h += '<tr class="gall"><td>All nodes, all companies</td>' + cells(all) + '</tr>';
    node.innerHTML = h + '</tbody></table>';
  }
  var ftOpen = false;
  function firstInstall(p, key) {
    var v = (D.series[p.id] || {})[key];
    if (!v) return '';
    for (var i = 0; i < v.length; i++) if ((v[i] || 0) > 0.05) return Q[i];
    return '';
  }
  function ftDetail(p) {
    if (!ftOpen) return '';
    return '<td class="l nd">' + esc(firstInstall(p, 'euv_lna')) + '</td><td class="l nd">' + esc(firstInstall(p, 'euv_hna')) + '</td><td class="l nd">' +
      esc(firstInstall(p, 'arfi')) + '</td><td class="l nd" title="' + esc(p.ramp_src || '') + '">' + esc(p.ramp_q || '') + '</td>';
  }
  function firstTool(p) {
    var ft = p.euv_first_tool || p.first_tool;
    if (!ft) return '';
    var s = D.series[p.id] || {}, e = 0;
    ['euv_lna', 'euv_hna'].forEach(function (k) { (s[k] || []).forEach(function (v) { e += v || 0; }); });
    return (e > 0.05 ? 'EUV ' : 'ArFi ') + (e > 0.05 ? ft : p.first_tool);
  }
  function sumRows(rows) { var a = GY.map(function () { return 0; }); rows.forEach(function (r) { addInto(a, r.v); }); return a; }
  function renderGrouped() {
    var rows = gtRows();
    // by company -> node -> phase
    var byCo = {};
    rows.forEach(function (r) { (byCo[r.p.company] = byCo[r.p.company] || []).push(r); });
    var g1 = Object.keys(byCo).sort(coSort).map(function (c) { return { key: c, rows: byCo[c], v: sumRows(byCo[c]) }; });
    function nodesOf(rs) {
      var by = {};
      rs.forEach(function (r) { var n = nodeGroup(r.p); (by[n] = by[n] || []).push(r); });
      return Object.keys(by).map(function (n) {
        var mem = []; by[n].forEach(function (r) { var x = r.p.node || ''; if (x && mem.indexOf(x) < 0) mem.push(x); });
        var lab = (mem.length === 1 && mem[0] === n) ? n : n + ' family (' + mem.join(', ') + ')';
        return { key: n, label: lab, rows: by[n], v: sumRows(by[n]), rank: nodeRank(by[n]) };
      })
        .sort(function (a, b) { return a.rank - b.rank || (a.key < b.key ? -1 : 1); });
    }
    gtTable($('gt-company'), g1, function (g) { return g.key; }, function (g) { return nodesOf(g.rows); },
      function (r) { return r.p.fab + (r.p.phase ? ' · ' + r.p.phase : ''); }, 'co');
    // by node -> company -> phase
    var byNode = {};
    rows.forEach(function (r) { var n = nodeClass(r.p); (byNode[n] = byNode[n] || []).push(r); });
    var n1 = Object.keys(byNode).map(function (n) { return { key: n, rows: byNode[n], v: sumRows(byNode[n]) }; })
      .sort(function (a, b) { return CLASS_ORDER.indexOf(a.key) - CLASS_ORDER.indexOf(b.key); });
    gtAgg($('gt-node'), n1.map(function (g) {
      var by = {};
      g.rows.forEach(function (r) { var nd = r.p.segment === 'dram' ? '' : (r.p.node || ''); var k = nd.indexOf(r.p.company) === 0 ? nd : r.p.company + ' ' + nd; (by[k] = by[k] || { co: r.p.company, rows: [] }).rows.push(r); });
      return { key: g.key, v: g.v, parts: Object.keys(by).sort(function (a, b) { return coSort(by[a].co, by[b].co) || (a < b ? -1 : 1); })
        .map(function (k) { return { key: k.trim(), v: sumRows(by[k].rows) }; }) };
    }));
  }
  $('gt-company').addEventListener('click', function (e) {
    if (e.target.closest('th[data-ft]')) { ftOpen = !ftOpen; renderGrouped(); }
  });
  function fillCo() {
    var cos = {};
    D.phases.forEach(function (p) { if (gtSeg === 'all' || p.segment === gtSeg) cos[p.company] = 1; });
    var list = Object.keys(cos).sort(coSort);
    if (gtCo && !cos[gtCo]) gtCo = '';
    $('gt-co').innerHTML = '<option value="">All companies</option>' + list.map(function (c) {
      return '<option' + (c === gtCo ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }
  $('gt-co').addEventListener('change', function () { gtCo = this.value; renderGrouped(); });
  seg($('gt-seg'), [['logic', 'Logic'], ['dram', 'DRAM'], ['all', 'Logic + DRAM']], gtSeg, function (v) { gtSeg = v; fillCo(); renderGrouped(); });
  fillCo();
  seg($('gt-metric'), GT_METRICS, gtMetric, function (v) { gtMetric = v; renderGrouped(); });

  /* ================= fabs ================= */
  var COLS = [
    ['company', 'Company', 'l'], ['fab', 'Fab', 'l'], ['phase', 'Phase', 'l'], ['node', 'Node', 'l'], ['segment', 'Seg.', 'l'],
    ['status', 'Status', 'l'], ['first_tool', 'First tool', 'q'], ['hvm', 'HVM', 'q'], ['cap_peak', 'Peak kwspm', 'n'],
    ['euv', 'EUV installs', 'n'], ['hna', 'of which High-NA', 'n'], ['arfi', 'ArFi installs', 'n'], ['notes', 'Notes and conflicts', 'l']
  ];
  var sortKey = 'euv', sortDir = -1, selId = null;
  function cmp(a, b, k, type) {
    var x = a[k], y = b[k];
    if (type === 'q') { x = qk(x); y = qk(y); }
    var xn = x === null || x === undefined || x === '', yn = y === null || y === undefined || y === '';
    if (xn && yn) return 0; if (xn) return 1; if (yn) return -1;
    if (typeof x === 'number') return (x - y) * sortDir;
    return String(x).localeCompare(String(y), 'en', { numeric: true }) * sortDir;
  }
  function renderFabTable() {
    var q = ($('fab-q').value || '').toLowerCase().trim(), sg = $('fab-seg').value, md = $('fab-mod').value;
    var col = COLS.filter(function (c) { return c[0] === sortKey; })[0];
    var rows = D.phases.filter(function (p) {
      if (sg && p.segment !== sg) return false;
      if (md === 'm' && p.model.indexOf('modelled') !== 0) return false;
      if (md === 'c' && !/conflict/i.test(p.notes)) return false;
      if (!q) return true;
      return [p.company, p.fab, p.phase, p.node, p.status, p.city, p.country, p.notes, p.id].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      var c = cmp(a, b, sortKey, col[2]);
      return c || cmp(a, b, 'company', 'l') || cmp(a, b, 'fab', 'l') || cmp(a, b, 'phase', 'l');
    });
    var h = '<thead><tr>' + COLS.map(function (c) {
      var s = c[0] === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none';
      return '<th data-k="' + c[0] + '" class="' + (c[2] === 'n' ? '' : 'l') + '" aria-sort="' + s + '" tabindex="0">' + esc(c[1]) + '</th>';
    }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (p) {
      var modelled = p.model.indexOf('modelled') === 0;
      var conflict = /conflict/i.test(p.notes);
      h += '<tr data-id="' + esc(p.id) + '" tabindex="0" class="' + (modelled ? '' : 'nm') + (p.id === selId ? ' sel' : '') + '">' + COLS.map(function (c) {
        var v = p[c[0]];
        if (c[0] === 'notes') {
          var txt = modelled ? v : (p.model + (v ? '; ' + v : ''));
          return '<td class="notes" title="' + esc(txt) + '"><div class="clip">' + (conflict ? '<span class="pill warn">conflict</span> ' : '') + esc(txt) + '</div></td>';
        }
        if (c[0] === 'segment') v = v === 'dram' ? 'DRAM' : v === 'logic' ? 'Logic' : v;
        if (c[2] === 'n') return '<td>' + (v === null || v === undefined ? '' : fmt(v)) + '</td>';
        return '<td class="l">' + esc(v) + '</td>';
      }).join('') + '</tr>';
    });
    $('fab-table').innerHTML = h + '</tbody>';
    $('fab-count').textContent = rows.length + ' of ' + D.phases.length + ' phases';
  }
  function initFabs() {
    ['fab-q', 'fab-seg', 'fab-mod'].forEach(function (id) { $(id).addEventListener('input', renderFabTable); });
    var t = $('fab-table');
    function onSort(th) {
      var k = th.getAttribute('data-k');
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = ['n'].indexOf(COLS.filter(function (c) { return c[0] === k; })[0][2]) >= 0 ? -1 : 1; }
      renderFabTable();
    }
    t.addEventListener('click', function (e) {
      var th = e.target.closest('th'); if (th) { onSort(th); return; }
      var tr = e.target.closest('tbody tr'); if (tr) openPhase(tr.getAttribute('data-id'), true);
    });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var th = e.target.closest('th'); if (th) { e.preventDefault(); onSort(th); return; }
      var tr = e.target.closest('tbody tr'); if (tr) { e.preventDefault(); openPhase(tr.getAttribute('data-id'), true); }
    });
    renderFabTable();
  }
  function openPhase(id, scroll) {
    selId = id;
    var p = phaseById[id], s = D.series[id], box = $('phase-detail');
    if (!p) return;
    [].forEach.call(document.querySelectorAll('#fab-table tbody tr'), function (tr) { tr.classList.toggle('sel', tr.getAttribute('data-id') === id); });
    var fact = function (k, v) { return (v === null || v === undefined || v === '') ? '' : '<div><span>' + esc(k) + '</span>' + esc(v) + '</div>'; };
    var src = p.src || {};
    var h = '<div class="detail-head"><div><h2>' + esc(p.company + ' · ' + p.fab + ' · ' + p.phase) + '</h2><p class="note">' +
      esc([p.node, p.segment === 'dram' ? 'DRAM' : 'Logic', [p.city, p.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) +
      '</p></div><button type="button" class="x" id="pd-close">Close</button></div>';
    h += '<div class="facts">' + fact('Status', p.status) + fact('Conversion', p.conversion === 'Y' ? 'Yes, from ' + (p.prev_node || '?') : 'No') +
      fact('First EUV tool', p.first_tool) + fact('HVM', p.hvm) + fact('Peak capacity', p.cap_peak !== null ? fmt(p.cap_peak) + ' kwspm' : '') +
      fact('Seed EUV target', p.euv_seed !== null && p.euv_seed !== undefined ? fmt(p.euv_seed) : '') +
      fact('EUV installs 2019–32', p.euv !== null ? fmt(p.euv) : '') + fact('ArFi installs 2019–32', p.arfi !== null ? fmt(p.arfi) : '') +
      fact('Tool-intensity node', p.wfe_node) + fact('Capacity basis', p.basis) + fact('Model', p.model) +
      fact('Sources (timing / capacity / node)', [src.timing, src.capacity, src.node].map(function (x) { return x || '–'; }).join(' / ')) + '</div>';
    if (p.notes || p.map_note) h += '<p class="detail-notes">' + esc([p.notes, p.map_note].filter(Boolean).join(' · ')) + '</p>';
    if (s) {
      h += '<div class="grid2"><div><h3>Scanner installs per quarter</h3><div class="legend" id="pd-lg1"></div><div class="chart" id="pd-inst"></div></div>' +
        '<div><h3>Capacity, kwspm</h3><div class="chart" id="pd-cap"></div></div></div>';
    } else {
      h += '<p class="empty">This phase is not in the model run, so there are no quarterly series.</p>';
    }
    box.innerHTML = h; box.hidden = false;
    $('pd-close').addEventListener('click', function () { box.hidden = true; selId = null; renderFabTable(); });
    drawPhaseCharts();
    if (scroll) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function drawPhaseCharts() {
    if (!selId || !D.series[selId] || $('phase-detail').hidden) return;
    var s = D.series[selId];
    var series = [
      { name: 'EUV Low-NA', color: FAM_COLOR.euv_lna, values: s.euv_lna || zeros(Q.length) },
      { name: 'EUV High-NA', color: FAM_COLOR.euv_hna, values: s.euv_hna || zeros(Q.length) },
      { name: 'ArFi', color: FAM_COLOR.arfi, values: s.arfi || zeros(Q.length) }
    ];
    FT.legend($('pd-lg1'), series.map(function (x) { return { name: x.name, color: x.color }; }));
    FT.columns($('pd-inst'), { label: 'Installs per quarter', cats: Q, series: series, fcFrom: qFcFrom, xTick: qTick, tipTitle: qTitle, height: 220 });
    FT.lines($('pd-cap'), { label: 'Capacity', cats: Q, series: [{ name: 'Capacity', color: SLOT[0], values: s.cap || zeros(Q.length) }],
      fcFrom: qFcFrom, xTick: qTick, tipTitle: qTitle, height: 220, fmt: function (v) { return fmt(v, 1) + ' kwspm'; } });
  }
  function renderFabs() { drawPhaseCharts(); }

  /* ================= history check ================= */
  var histFam = 'euv_lna';
  function renderHist() {
    var R = D.recon[histFam] || [];
    var H = R.filter(function (r) { return r.asml !== null && qk(r.q) <= LASTK; });
    FT.legend($('lg-hist'), [
      { name: 'Installed in tracked phases', color: FAM_COLOR[histFam] },
      { name: 'Untracked (ASML units not yet tied to a fab)', color: NEUTRAL },
      { name: 'ASML reported units (lagged one quarter)', type: 'dot', color: INK }
    ]);
    if (!H.length) { $('ch-hist').innerHTML = '<p class="empty">No reported quarters for this family.</p>'; }
    else FT.columns($('ch-hist'), {
      label: 'History check', cats: H.map(function (r) { return r.q; }),
      series: [
        { name: 'Installed in tracked phases', color: FAM_COLOR[histFam], values: H.map(function (r) { return r.tracked; }) },
        { name: 'Untracked', color: NEUTRAL, values: H.map(function (r) { return r.untracked; }) }
      ],
      markers: [{ name: 'ASML reported units', color: INK, values: H.map(function (r) { return r.asml; }) }],
      xTick: function (i) { return H[i].q.charAt(0) === '1' ? '20' + H[i].q.slice(-2) : null; },
      tipExtra: function (i) {
        var r = H[i];
        return '<div class="x">Bottom-up new demand ' + fmt(r.demand) + '; queue carried ' + fmt(r.queue) + '</div>';
      }
    });
    // queue: history quarters plus the release period
    var Rq = R.filter(function (r) { return r.asml !== null || r.regime.indexOf('queue') >= 0; });
    var lastRel = -1; R.forEach(function (r, i) { if (r.regime.indexOf('queue') >= 0) lastRel = i; });
    if (lastRel >= 0 && lastRel + 1 < R.length) Rq = Rq.concat([R[lastRel + 1]].filter(function (r) { return Rq.indexOf(r) < 0; }));
    var fcI = (function () { for (var i = 0; i < Rq.length; i++) if (qk(Rq[i].q) > LASTK) return i; return null; })();
    // In the release quarters the export carries no queue stock: rebuild it as the stock left after each release.
    var qv = [], left = 0;
    Rq.forEach(function (r) {
      if (qk(r.q) <= LASTK) { left = r.queue || 0; qv.push(left); }
      else { left = Math.max(0, left - Math.max(0, (r.tracked || 0) - (r.demand || 0))); qv.push(Math.round(left * 100) / 100); }
    });
    FT.legend($('lg-queue'), [{ type: 'line', name: 'Queue carried (end of quarter)', color: FAM_COLOR[histFam] }, { type: 'line', name: 'Bottom-up new demand', color: NEUTRAL }]);
    FT.lines($('ch-queue'), {
      label: 'Queue', cats: Rq.map(function (r) { return r.q; }), height: 180, fcFrom: fcI, fcLabel: 'Release',
      series: [{ name: 'Queue carried', color: FAM_COLOR[histFam], values: qv },
        { name: 'Bottom-up new demand', color: NEUTRAL, values: Rq.map(function (r) { return r.demand; }), width: 1.5 }],
      xTick: function (i) { return Rq[i].q.charAt(0) === '1' ? '20' + Rq[i].q.slice(-2) : null; },
      tipExtra: function (i) { return qk(Rq[i].q) > LASTK ? '<div class="x">Installs this quarter ' + fmt(Rq[i].tracked) + ' (demand plus queue release)</div>' : ''; }
    });
    var n = H.length, ok = 0, worst = 0, tA = 0, tT = 0, tU = 0;
    H.forEach(function (r) { var d = Math.abs(r.tracked + r.untracked - r.asml); worst = Math.max(worst, d); if (d < 0.05) ok++; tA += r.asml; tT += r.tracked; tU += r.untracked; });
    $('hist-check').innerHTML = FAM[histFam] + ': <b>' + ok + ' of ' + n + '</b> reported quarters match (largest gap ' + fmt(worst, 2) + '). Over ' +
      (H[0] ? H[0].q : '') + '–' + LAST + ': ASML units ' + fmt(tA, 0) + ', tracked ' + fmt(tT, 0) + ' (' + (tA ? Math.round(tT / tA * 100) : 0) + '%), untracked ' + fmt(tU, 0) + '.';
    var fi = null;
    FT.table($('tb-hist'), ['Quarter', 'Regime', 'ASML units', 'Bottom-up demand', 'Tracked', 'Untracked', 'Queue'],
      R.map(function (r) { return { cls: qk(r.q) > LASTK ? 'sub' : '', cells: [r.q, r.regime, r.asml === null ? '' : r.asml, r.demand, r.tracked, r.untracked, r.queue] }; }), { fcCol: function () { return fi; } });
  }

  /* ================= method ================= */
  var TYPE_NAME = { euv_lna: 'EUV Low-NA', euv_hna: 'EUV High-NA', arfi_best: 'ArFi (high-end)', arfi_std: 'ArFi (standard)' };
  function renderMethod() {
    var A = D.assumptions;
    var h = '<h2>What this shows</h2>' +
      '<p>A fab-phase model of leading-edge logic and DRAM worldwide, China included. For every fab phase it estimates capacity by quarter, the lithography scanners that capacity needs, and when they are installed. Summed up, that gives installs per year by scanner type, the EUV installed base by generation and company, and the base that can take upgrades. History runs to ' + esc(LAST) + '; the forecast starts in ' + esc(nextQ) + ' and runs to ' + esc(Q[Q.length - 1]) + '.</p>' +
      '<h2>The tool math</h2>' +
      '<p>For each phase, quarter and scanner type, the number of scanners needed is:</p>' +
      '<span class="formula">scanners = capacity (wafers/month) × exposures per wafer\n           / (wafers per day × days per month × uptime)</span>' +
      '<p>Capacity is taken a little ahead of the quarter (install lead time), so tools arrive before the wafers. Installs are the increase in tools needed, starting at the phase\'s first-tool quarter, with a small pilot line before high-volume manufacturing. Exposures per wafer come from the WFE tool-intensity model, by node and scanner type (Low-NA EUV, High-NA EUV and two classes of ArFi). Throughput (wafers per day) rises over time and by scanner generation. Node conversions count only the added layers. Other tool types use the same capacity with tools per 100k wafer starts from the same model; those are shown on the Overview but are not yet checked against any reported numbers.</p>' +
      '<h2>History anchoring</h2>' +
      '<p>Up to the last reported quarter, Low-NA EUV, High-NA EUV and ArFi installs are fitted to ASML reported units, counting reported units as installs (ASML books EUV at customer acceptance), and ArFi against ASML total ArFi units, China included. When the bottom-up model wants more tools than ASML shipped, the excess waits in a queue and is installed later; it is released evenly over the first eight quarters of the forecast. ArFi demand above ASML units in history is taken as met by redeployed or reused ArFi, not queued. Each fab\'s EUV timing follows the seed fab list\'s own per-fab install timing for 2025-2030 (fab-specific ramps), and each company\'s 2025-2026 Low-NA total is taken from that list, which matches ASML; tool counts come from the WFE tool-intensity model. 2031-32 is low because the fab list has few phases starting after 2030. When ASML shipped more than the tracked phases need, the remainder is shown as <b>untracked</b>, split by ASML sales region. Untracked is a to-do list for research: it should shrink to zero as more fab phases are sourced. The History check tab shows this quarter by quarter.</p>' +
      '<h2>Generations and upgrades</h2>' +
      '<p>Each historical EUV install takes the generation ASML shipped that quarter (older NXE, NXE:3800E, or High-NA EXE); before ASML gave a split, all Low-NA is counted as NXE:3400/3600. Forecast installs take the generation on sale that year; names after the 3800E are placeholders. The upgrade-eligible base is the installed NXE tools of generations that ASML offers throughput upgrades for.</p>' +
      '<h2>Forecast vs guidance</h2>' +
      '<p>The forecast is ours, built bottom-up from the fab list. It is compared with, not forced to, ASML guidance. The reference markers on the Overview (about 90 EUV tools in 2027 and about 110 in 2028, Low-NA plus High-NA, with upside) are approximate.</p>' +
      '<h2>Inputs</h2>' +
      '<ul><li><b>Seed fab lists</b> (two, labelled seed A and seed B in notes): fab phases, nodes, timing and capacity paths. Where they disagree the conflict is recorded in the phase notes.</li>' +
      '<li><b>ASML reported units</b>: quarterly shipments by scanner type and generation, and sales by region, used as fact for history.</li>' +
      '<li><b>WFE tool-intensity model</b>: exposures per node by scanner type, and tools per 100k wafer starts for other tool types.</li></ul>' +
      '<h2>Not yet verified</h2>' +
      '<ul><li>Phase timing and capacity are seed values; dated public sources for each phase are still being collected, conflicts first.</li>' +
      '<li>Untracked units are not yet tied to fabs, so history by fab is incomplete for those tools.</li>' +
      '<li>Throughput, uptime, lead times and layer counts are assumptions; there are no bull or bear scenarios yet.</li>' +
      '<li>China is excluded. Other tool types are bottom-up only.</li>' +
      '<li>Generation names after NXE:3800E and EXE:5200 are placeholders.</li></ul>';
    if (A) {
      h += '<h2>Key assumptions in this build</h2>';
      var rows = [];
      if (A.wppd) Object.keys(A.wppd).forEach(function (t) {
        Object.keys(A.wppd[t]).forEach(function (sgm) {
          var path = A.wppd[t][sgm];
          rows.push(['Wafers per day', (TYPE_NAME[t] || t) + (sgm !== 'all' ? ', ' + sgm : ''),
            Object.keys(path).map(function (y) { return y + ': ' + Number(path[y]).toLocaleString('en-US'); }).join(' · ')]);
        });
      });
      if (A.uptime) rows.push(['Uptime', 'by scanner type', Object.keys(A.uptime).map(function (k) { return (TYPE_NAME[k] || k) + ' ' + Math.round(A.uptime[k] * 100) + '%'; }).join(' · ')]);
      if (A.install_lead_q) rows.push(['Install lead', 'quarters before capacity', Object.keys(A.install_lead_q).map(function (k) { return k + ' ' + A.install_lead_q[k]; }).join(' · ')]);
      if (A.pilot_share !== undefined) rows.push(['Pilot line', 'share of peak tools before HVM', Math.round(A.pilot_share * 100) + '%']);
      if (A.ship_to_install_lag_q !== undefined) rows.push(['Ship to install', 'lag, quarters', String(A.ship_to_install_lag_q)]);
      if (A.queue_release_q !== undefined) rows.push(['Queue release', 'quarters', String(A.queue_release_q)]);
      if (A.days_per_month !== undefined) rows.push(['Days per month', '', String(A.days_per_month)]);
      h += '<div class="table-wrap"><table class="data"><thead><tr><th>Assumption</th><th class="l">Scope</th><th class="l">Value</th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="l">' + esc(r[1]) + '</td><td class="l">' + esc(r[2]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    $('method').innerHTML = h;
  }

  /* ================= tabs, theme, resize ================= */
  var RENDER = {
    overview: function () { renderEuv(); renderScenarios(); renderArfi(); },
    base: renderBase, capacity: function () { renderGrouped(); renderCap(); }, fabs: renderFabs, history: renderHist, method: function () {}
  };
  var current = 'capacity';
  function show(tab, push) {
    if (!RENDER[tab]) tab = 'capacity';
    current = tab;
    [].forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === tab); });
    [].forEach.call(document.querySelectorAll('.tab-panel'), function (p) { p.hidden = p.id !== 'tab-' + tab; });
    FT.hideTip();
    RENDER[tab]();
    if (push && history.replaceState) history.replaceState(null, '', '#' + tab);
  }
  document.querySelector('.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (b) { show(b.getAttribute('data-tab'), true); window.scrollTo(0, 0); }
  });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { RENDER[current](); }, 120); });
  window.addEventListener('scroll', FT.hideTip, { passive: true });

  var modes = ['auto', 'light', 'dark'];
  function setTheme(m) {
    if (m === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', m);
    try { localStorage.setItem('ft-theme', m); } catch (e) {}
    $('theme-btn').textContent = 'Theme: ' + m;
  }
  var cur = 'auto'; try { cur = localStorage.getItem('ft-theme') || 'auto'; } catch (e) {}
  setTheme(cur);
  $('theme-btn').addEventListener('click', function () { cur = modes[(modes.indexOf(cur) + 1) % 3]; setTheme(cur); });

  seg($('cap-seg'), [['logic', 'Logic'], ['dram', 'DRAM'], ['all', 'All']], capSeg, function (v) { capSeg = v; renderCap(); });
  seg($('hist-seg'), Object.keys(FAM).filter(function (f) { return D.recon[f]; }).map(function (f) { return [f, FAM[f]]; }), histFam, function (v) { histFam = v; renderHist(); });
  renderKpis(); renderOther(); renderMethod(); initFabs();
  show((location.hash || '#capacity').slice(1), false);
})();
