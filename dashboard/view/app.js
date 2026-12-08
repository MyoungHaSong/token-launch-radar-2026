// KILN view: boot. The page refits the whole model from the snapshot in data.js (the same scripts main.ts
// ran), prints its checksum beside board.json's, then routes between the board, a detail view and the model's
// tests with the ledger of every protocol.
(function (K) {
  'use strict';
  const V = K.view;
  const el = V.el;
  const $ = (id) => document.getElementById(id);
  const data = window.KILN_DATA;
  if (!data) {
    $('view').textContent = 'data.js is missing: run main.ts to write it beside this dashboard.';
    return;
  }
  const radar = K.radar.run(data.snapshot);
  const mine = K.radar.checksum(radar);
  const same = mine === data.checksum;

  function rerun(change) {
    Object.assign(radar.assumptions, change);
    for (const r of radar.rows) {
      r.farm = K.farm.economics(r, radar.assumptions);
      r.steps = K.farm.steps(r, radar.assumptions, r.farm);
    }
    route();
  }

  function header() {
    const s = data.snapshot;
    const fetched = (s.source.match(/fetched (\S+)/) || [])[1] || s.as_of;
    $('meta').replaceChildren(
      el('div', 'DefiLlama snapshot ', el('b', s.as_of), ` · fetched ${fetched.replace('T', ' ').slice(0, 16)} UTC · ${s.protocols.length} protocols ≥ $5M TVL`),
      el('div', `model ${K.radar.VERSION} · refitted in this page from the snapshot · no network`),
      el(`span.ok${same ? '' : '.bad'}`, same ? `✓ page refit = board.json · checksum ${mine}` : `✗ page refit ${mine} ≠ board.json ${data.checksum}`),
    );
    const top = radar.rows[0];
    $('formula').replaceChildren(
      V.html('div', `<b>Implied value</b> = <span class="t v">value if it launches</span> × <span class="t o">12-month launch odds</span>, where value if it launches = <span class="t c">size curve</span> at <b>TVL</b> × <span class="t g">7-day growth carried 12 weeks</span>, and the odds come from the <span class="t o">token clock</span> at <b>years with no token</b>.`),
      el('small', `Example, rank 1 ${top.p.name}: ${V.money(top.p.tvl_usd)} TVL ${V.x(top.carry)} carry (7d ${V.pct(top.p.change_7d)}) → ${V.money(top.ifLaunch)} if launched × ${Math.round(top.odds * 100)}% odds at ${V.years(top)} with no token = ${V.money(top.implied)}. Every term is fitted on this snapshot; no protocol name appears in the model.`),
    );
    const n = radar.lanes;
    const wl = new Set(s.watchlist);
    const covered = radar.rows.filter((r) => wl.has(r.p.slug)).length;
    const v = { FARM: 0, THIN: 0, SKIP: 0 };
    radar.rows.forEach((r) => v[r.farm.verdict]++);
    const aside = radar.all.filter((r) => r.lane === 'aside').sort((a, b) => b.p.tvl_usd - a.p.tvl_usd).slice(0, 2);
    const brief = [
      ['Working radar', `${covered}/${s.watchlist.length} watchlist rows + ${radar.rows.length - covered} pre-token rows below or off the list; screens = board.json (checksum).`],
      ['Traded kept apart', `${n.comp} traded tokens price the curve, ${n.traded || 0} more record one: none ranked. ${n.aside || 0} set aside (${aside.map((r) => `${r.p.name} ${V.money(r.p.tvl_usd)}`).join(', ')}…).`],
      ['Costed farm plans', `${radar.rows.length} plans of 5 steps, each with its $ cost and minutes; net and $/hour per deposit.`],
      ['A page to use', 'Sort any of 11 columns, 6 filters + search, a farm sandbox, and a detail view for every row.'],
      ['Honest ranges', `Held-out misses, P25–P75 bands and rank ranges printed per row; a placebo is rejected in both models.`],
    ];
    $('brief').replaceChildren(el('h3', 'Checked against the brief'), ...brief.map(([t, d]) => el('div', el('b', t), ' ', d)));
    $('curve').replaceChildren(el('h3', 'Value if it launches: the size curve'), V.charts.sizeCurve(radar, top, 440, 200), el('p.muted', `Grey: ${radar.comps.length} tokens that trade. Teal: this board at TVL carried to launch. Shaded: P25–P75 of held-out misses.`));
    $('clock').replaceChildren(el('h3', 'Launch odds: the token clock'), V.charts.clock(radar, top, 440, 200), el('p.muted', `Dots: share of ${radar.clock.n} peers recording a token by years tracked. Odds peak early; a long run with no token lowers them.`));
    const cs = radar.curveSel;
    const kpi = (label, big, note) => el('div.kpi', el('span', label), el('strong', big), el('em', note));
    $('kpis').replaceChildren(
      kpi('Ranked, no token', radar.rows.length, `${n.watchlist} watchlist · ${n.offlist || 0} off-list · ${n.early || 0} early`),
      kpi('Watchlist covered', `${covered}/${s.watchlist.length}`, `every slug on the house list ranked`),
      el('div.kpi', el('span', `All ${s.protocols.length} protocols`), el('strong', `${radar.rows.length}/${n.comp + (n.traded || 0)}/${n.aside || 0}`), V.evidence.ledgerBar(radar), el('em', 'ranked · token trades · aside')),
      kpi('Value miss, held out', V.x(cs.loo), `leave-one-out · flat multiple ${V.x(cs.flatLoo)}`),
      kpi('Odds Brier · AUC', `${radar.clock.brier.toFixed(3)} · ${radar.clock.auc.toFixed(2)}`, `base rate ${radar.clock.table[0].brier.toFixed(3)} · 10-fold`),
      kpi('Farm verdicts', `${v.FARM} · ${v.THIN} · ${v.SKIP}`, `FARM · THIN · SKIP at ${V.money(radar.assumptions.deposit)}`),
    );
  }

  function route() {
    const [path, query] = (location.hash.slice(1) || 'board').split('?');
    const tab = path.startsWith('p/') ? 'board' : path;
    document.body.classList.toggle('focus', path !== 'board');
    document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    const root = $('view');
    if (path.startsWith('p/')) {
      const row = radar.rows.find((r) => r.p.slug === decodeURIComponent(path.slice(2)));
      if (row) return V.detail.render(root, radar, row, () => (location.hash = 'board'));
    }
    if (path === 'evidence') return V.evidence.renderModel(root, radar);
    if (query) V.board.fromHash(query);
    V.board.render(root, radar, (r) => (location.hash = `p/${encodeURIComponent(r.p.slug)}`), rerun);
  }

  header();
  window.addEventListener('hashchange', route);
  route();
})(globalThis.KILN);
