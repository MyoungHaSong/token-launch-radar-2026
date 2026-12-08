// KILN view: the ranked board. Every column sorts, six filters and a search narrow it, and the farm
// sandbox (deposit, drop share) re-prices every plan in place. Click a row for its detail view.
(function (K) {
  'use strict';
  const V = K.view;
  const el = V.el;
  const B = (V.board = {});
  const col = (key, label, get, asc) => ({ key, label, get, asc });
  B.COLUMNS = [
    col('rank', '# · range', (r) => r.rank, true),
    col('name', 'Protocol', (r) => r.p.name.toLowerCase(), true),
    col('tvl', 'TVL', (r) => r.p.tvl_usd),
    col('g7', '7d', (r) => r.p.change_7d ?? -1e9),
    col('age', 'No token for', (r) => r.years),
    col('odds', 'Odds 12 mo', (r) => r.odds),
    col('ifl', 'If it launches', (r) => r.ifLaunch),
    col('implied', 'Implied value · P25–P75', (r) => r.implied),
    col('net', 'Farm · net', (r) => r.farm.net),
    col('hour', 'Net / hour', (r) => r.farm.perHour),
    col('cost', 'Plan cost · time', (r) => r.farm.gas + r.farm.carry),
  ];
  const RESET = { q: '', lane: 'all', cat: '', chain: '', verdict: 'any', minTvl: 0, sort: 'rank', asc: true };
  B.state = Object.assign({}, RESET);

  /** Restore filters from the address (#board?lane=early&sort=hour&asc=0), so any view can be linked. */
  B.fromHash = (query) => {
    for (const [k, v] of new URLSearchParams(query)) if (k in RESET) B.state[k] = k === 'minTvl' ? Number(v) : k === 'asc' ? v === '1' : v;
  };

  B.filtered = function filtered(rows) {
    const s = B.state;
    const q = s.q.trim().toLowerCase();
    const c = B.COLUMNS.find((x) => x.key === s.sort) || B.COLUMNS[0];
    return rows
      .filter((r) => (s.lane === 'all' || r.lane === s.lane) && (!s.cat || r.p.category === s.cat) && (!s.chain || r.p.chains.includes(s.chain)))
      .filter((r) => (s.verdict === 'any' || r.farm.verdict === s.verdict) && r.p.tvl_usd >= s.minTvl)
      .filter((r) => !q || `${r.p.name} ${r.p.slug} ${r.p.category} ${r.p.chains.join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => ((x, y) => (x < y ? -1 : x > y ? 1 : a.rank - b.rank))(c.get(a), c.get(b)) * (s.asc ? 1 : -1));
  };

  const chips = (opts, cur, set) => el('div.chips', opts.map(([v, t]) => el(`button${v === cur ? '.on' : ''}`, { onclick: () => set(v) }, t)));
  function select(opts, cur, set, all) {
    const n = el('select', { onchange: (e) => set(e.target.value) }, el('option', { value: '' }, all), opts.map((o) => el('option', { value: o }, o)));
    n.value = cur;
    return n;
  }

  const row = (r, open) => el('tr', { onclick: () => open(r) },
    el('td', el('span.rk', r.rank), el('span.sub', `${r.rankRange[0]}–${r.rankRange[1]}`)),
    el('td', el('span.pname', r.p.name), V.laneTag(r.lane), el('span.sub', `${r.p.category ?? 'no category'} · ${r.p.chains.slice(0, 2).join(', ')}${r.p.chains.length > 2 ? ` +${r.p.chains.length - 2}` : ''}`)),
    el('td.r.num', V.money(r.p.tvl_usd)),
    el('td.r.num', V.growth(r.p.change_7d)),
    el('td.r.num', V.years(r)),
    el('td.num', V.oddsBar(r.odds)),
    el('td.r.num', V.money(r.ifLaunch)),
    el('td.r', el('span.implied', V.money(r.implied)), el('span.band', `${V.money(r.band[0])}–${V.money(r.band[1])}`)),
    el('td', V.verdict(r.farm.verdict), ' ', el('span.num', V.money(r.farm.net))),
    el('td.r.num', `${V.money(r.farm.perHour)}/h`),
    el('td.r.num', `${V.money(r.farm.gas + r.farm.carry)} · ${r.farm.hours.toFixed(1)}h`));

  /** Render into `root`; `rerun` re-prices the farm plans when the sandbox changes. */
  B.render = function render(root, radar, open, rerun) {
    const s = B.state;
    const redraw = () => B.render(root, radar, open, rerun);
    const set = (k) => (v) => redraw((s[k] = v));
    const a = radar.assumptions;
    const rows = B.filtered(radar.rows);
    const cats = [...new Set(radar.rows.map((r) => r.p.category).filter(Boolean))].sort();
    const chains = [...new Set(radar.rows.flatMap((r) => r.p.chains))].sort();
    const active = [s.lane !== 'all' && `lane: ${s.lane}`, s.cat && `category: ${s.cat}`, s.chain && `chain: ${s.chain}`, s.verdict !== 'any' && `verdict: ${s.verdict}`, s.minTvl && `TVL ≥ ${V.money(s.minTvl)}`, s.q && `search: "${s.q}"`].filter(Boolean);
    const search = el('input', { type: 'search', placeholder: 'name, slug, category, chain', value: s.q, oninput: (e) => set('q')(e.target.value) });
    const sorted = B.COLUMNS.find((c) => c.key === s.sort);
    root.replaceChildren(
      el('div.controls',
        el('label', 'Search', search),
        el('label', 'Lane', chips([['all', 'All'], ['watchlist', 'Watchlist'], ['offlist', 'Off-list'], ['early', 'Early']], s.lane, set('lane'))),
        el('label', 'Category', select(cats, s.cat, set('cat'), 'All categories')),
        el('label', 'Chain', select(chains, s.chain, set('chain'), 'All chains')),
        el('label', 'Farm verdict', chips([['any', 'Any'], ['FARM', 'FARM'], ['THIN', 'THIN'], ['SKIP', 'SKIP']], s.verdict, set('verdict'))),
        el('label', 'Min TVL', chips([[0, 'Any'], [1e7, '$10M'], [5e7, '$50M'], [2.5e8, '$250M']], s.minTvl, set('minTvl'))),
        el('label', 'Deposit', chips([[1000, '$1k'], [5000, '$5k'], [25000, '$25k']], a.deposit, (v) => rerun({ deposit: v }))),
        el('label', 'Drop to users', chips([[0.05, '5%'], [0.07, '7%'], [0.1, '10%']], a.dropShare, (v) => rerun({ dropShare: v }))),
        el('button', { onclick: () => redraw(Object.assign(s, RESET)) }, 'Reset')),
      el('div.status',
        el('span', el('b', `${rows.length} of ${radar.rows.length} rows`), ` · sorted by ${sorted.label.toLowerCase()} ${s.asc ? '↑' : '↓'}`, active.map((t) => el('span.active-filter', t))),
        el('span', `farm sandbox: ${V.money(a.deposit)} for ${a.weeks} weeks, ${Math.round(a.dropShare * 100)}% of launch value to users, ${a.tbill * 100}% T-bill carry · click a row for its detail`)),
      el('table', el('thead', el('tr', B.COLUMNS.map((c, i) => el(`th${i > 1 ? '.r' : ''}${c.key === s.sort ? `.sorted${s.asc ? '.asc' : ''}` : ''}`, {
        onclick: () => redraw((s.asc = s.sort === c.key ? !s.asc : !!c.asc), (s.sort = c.key)),
      }, c.label)))), el('tbody', rows.map((r) => row(r, open)))));
    if (s.q) search.focus();
  };
})(globalThis.KILN);
