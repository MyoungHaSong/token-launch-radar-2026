// KILN view: the two charts behind every value, drawn as plain SVG from the fitted model.
(function (K) {
  'use strict';
  const V = K.view;
  // The HTML parser puts <svg> in its own namespace, so no namespace address is needed here.
  const svg = (w, h, body) => V.html('div.chart', `<svg viewBox="0 0 ${w} ${h}" width="100%">${body}</svg>`);
  const C = (V.charts = {});

  /** Size curve: traded peers' market cap against TVL (log-log), the fitted line, its P25-P75 band, and the ranked rows placed on it. */
  C.sizeCurve = function sizeCurve(radar, focus, w, h) {
    const pad = { l: 46, r: 10, t: 12, b: 30 };
    const X = (v) => pad.l + ((Math.log10(v) - 6.5) / 4) * (w - pad.l - pad.r);
    const Y = (v) => h - pad.b - ((Math.log10(v) - 5.5) / 5.5) * (h - pad.t - pad.b);
    const b = radar.bands;
    const line = (t, off) => Y(10 ** (radar.curve({ p: { tvl_usd: t, chains: [], slug: '', category: null, change_7d: 0 }, age: null }) + off));
    let s = '';
    for (const e of [7, 8, 9, 10]) s += `<line x1="${X(10 ** e)}" x2="${X(10 ** e)}" y1="${pad.t}" y2="${h - pad.b}" stroke="#e2d6c3"/><text x="${X(10 ** e) - 12}" y="${h - 10}">${V.money(10 ** e)}</text>`;
    for (const e of [6, 7, 8, 9, 10]) s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(10 ** e)}" y2="${Y(10 ** e)}" stroke="#e2d6c3"/><text x="2" y="${Y(10 ** e) + 4}">${V.money(10 ** e)}</text>`;
    const xs = [10 ** 6.6, 10 ** 10.4];
    s += `<polygon points="${X(xs[0])},${line(xs[0], b.p75)} ${X(xs[1])},${line(xs[1], b.p75)} ${X(xs[1])},${line(xs[1], b.p25)} ${X(xs[0])},${line(xs[0], b.p25)}" fill="#f3d2bd" opacity=".55"/>`;
    for (const r of radar.comps) s += `<circle cx="${X(r.p.tvl_usd)}" cy="${Y(r.p.mcap_usd)}" r="3" fill="#8b8173" opacity=".65"/>`;
    s += `<line x1="${X(xs[0])}" y1="${line(xs[0], 0)}" x2="${X(xs[1])}" y2="${line(xs[1], 0)}" stroke="#c2410c" stroke-width="2.5"/>`;
    for (const r of radar.rows) s += `<circle cx="${X(r.tvlLaunch)}" cy="${Y(r.ifLaunch)}" r="2.6" fill="#0d6b63" opacity=".55"/>`;
    if (focus) {
      s += `<circle cx="${X(focus.tvlLaunch)}" cy="${Y(focus.ifLaunch)}" r="7" fill="none" stroke="#1d1914" stroke-width="2.5"/>`;
      s += `<text class="lbl" x="${Math.min(X(focus.tvlLaunch) + 10, w - 170)}" y="${Y(focus.ifLaunch) - 10}">${focus.p.name}: ${V.money(focus.ifLaunch)} if launched</text>`;
    }
    s += `<text x="${pad.l + 6}" y="${pad.t + 12}" class="lbl">market cap (log)</text><text x="${w - 95}" y="${h - 34}" class="lbl">TVL (log)</text>`;
    return svg(w, h, s);
  };

  /** Token clock: the share of peers recording a token by years tracked (dots, by half-year), F(t) fitted, and the 12-month odds. */
  C.clock = function clock(radar, focus, w, h) {
    const pad = { l: 40, r: 12, t: 12, b: 30 };
    const X = (t) => pad.l + (t / 5) * (w - pad.l - pad.r);
    const Y = (p) => h - pad.b - p * (h - pad.t - pad.b);
    const bins = Array.from({ length: 10 }, () => [0, 0]);
    for (const r of radar.peers) {
      const i = Math.min(9, Math.floor(r.age / 182.5));
      bins[i][0]++;
      bins[i][1] += K.tokenClock.label(r);
    }
    const typical = focus || radar.rows[Math.floor(radar.rows.length / 2)];
    const F = (t) => radar.clock.F({ p: typical.p, age: null, lane: typical.lane }, t);
    let s = '';
    for (const p of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(p)}" y2="${Y(p)}" stroke="#e2d6c3"/><text x="4" y="${Y(p) + 4}">${p * 100}%</text>`;
    for (let t = 0; t <= 5; t++) s += `<text x="${X(t) - 8}" y="${h - 10}">${t}y</text>`;
    bins.forEach(([n, k], i) => {
      if (n) s += `<circle cx="${X(i / 2 + 0.25)}" cy="${Y(k / n)}" r="${2 + Math.sqrt(n) / 1.6}" fill="#8b8173" opacity=".45"/>`;
    });
    let path = '';
    let odds = '';
    for (let t = 0; t <= 5.001; t += 0.1) {
      path += `${t ? 'L' : 'M'}${X(t).toFixed(1)},${Y(F(t)).toFixed(1)}`;
      odds += `${t ? 'L' : 'M'}${X(t).toFixed(1)},${Y(K.tokenClock.odds(radar.clock.F, { p: typical.p, age: null, lane: typical.lane }, t)).toFixed(1)}`;
    }
    s += `<path d="${path}" fill="none" stroke="#c2410c" stroke-width="2.5"/><path d="${odds}" fill="none" stroke="#0d6b63" stroke-width="2" stroke-dasharray="5 4"/>`;
    if (focus) {
      const t = Math.min(focus.years, 4.9);
      s += `<line x1="${X(t)}" x2="${X(t + 1)}" y1="${Y(F(t))}" y2="${Y(F(t))}" stroke="#1d1914" stroke-width="2"/><line x1="${X(t + 1)}" x2="${X(t + 1)}" y1="${Y(F(t))}" y2="${Y(F(t + 1))}" stroke="#1d1914" stroke-width="2"/>`;
      s += `<circle cx="${X(t)}" cy="${Y(F(t))}" r="6" fill="#1d1914"/><text class="lbl" x="${Math.min(X(t) + 8, w - 190)}" y="${Y(F(t)) + 20}">${V.years(focus)} with no token: ${Math.round(focus.odds * 100)}% in 12 mo</text>`;
    }
    s += `<text class="lbl" x="${pad.l + 6}" y="${pad.t + 12}">share recording a token — F(t)</text><text x="${pad.l + 6}" y="${pad.t + 28}" fill="#0d6b63">- - 12-month launch odds</text>`;
    return svg(w, h, s);
  };
})(globalThis.KILN);
