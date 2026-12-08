// KILN model 4/6: the token clock. Of the peers DefiLlama has tracked for t years, what share record a
// token? A logistic fit on a saturating clock g(t) = 1 - exp(-t / tau), log TVL, the category's token share
// and 7-day growth gives F(t). A protocol that has run t years with no token launches within 12 months with
// odds (F(t+1) - F(t)) / (1 - F(t)): the clock runs fast early and runs out late, so a long run with no
// token lowers the odds. Terms are kept only if 10-fold held-out Brier falls AND AUC rises.
(function (K) {
  'use strict';
  const S = K.stats;
  const T = (K.tokenClock = {});
  T.TERMS = [
    ['clock', 'No-token clock g(t)'],
    ['size', 'log TVL'],
    ['category', 'Category token share'],
    ['growth', '7-day TVL growth'],
    ['chains', 'Chain count'],
    ['placebo', 'Placebo: slug length'],
  ];
  T.TAUS = [0.5, 0.75, 1, 1.5, 2, 3];
  const PRIOR = 5; // a category's share is shrunk toward the base rate by 5 peers' worth

  /** Peers: protocols with a listing date that are no wrapped, staked, bridged or exchange product. */
  T.peers = (all) => all.filter((r) => r.age !== null && r.lane !== 'aside' && (r.lane !== 'traded' || r.reason === 'no market cap recorded'));
  T.label = (r) => (r.p.gecko_id !== null || r.p.symbol !== null ? 1 : 0);

  /** A category's token share among peers, leaving the row itself out, shrunk toward the base rate. */
  T.categoryShare = (peers) => {
    const base = S.mean(peers.map(T.label));
    const n = {};
    const k = {};
    for (const r of peers) (n[r.p.category] = (n[r.p.category] || 0) + 1), (k[r.p.category] = (k[r.p.category] || 0) + T.label(r));
    return (r, self) => ((k[r.p.category] || 0) - (self ? T.label(r) : 0) + PRIOR * base) / ((n[r.p.category] || 0) - (self ? 1 : 0) + PRIOR);
  };

  const design = (terms, tau, share, fallback) => (r, years, self) => {
    const t = years ?? (r.age === null ? fallback : r.age / 365);
    const has = (k) => terms.includes(k);
    return [1].concat(
      has('clock') ? [1 - Math.exp(-t / tau)] : [],
      has('size') ? [Math.log10(r.p.tvl_usd) - 8] : [],
      has('category') ? [share(r, self)] : [],
      has('growth') ? [S.clamp(r.p.change_7d || 0, -30, 30) / 100] : [],
      has('chains') ? [Math.log10(1 + r.p.chains.length)] : [],
      has('placebo') ? [r.p.slug.length / 10] : [],
    );
  };

  /** Fit F on `train`; F(row, years) is the share of such protocols recording a token by that age. */
  T.fit = (train, terms, tau, share, fallback) => {
    const d = design(terms, tau, share, fallback);
    const beta = S.logistic(train.map((r) => d(r, undefined, true)), train.map(T.label), 0.05);
    return Object.assign((r, years) => S.sigmoid(S.dot(d(r, years, false), beta)), { beta });
  };

  T.crossValidate = (peers, terms, tau, share, fallback) => {
    const fold = S.folds(peers.length, 10);
    const p = [];
    for (let f = 0; f < 10; f++) {
      const F = T.fit(peers.filter((_, i) => fold[i] !== f), terms, tau, share, fallback);
      peers.forEach((r, i) => fold[i] === f && (p[i] = F(r)));
    }
    const y = peers.map(T.label);
    return { brier: S.brier(p, y), auc: S.auc(p, y) };
  };

  T.select = (peers, fallback) => {
    const share = T.categoryShare(peers);
    const y = peers.map(T.label);
    const base = S.mean(y);
    const cv = (terms, tau) => T.crossValidate(peers, terms, tau, share, fallback);
    const tau = T.TAUS.reduce((a, t) => (cv(['clock'], t).brier < cv(['clock'], a).brier ? t : a));
    const table = [{ label: 'Base rate (no terms)', brier: S.brier(y.map(() => base), y), auc: 0.5, verdict: 'baseline' }];
    let kept = [];
    let best = table[0];
    for (const [key, label] of T.TERMS) {
      const r = Object.assign({ key, label }, cv(kept.concat([key]), tau));
      r.verdict = r.brier < best.brier && r.auc > best.auc ? 'kept' : key === 'placebo' ? 'rejected' : 'not kept';
      if (r.verdict === 'kept') (kept = kept.concat([key])), (best = r);
      table.push(r);
    }
    return { kept, tau, table, share, base, F: T.fit(peers, kept, tau, share, fallback), brier: best.brier, auc: best.auc, n: peers.length, tokened: y.filter(Boolean).length };
  };

  /** 12-month launch odds for a protocol that has run `years` with no token, kept within [2%, 90%]. */
  T.odds = (F, r, years) => {
    const now = F(r, years);
    return S.clamp((F(r, years + 1) - now) / Math.max(1e-9, 1 - now), 0.02, 0.9);
  };
})(globalThis.KILN);
