// KILN model 3/6: what a token would be worth if it launched, read off the protocols whose token already
// trades. log10(market cap) is fitted on log10(TVL) by Huber regression; each further term is offered in a
// fixed order and kept only if it lowers BOTH held-out misses (leave-one-out, and walk-forward by listing
// date). A placebo is offered too: it must be rejected, or the test is broken.
(function (K) {
  'use strict';
  const S = K.stats;
  const C = (K.sizeCurve = {});
  C.TERMS = [
    ['size', 'Size curve: log TVL'],
    ['category', 'Category effect, shrunk'],
    ['chains', 'Chain count, log'],
    ['growth', '7-day TVL growth'],
    ['age', 'Years tracked'],
    ['placebo', 'Placebo: slug length'],
  ];
  const SHRINK = 4; // a category's mean residual counts as much as 4 peers at zero
  const lx = (r) => Math.log10(r.p.tvl_usd);
  const ly = (r) => Math.log10(r.p.mcap_usd);
  const extra = {
    chains: (r) => Math.log10(1 + r.p.chains.length),
    growth: (r) => S.clamp(r.p.change_7d || 0, -30, 30) / 100,
    age: (r) => (r.age === null ? 2 : r.age / 365),
    placebo: (r) => r.p.slug.length / 10,
  };

  /** Fit `terms` on `train`; returns predict(row) = log10 cap. With no terms it is a flat cap/TVL multiple. */
  C.fit = (train, terms) => {
    const keys = terms.filter((t) => extra[t]);
    const design = (r) => [1].concat(terms.includes('size') ? [lx(r)] : [], keys.map((t) => extra[t](r)));
    const fitted = design(train[0]).length > 1;
    const beta = fitted ? S.huber(train.map(design), train.map(ly), 0.01) : null;
    const flat = fitted ? 0 : S.median(train.map((r) => ly(r) - lx(r)));
    const core = (r) => (beta ? S.dot(design(r), beta) : lx(r) + flat);
    const cat = {};
    if (terms.includes('category')) {
      const groups = {};
      for (const r of train) (groups[r.p.category] = groups[r.p.category] || []).push(ly(r) - core(r));
      for (const [c, res] of Object.entries(groups)) cat[c] = (S.mean(res) * res.length) / (res.length + SHRINK);
    }
    const predict = (r) => core(r) + (cat[r.p.category] || 0);
    return Object.assign(predict, { beta, flat, cat });
  };

  C.looResiduals = (comps, terms) => comps.map((r, i) => ly(r) - C.fit(comps.filter((_, j) => j !== i), terms)(r));
  /** Walk-forward: fit on the earlier-listed 60%, test on the later 40%. */
  C.walkForward = (comps, terms) => {
    const dated = comps.filter((r) => r.p.listed_at).sort((a, b) => (a.p.listed_at + a.p.slug < b.p.listed_at + b.p.slug ? -1 : 1));
    const cut = Math.floor(dated.length * 0.6);
    const model = C.fit(dated.slice(0, cut), terms);
    return dated.slice(cut).map((r) => ly(r) - model(r));
  };
  const miss = (res) => 10 ** S.median(res.map(Math.abs));

  C.select = (comps) => {
    const res = { loo: C.looResiduals(comps, []), wf: C.walkForward(comps, []) };
    const table = [{ label: 'Flat multiple (baseline)', loo: miss(res.loo), wf: miss(res.wf), verdict: 'baseline' }];
    let kept = [];
    let best = res;
    for (const [key, label] of C.TERMS) {
      const trial = { loo: C.looResiduals(comps, kept.concat([key])), wf: C.walkForward(comps, kept.concat([key])) };
      const row = { key, label, loo: miss(trial.loo), wf: miss(trial.wf) };
      const better = row.loo < miss(best.loo) && row.wf < miss(best.wf);
      row.verdict = better ? 'kept' : key === 'placebo' ? 'rejected' : 'not kept';
      if (better) (kept = kept.concat([key])), (best = trial);
      table.push(row);
    }
    return { kept, table, looRes: best.loo, wfRes: best.wf, loo: miss(best.loo), wf: miss(best.wf), flatLoo: table[0].loo };
  };

  /** P25-P75 and P10-P90 of the kept model's leave-one-out misses, and how often each held walk-forward. */
  C.bands = (sel) => {
    const q = (p) => S.quantile(sel.looRes, p);
    const b = { p10: q(0.1), p25: q(0.25), p75: q(0.75), p90: q(0.9) };
    const held = (lo, hi) => sel.wfRes.filter((r) => r >= lo && r <= hi).length / sel.wfRes.length;
    return Object.assign(b, { held50: held(b.p25, b.p75), held80: held(b.p10, b.p90) });
  };
})(globalThis.KILN);
