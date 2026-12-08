// KILN model 6/6: the implied value and the board. For every protocol that records no token:
//   TVL at launch    = TVL x carry, carry = (1 + 7-day growth)^(0.8 + 0.8^2 + ... + 0.8^12), within [0.5, 2]
//   value if launch  = 10^(size curve at TVL at launch)      fitted on the tokens that trade
//   launch odds      = (F(t+1) - F(t)) / (1 - F(t))          token clock, t = years with no token
//   implied value    = value if launch x launch odds         the board's rank key
// So TVL, 7-day growth and years with no token reach every row. No protocol name appears in the model.
(function (K) {
  'use strict';
  const S = K.stats;
  const R = (K.radar = { VERSION: 'kiln-1', DECAY: 0.8, WEEKS: 12, BOOT: 120, SEED: 20261114 });

  R.carryWeeks = () => Array.from({ length: R.WEEKS }, (_, k) => R.DECAY ** (k + 1)).reduce((a, b) => a + b);
  R.carry = (g7) => S.clamp((1 + S.clamp(g7 || 0, -25, 25) / 100) ** R.carryWeeks(), 0.5, 2);
  const bySlug = (x, y) => y.implied - x.implied || (x.r.p.slug < y.r.p.slug ? -1 : 1);

  /** Score rows with a fitted curve and clock: the main fit and every bootstrap refit use this. */
  const score = (rows, curve, F, fallback) =>
    rows.map((r) => {
      const carry = R.carry(r.p.change_7d);
      const tvlLaunch = r.p.tvl_usd * carry;
      const ifLaunch = 10 ** curve({ p: Object.assign({}, r.p, { tvl_usd: tvlLaunch }), age: r.age });
      const years = r.age === null ? fallback : r.age / 365;
      const odds = K.tokenClock.odds(F, r, years);
      return { r, carry, tvlLaunch, ifLaunch, years, odds, implied: Math.max(1, Math.round(ifLaunch * odds)) };
    });

  R.run = (snapshot, assumptions) => {
    const a = Object.assign({}, K.farm.DEFAULTS, assumptions);
    const all = K.universe.classify(snapshot);
    const ranked = all.filter((r) => K.universe.RANKED_LANES.includes(r.lane));
    const comps = all.filter((r) => r.lane === 'comp');
    const fallback = S.median(ranked.filter((r) => r.age !== null).map((r) => r.age / 365));
    const curveSel = K.sizeCurve.select(comps);
    const curve = K.sizeCurve.fit(comps, curveSel.kept);
    const bands = K.sizeCurve.bands(curveSel);
    const peers = K.tokenClock.peers(all);
    const clock = K.tokenClock.select(peers, fallback);
    const scored = score(ranked, curve, clock.F, fallback).sort(bySlug);

    // Rank ranges: refit both models on resampled peers R.BOOT times; P10-P90 of each row's rank.
    const rnd = S.rng(R.SEED);
    const ranks = new Map(scored.map((s) => [s.r.p.slug, []]));
    const draw = (xs) => xs.map(() => xs[Math.floor(rnd() * xs.length)]);
    for (let b = 0; b < R.BOOT; b++) {
      const c2 = K.sizeCurve.fit(draw(comps), curveSel.kept);
      const F2 = K.tokenClock.fit(draw(peers), clock.kept, clock.tau, clock.share, fallback);
      score(ranked, c2, F2, fallback).sort(bySlug).forEach((s, i) => ranks.get(s.r.p.slug).push(i + 1));
    }

    const rows = scored.map((s, i) => {
      const rr = ranks.get(s.r.p.slug);
      const row = Object.assign({ rank: i + 1, p: s.r.p, lane: s.r.lane, age: s.r.age }, s, {
        band: [s.implied * 10 ** bands.p25, s.implied * 10 ** bands.p75],
        band80: [s.implied * 10 ** bands.p10, s.implied * 10 ** bands.p90],
        rankRange: [Math.round(S.quantile(rr, 0.1)), Math.round(S.quantile(rr, 0.9))],
      });
      delete row.r;
      row.farm = K.farm.economics(row, a);
      row.steps = K.farm.steps(row, a, row.farm);
      return row;
    });
    const lanes = {};
    for (const r of all) lanes[r.lane] = (lanes[r.lane] || 0) + 1;
    return { snapshot, assumptions: a, all, comps, peers, rows, lanes, curve, curveSel, bands, clock, fallback, carryWeeks: R.carryWeeks() };
  };

  /** FNV-1a of the ranked slugs and values: the page prints its own beside board.json's. */
  R.checksum = (radar) => {
    let h = 0x811c9dc5;
    const text = radar.rows.map((r) => `${r.rank}:${r.p.slug}:${r.implied}`).join('|');
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  };
})(globalThis.KILN);
