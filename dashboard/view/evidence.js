// KILN view: the model's held-out tests and the ledger of all protocols, each in exactly one lane.
(function (K) {
  'use strict';
  const V = K.view;
  const el = V.el;
  const E = (V.evidence = {});
  const VERDICT = { kept: 'kept', 'not kept': 'notkept', rejected: 'rejected', baseline: 'muted' };
  E.LANE_COLOR = { watchlist: '#c2410c', offlist: '#2b5f8a', early: '#0d6b63', comp: '#a86a10', traded: '#cbbfae', aside: '#7a6f63' };
  E.ORDER = ['watchlist', 'offlist', 'early', 'comp', 'traded', 'aside'];
  /** Every snapshot protocol as one bar, each lane's width its share: the cover and the ledger draw the same one. */
  E.ledgerBar = (radar) => el('div.ledger-bar', E.ORDER.map((l) => el('span', { style: `width:${(100 * (radar.lanes[l] || 0)) / radar.all.length}%;background:${E.LANE_COLOR[l]}`, title: l })));

  const termTable = (head, rows, cells) => el('table.fall', el('tr', head.map((h) => el('th', h))), rows.map((t) => el('tr', el('td', t.label), cells(t).map((c) => el('td.r.num', c)), el(`td.${VERDICT[t.verdict]}`, t.verdict))));

  E.renderModel = function renderModel(root, radar) {
    const cs = radar.curveSel;
    const c = radar.clock;
    const b = radar.bands;
    root.replaceChildren(
      el('div.cols3',
        el('div.card', el('h3', 'Value if launched: terms, in order'), termTable(['Term', 'LOO miss', 'Walk-fwd', ''], cs.table, (t) => [V.x(t.loo), V.x(t.wf)]),
          el('p.muted', `Fitted on ${radar.comps.length} traded tokens by Huber regression of log cap on log TVL. A term stays only if it lowers both median held-out misses; the placebo must fail.`)),
        el('div.card', el('h3', 'Launch odds: terms, in order'), termTable(['Term', 'Brier', 'AUC', ''], c.table, (t) => [t.brier.toFixed(3), t.auc.toFixed(3)]),
          el('p.muted', `Logistic fit on ${c.n} peers with a listing date (${c.tokened} record a token), 10-fold held out. Clock g(t) = 1 − e^(−t/${c.tau}); tau picked by held-out Brier.`)),
        el('div.card', el('h3', 'Do the printed ranges hold?'),
          el('table.fall', el('tr', el('th', 'Band'), el('th', 'Stated'), el('th', 'Held walk-forward')),
            el('tr', el('td', 'P25–P75'), el('td.num', '50%'), el('td.num', `${Math.round(b.held50 * 100)}%`)),
            el('tr', el('td', 'P10–P90'), el('td.num', '80%'), el('td.num', `${Math.round(b.held80 * 100)}%`))),
          el('p.muted', `Bands are the kept curve's own leave-one-out misses: ×${(10 ** -b.p25).toFixed(2)} down to ×${(10 ** b.p75).toFixed(2)} up for P25–P75. Rank ranges come from ${K.radar.BOOT} refits of both models on resampled peers.`),
          el('p', `Median miss ${V.x(cs.loo)} held out vs ${V.x(cs.flatLoo)} for a flat multiple: the curve is a measured improvement, and its width is printed on every row.`)),
      ),
      el('div.cols2',
        el('div.card', el('h3', 'Size curve on all traded peers'), V.charts.sizeCurve(radar, null, 640, 360)),
        el('div.card', el('h3', 'Token clock for a mid-board protocol'), V.charts.clock(radar, null, 640, 360))),
      el('div.card', el('h3', 'Farm cost assumptions (stated, editable in the board sandbox)'),
        el('p', `Gas per transaction: ${Object.entries(K.farm.GAS).map(([k, v]) => `${k} $${v}`).join(' · ')} · any other chain $0.25. Bridging off Ethereum: $1 + one transaction.`),
        el('p', Object.values(K.farm.PLAYBOOKS).map((p) => `${p.kind}: ${p.tx} tx, ${p.setup} min setup, earns ${(p.yield * 100).toFixed(1)}%`).join(' · ')),
        el('p.muted', 'Hands-on time = 10 min fund + 10 min verify + setup + 10 min a week + 10 min exit. Carry = deposit × (T-bill − what the deposit earns) × weeks/52.')),
    );
  };

  E.renderLedger = function renderLedger(root, radar) {
    const total = radar.all.length;
    const order = E.ORDER;
    const bar = E.ledgerBar(radar);
    const legend = el('div.legend', order.map((l) => el('span', V.html('i', ''), `${K.universe.LANE_LABEL[l]}: ${radar.lanes[l] || 0}`)));
    legend.querySelectorAll('i').forEach((n, i) => (n.style.background = E.LANE_COLOR[order[i]]));
    const listOf = (lane, n) => radar.all.filter((r) => r.lane === lane).sort((a, b) => (b.p.mcap_usd || b.p.tvl_usd) - (a.p.mcap_usd || a.p.tvl_usd)).slice(0, n);
    root.replaceChildren(
      el('div.card', el('h3', `Every one of ${total} protocols, in exactly one lane`), bar, legend,
        el('p.muted', 'Ranked lanes record no token. Traded tokens are kept off the board and priced by the market; set-aside rows record no token but wrap, stake or bridge one that trades, or are an exchange\'s book.')),
      el('div.cols2',
        el('div.card', el('h3', 'Tokens that trade: the priced comparables'), el('table.fall', listOf('comp', 18).map((r) => el('tr', el('td', r.p.name, el('span.sub', `${r.p.category} · ${r.p.symbol}`)), el('td.r.num', V.money(r.p.tvl_usd)), el('td.r.num', `cap ${V.money(r.p.mcap_usd)}`))))),
        el('div.card', el('h3', 'Set aside, with the reason'), el('table.fall', listOf('aside', 18).map((r) => el('tr', el('td', r.p.name), el('td.muted', r.reason), el('td.r.num', V.money(r.p.tvl_usd))))))),
    );
  };
})(globalThis.KILN);
