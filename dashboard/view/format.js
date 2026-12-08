// KILN view: formatting and a tiny DOM builder shared by every panel.
(function (K) {
  'use strict';
  const V = (K.view = K.view || {});

  V.money = function money(v) {
    const a = Math.abs(v);
    const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K` : a.toFixed(a >= 10 ? 0 : 2);
    return `${v < 0 ? '-' : ''}$${s}`;
  };
  V.pct = (v, d) => (v === null || v === undefined ? 'n/a' : `${v > 0 ? '+' : ''}${v.toFixed(d === undefined ? 1 : d)}%`);
  V.years = (row) => (row.age === null ? `${row.years.toFixed(1)}y*` : row.years < 1 ? `${Math.round(row.years * 12)}mo` : `${row.years.toFixed(1)}y`);
  V.x = (v) => `×${v.toFixed(2)}`;

  /** el('td.r', {title}, children...): a tag with optional classes, attributes and children. */
  V.el = function el(spec, attrs, ...kids) {
    const [tag, ...cls] = spec.split('.');
    const n = document.createElement(tag);
    if (cls.length) n.className = cls.join(' ');
    if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) kids.unshift(attrs);
    else if (attrs) for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v);
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k instanceof Node ? k : String(k));
    return n;
  };
  V.html = (spec, markup) => {
    const n = V.el(spec);
    n.innerHTML = markup;
    return n;
  };
  V.laneTag = (lane) => V.el(`span.lane.${lane}`, { watchlist: 'WATCHLIST', offlist: 'OFF-LIST', early: 'EARLY' }[lane]);
  V.verdict = (v) => V.el(`span.verdict.${v}`, v);
  V.oddsBar = (p) => V.el('span', V.html('span.bar', `<i style="width:${Math.round(p * 100)}%"></i>`), `${Math.round(p * 100)}%`);
  V.growth = (g) => V.el(`span.${g === null ? 'muted' : g >= 0 ? 'up' : 'down'}`, V.pct(g));
})(globalThis.KILN);
