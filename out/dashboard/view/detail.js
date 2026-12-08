// KILN view: one protocol in full. The value is rebuilt line by line from the snapshot's figures, both
// charts mark where the protocol sits, the farm plan is costed step by step, and the nearest traded
// peers show what tokens of its size are actually worth.
(function (K) {
  'use strict';
  const V = K.view;
  const el = V.el;
  const D = (V.detail = {});

  function waterfall(r, radar) {
    const p = r.p;
    const line = (a, b, c, cls) => el(`tr${cls ? `.${cls}` : ''}`, el('td', a), el('td.muted', b), el('td.r.num', c));
    const beta = radar.curve.beta;
    return el('table.fall',
      line('TVL in the snapshot', `DefiLlama, ${radar.snapshot.as_of}`, V.money(p.tvl_usd)),
      line('× momentum carry', `7-day ${V.pct(p.change_7d)} fading 20%/week over 12 weeks = ${radar.carryWeeks.toFixed(2)} weeks of growth`, V.x(r.carry)),
      line('= TVL at launch', '', V.money(r.tvlLaunch)),
      line('Value if it launches', `size curve: 10^(${beta[0].toFixed(3)} + ${beta[1].toFixed(3)} × log10 TVL)`, V.money(r.ifLaunch)),
      line('× 12-month launch odds', `token clock at ${V.years(r)} with no token${r.age === null ? ' (*no listing date: the median ranked age)' : ''}`, `${(r.odds * 100).toFixed(1)}%`),
      line('= Implied value', `P25–P75 ${V.money(r.band[0])}–${V.money(r.band[1])} · P10–P90 ${V.money(r.band80[0])}–${V.money(r.band80[1])}`, V.money(r.implied), 'total'),
    );
  }

  function plan(r, radar) {
    const f = r.farm;
    const a = radar.assumptions;
    return el('div.card',
      el('h3', `Farm plan · ${f.pb.kind} on ${K.farm.chainName(f.chain)}`),
      el('table.plan.fall', el('tbody',
        r.steps.map((s, i) => el('tr', el('td', i + 1), el('td', s.text), el('td', s.cost), el('td', s.time))),
        el('tr.total', el('td', ''), el('td', `Total: gas ${V.money(f.gas)} + carry ${V.money(f.carry)}; hands-on ${f.hours.toFixed(1)} h over ${a.weeks} weeks`), el('td', V.money(f.gas + f.carry)), el('td', `${Math.round(f.minutes)} min`)),
      )),
      el('p', V.verdict(f.verdict), ` Your share of the drop: ${V.money(a.deposit)} of ${V.money(r.tvlLaunch)} TVL at launch = ${(f.share * 1e6).toFixed(1)} per million · odds-weighted drop ${V.money(f.drop)} · net ${V.money(f.net)} · ${V.money(f.perHour)}/h against a $${a.farmWage}/h bar.`),
      el('p.muted', f.breakEven ? `Break-even deposit: ${V.money(f.breakEven)} (gas is fixed, the drop and the carry scale with the deposit).` : 'No deposit breaks even: the carry outruns the drop at any size.'),
    );
  }

  function peers(r, radar) {
    const near = radar.comps.slice().sort((a, b) => Math.abs(Math.log10(a.p.tvl_usd / r.tvlLaunch)) - Math.abs(Math.log10(b.p.tvl_usd / r.tvlLaunch))).slice(0, 5);
    return el('div.card', el('h3', 'Nearest traded peers by TVL'),
      el('table.fall', near.map((c) => el('tr', el('td', c.p.name, el('span.sub', `${c.p.category} · ${c.p.symbol ?? ''}`)), el('td.r.num', V.money(c.p.tvl_usd)), el('td.r.num', `cap ${V.money(c.p.mcap_usd)}`), el('td.r.num', `${(c.p.mcap_usd / c.p.tvl_usd).toFixed(2)}× TVL`)))),
      el('p.muted', `This protocol's value if launched is ${(r.ifLaunch / r.tvlLaunch).toFixed(3)}× its TVL at launch.`));
  }

  D.render = function render(root, radar, r, back) {
    const p = r.p;
    const head = el('div.dhead',
      el('div', el('button', { onclick: back }, '← Board'), el('h2', `#${r.rank} ${p.name}`, V.laneTag(r.lane)),
        el('div.muted', `${p.category ?? 'no category'} · ${p.chains.join(', ')} · tracked since ${p.listed_at ?? 'an unrecorded date'} · records no token (no CoinGecko id, no ticker) · rank range ${r.rankRange[0]}–${r.rankRange[1]} across ${K.radar.BOOT} refits`)),
      el('div', { style: 'text-align:right' }, el('div.muted', 'Implied value'), el('div.big', V.money(r.implied)), el('div.muted', `${V.money(r.ifLaunch)} if launched × ${Math.round(r.odds * 100)}% odds`)),
    );
    root.replaceChildren(head, el('div.detail',
      el('div', el('div.card', el('h3', 'How the implied value is built'), waterfall(r, radar)), plan(r, radar)),
      el('div',
        el('div.cols2', el('div.card', el('h3', 'On the size curve'), V.charts.sizeCurve(radar, r, 330, 240)), el('div.card', el('h3', 'On the token clock'), V.charts.clock(radar, r, 330, 240))),
        peers(r, radar)),
    ));
  };
})(globalThis.KILN);
