/* Hand-rolled SVG charts: stacked columns and lines, with hover tooltips.
   Colours are CSS custom properties, so the light/dark switch needs no re-render. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var FT = window.FT = window.FT || {};

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  FT.esc = esc;

  FT.fmt = function (v, d) {
    if (v === null || v === undefined || isNaN(v)) return '–';
    var a = Math.abs(v);
    if (d === undefined) d = (a !== 0 && a < 10 && Math.abs(v - Math.round(v)) > 0.05) ? 1 : 0;
    return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  function niceStep(max, target) {
    var raw = max / Math.max(1, target);
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var m = raw / p;
    var s = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
    return s * p;
  }
  function yScale(max, h, target) {
    if (!(max > 0)) max = 1;
    var step = niceStep(max, target || 5);
    if (step < 1 && max >= 2) step = 1;
    var top = Math.ceil(max / step) * step;
    var ticks = [];
    for (var v = 0; v <= top + 1e-9; v += step) ticks.push(+v.toFixed(6));
    return { top: top, ticks: ticks, y: function (v) { return h - (v / top) * h; } };
  }
  function tickLabel(v) {
    if (v >= 10000) return (v / 1000).toLocaleString('en-US') + 'K';
    return v.toLocaleString('en-US');
  }

  /* ---------- tooltip ---------- */
  var tipEl;
  function tip() { return tipEl || (tipEl = document.getElementById('tip')); }
  FT.showTip = function (html, cx, cy) {
    var t = tip(); if (!t) return;
    t.innerHTML = html; t.hidden = false;
    var w = t.offsetWidth, h = t.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var x = cx + 14, y = cy + 14;
    if (x + w > vw - 8) x = cx - w - 14;
    if (x < 8) x = 8;
    if (y + h > vh - 8) y = cy - h - 14;
    if (y < 8) y = 8;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  };
  FT.hideTip = function () { var t = tip(); if (t) t.hidden = true; };
  FT.tipRow = function (color, name, val, light, shape) {
    var sw = color ? '<span class="sw' + (light ? ' light' : '') + '" style="background:' + color +
      (shape === 'dot' ? ';border-radius:50%' : '') + '"></span>' : '';
    return '<div class="r"><span class="k">' + sw + esc(name) + '</span><span class="v">' + val + '</span></div>';
  };

  function frame(node, opts) {
    node.innerHTML = '';
    var W = Math.max(280, node.clientWidth || 600);
    var narrow = W < 520;
    var H = opts.height || (narrow ? 240 : 300);
    var m = { l: 40, r: narrow ? 8 : 14, t: 24, b: 26 };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img', 'aria-label': opts.label || 'chart' }, node);
    return { svg: svg, W: W, H: H, m: m, pw: W - m.l - m.r, ph: H - m.t - m.b, narrow: narrow };
  }

  function drawYAxis(f, ys, fmtTick) {
    var g = el('g', { transform: 'translate(' + f.m.l + ',' + f.m.t + ')' }, f.svg);
    ys.ticks.forEach(function (v) {
      var y = Math.round(ys.y(v)) + 0.5;
      el('line', { x1: 0, x2: f.pw, y1: y, y2: y, 'class': v === 0 ? 'base' : 'grid' }, g);
      var t = el('text', { x: -6, y: y + 3.5, 'text-anchor': 'end', 'class': 'tick' }, g);
      t.textContent = (fmtTick || tickLabel)(v);
    });
    return g;
  }

  function drawXTicks(g, f, n, band, xTick) {
    var last = -1e9, minGap = f.narrow ? 30 : 36;
    for (var i = 0; i < n; i++) {
      var lab = xTick(i);
      if (lab === null || lab === undefined || lab === '') continue;
      var x = band * i + band / 2;
      if (x - last < minGap) continue;
      last = x;
      var t = el('text', { x: x, y: f.ph + 17, 'text-anchor': 'middle', 'class': 'tick' }, g);
      t.textContent = lab;
    }
  }

  function drawForecastBand(g, f, band, fcFrom, n, label) {
    if (fcFrom === null || fcFrom === undefined || fcFrom >= n) return;
    var x = Math.max(0, band * fcFrom);
    el('rect', { x: x, y: -f.m.t + 4, width: f.pw - x, height: f.ph + f.m.t - 4, style: 'fill:var(--fc-band)' }, g);
    var t = el('text', { x: x + 6, y: -f.m.t + 16, 'class': 'fclbl' }, g);
    t.textContent = label || 'Forecast';
  }

  function attachHover(f, g, n, band, onIdx, highlight) {
    var hl = el('rect', { x: 0, y: 0, width: band, height: f.ph, 'class': 'hl', visibility: 'hidden' }, g);
    var hit = el('rect', { x: 0, y: -f.m.t + 4, width: f.pw, height: f.ph + f.m.t - 4, 'class': 'hit' }, g);
    var cur = -1;
    function move(ev) {
      var pt = f.svg.getBoundingClientRect();
      var scale = f.W / pt.width;
      var x = (ev.clientX - pt.left) * scale - f.m.l;
      var i = Math.floor(x / band);
      if (i < 0 || i >= n) { leave(); return; }
      if (highlight !== false) {
        hl.setAttribute('x', band * i); hl.setAttribute('width', band); hl.setAttribute('visibility', 'visible');
      }
      cur = i;
      var html = onIdx(i, hl);
      if (html) FT.showTip(html, ev.clientX, ev.clientY); else FT.hideTip();
    }
    function leave() { hl.setAttribute('visibility', 'hidden'); cur = -1; FT.hideTip(); if (f.onLeave) f.onLeave(); }
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', leave);
    return hl;
  }

  function topPath(x, y0, w, y1, r) {
    // rect from baseline y0 up to y1, rounded at the top only
    var h = y0 - y1;
    r = Math.max(0, Math.min(r, w / 2, h));
    return 'M' + x + ',' + y0 + 'V' + (y1 + r) + 'Q' + x + ',' + y1 + ' ' + (x + r) + ',' + y1 +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y1 + ' ' + (x + w) + ',' + (y1 + r) + 'V' + y0 + 'Z';
  }

  /* ---------- stacked columns ----------
     opts: cats[], series[{name,color,light,values[]}], fcFrom, refs[{i,v,label,tip}],
           markers[{name,color,values[]}], xTick(i), tipTitle(i), tipExtra(i), labelIdx[], height */
  FT.columns = function (node, opts) {
    var f = frame(node, opts);
    var n = opts.cats.length;
    var totals = [];
    for (var i = 0; i < n; i++) {
      var s = 0;
      opts.series.forEach(function (se) { var v = se.values[i]; if (v > 0) s += v; });
      totals.push(s);
    }
    var max = Math.max.apply(null, totals.concat([0]));
    (opts.refs || []).forEach(function (r) { max = Math.max(max, r.v * 1.08); });
    (opts.markers || []).forEach(function (mk) { mk.values.forEach(function (v) { if (v > max) max = v; }); });
    var ys = yScale(max * 1.04, f.ph, f.narrow ? 4 : 5);
    var band = f.pw / n;
    var g0 = el('g', { transform: 'translate(' + f.m.l + ',' + f.m.t + ')' }, f.svg);
    drawForecastBand(g0, f, band, opts.fcFrom, n, opts.fcLabel);
    var g = drawYAxis(f, ys, opts.fmtTick);
    var bw = Math.max(2, Math.min(24, band * (n > 30 ? 0.72 : 0.62)));
    var gap = bw >= 8 ? 2 : 1;
    var bars = el('g', {}, g);
    for (i = 0; i < n; i++) {
      var x = band * i + (band - bw) / 2, acc = 0, segs = [];
      opts.series.forEach(function (se) {
        var v = se.values[i];
        if (!(v > 0)) return;
        segs.push({ se: se, a: acc, b: acc + v }); acc += v;
      });
      segs.forEach(function (sg, k) {
        var y0 = ys.y(sg.a), y1 = ys.y(sg.b);
        if (k > 0) y0 -= gap;
        if (y0 - y1 < 0.6) return;
        var isTop = k === segs.length - 1;
        var style = 'fill:' + sg.se.color + (sg.se.light ? ';fill-opacity:0.45' : '');
        if (isTop) el('path', { d: topPath(x, y0, bw, y1, 4), style: style }, bars);
        else el('rect', { x: x, y: y1, width: bw, height: y0 - y1, style: style }, bars);
      });
      if (opts.labelIdx && opts.labelIdx.indexOf(i) >= 0 && totals[i] > 0) {
        var t = el('text', { x: band * i + band / 2, y: ys.y(totals[i]) - 5, 'text-anchor': 'middle', 'class': 'lbl' }, g);
        t.textContent = FT.fmt(totals[i], 0);
      }
    }
    (opts.refs || []).forEach(function (r) {
      var y = ys.y(r.v), x0 = band * r.i + band * 0.08, x1 = band * (r.i + 1) - band * 0.08;
      el('line', { x1: x0, x2: x1, y1: y, y2: y, 'class': 'refline' }, g);
      if (r.label && !f.narrow) {
        // put the label to the side with more room
        var tl = el('text', { x: band * r.i + band / 2, y: y - 6, 'text-anchor': 'middle', 'class': 'reflbl' }, g);
        tl.textContent = r.label;
        if (totals[r.i] > 0 && Math.abs(ys.y(totals[r.i]) - y) < 16) tl.setAttribute('y', y + 13);
      }
    });
    (opts.markers || []).forEach(function (mk) {
      mk.values.forEach(function (v, i2) {
        if (v === null || v === undefined) return;
        el('circle', { cx: band * i2 + band / 2, cy: ys.y(v), r: f.narrow || n > 30 ? 3 : 4, style: 'fill:' + mk.color + ';stroke:var(--surface);stroke-width:' + (n > 30 ? 1.5 : 2) }, g);
      });
    });
    drawXTicks(g, f, n, band, opts.xTick || function (i) { return opts.cats[i]; });
    attachHover(f, g, n, band, function (i) {
      var h = '<div class="t">' + esc(opts.tipTitle ? opts.tipTitle(i) : opts.cats[i]) + '</div>';
      var tot = 0;
      opts.series.slice().reverse().forEach(function (se) {
        var v = se.values[i];
        if (v === null || v === undefined || (v === 0 && opts.hideZero !== false)) return;
        tot += v;
        h += FT.tipRow(se.color, se.name, FT.fmt(v), se.light);
      });
      if (opts.series.length > 1 && opts.showTotal !== false) h += '<div class="tot">' + FT.tipRow(null, 'Total', FT.fmt(tot)) + '</div>';
      (opts.markers || []).forEach(function (mk) {
        var v = mk.values[i]; if (v === null || v === undefined) return;
        h += FT.tipRow(mk.color, mk.name, FT.fmt(v), false, 'dot');
      });
      if (opts.tipExtra) h += opts.tipExtra(i) || '';
      return h;
    });
  };

  /* ---------- lines ----------
     opts: cats[], series[{name,color,values[],width}], fcFrom, xTick(i), tipTitle(i), tipExtra(i), fmt */
  FT.lines = function (node, opts) {
    var f = frame(node, opts);
    var n = opts.cats.length;
    var max = 0;
    opts.series.forEach(function (se) { se.values.forEach(function (v) { if (v > max) max = v; }); });
    var ys = yScale(max * 1.04, f.ph, f.narrow ? 4 : 5);
    var band = f.pw / n;
    var g0 = el('g', { transform: 'translate(' + f.m.l + ',' + f.m.t + ')' }, f.svg);
    drawForecastBand(g0, f, band, opts.fcFrom, n, opts.fcLabel);
    var g = drawYAxis(f, ys, opts.fmtTick);
    var cx = function (i) { return band * i + band / 2; };
    opts.series.forEach(function (se) {
      var d = '', pen = false;
      se.values.forEach(function (v, i) {
        if (v === null || v === undefined) { pen = false; return; }
        d += (pen ? 'L' : 'M') + cx(i).toFixed(1) + ',' + ys.y(v).toFixed(1); pen = true;
      });
      if (d) el('path', { d: d, style: 'fill:none;stroke:' + se.color + ';stroke-width:' + (se.width || 2) + ';stroke-linejoin:round;stroke-linecap:round' + (se.dash ? ';stroke-dasharray:' + se.dash : '') }, g);
    });
    drawXTicks(g, f, n, band, opts.xTick || function (i) { return opts.cats[i]; });
    var xh = el('line', { x1: 0, x2: 0, y1: 0, y2: f.ph, 'class': 'xh', visibility: 'hidden' }, g);
    var dots = el('g', {}, g);
    f.onLeave = function () { xh.setAttribute('visibility', 'hidden'); dots.innerHTML = ''; };
    attachHover(f, g, n, band, function (i) {
      xh.setAttribute('x1', cx(i)); xh.setAttribute('x2', cx(i)); xh.setAttribute('visibility', 'visible');
      dots.innerHTML = '';
      var h = '<div class="t">' + esc(opts.tipTitle ? opts.tipTitle(i) : opts.cats[i]) + '</div>';
      var rows = opts.series.map(function (se) { return { se: se, v: se.values[i] }; })
        .filter(function (r) { return r.v !== null && r.v !== undefined; });
      rows.forEach(function (r) {
        el('circle', { cx: cx(i), cy: ys.y(r.v), r: 4, style: 'fill:' + r.se.color + ';stroke:var(--surface);stroke-width:2' }, dots);
      });
      rows.slice().sort(function (a, b) { return b.v - a.v; }).forEach(function (r) {
        h += FT.tipRow(r.se.color, r.se.name, (opts.fmt || FT.fmt)(r.v));
      });
      if (opts.tipExtra) h += opts.tipExtra(i) || '';
      return h;
    }, false);
  };

  /* ---------- legend ---------- */
  FT.legend = function (node, items) {
    node.innerHTML = items.map(function (it) {
      var mark;
      if (it.type === 'line') mark = '<span class="ln" style="border-color:' + it.color + '"></span>';
      else if (it.type === 'ref') mark = '<span class="ref"></span>';
      else if (it.type === 'dot') mark = '<span class="dot" style="background:' + it.color + '"></span>';
      else if (it.type === 'band') mark = '<span class="band"></span>';
      else mark = '<span class="sw' + (it.light ? ' light' : '') + '" style="background:' + it.color + '"></span>';
      return '<span class="it">' + mark + esc(it.name) + '</span>';
    }).join('');
  };

  /* ---------- simple table ---------- */
  FT.table = function (node, head, rows, opts) {
    opts = opts || {};
    var h = '<table class="data"><thead><tr>' + head.map(function (c, j) {
      return '<th' + (opts.fcCol && opts.fcCol(j) ? ' class="fc"' : '') + '>' + esc(c) + '</th>';
    }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '>' + r.cells.map(function (c, j) {
        var txt = typeof c === 'number' ? FT.fmt(c, opts.dec) : esc(c);
        return '<td' + (opts.fcCol && opts.fcCol(j) ? ' class="fc"' : '') + '>' + txt + '</td>';
      }).join('') + '</tr>';
    });
    node.innerHTML = h + '</tbody></table>';
  };
})();
