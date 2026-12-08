// KILN model, part 5 of 6: how to farm each protocol, in steps that each carry a dollar cost and a time.
// The playbook follows the category; gas follows the cheapest chain the protocol runs on; the payoff
// follows the implied value: an odds-weighted user drop shared pro rata by TVL at launch.
(function (K) {
  'use strict';
  const S = K.stats;
  const F = (K.farm = {});

  /** Stated assumptions; the page's sandbox changes them and every number follows. */
  F.DEFAULTS = { deposit: 5000, dropShare: 0.07, weeks: 12, tbill: 0.04, farmWage: 25 };

  /** USD per transaction at typical fees (stated, not observed); any chain not listed pays 0.25. */
  F.GAS = { Ethereum: 3, Bitcoin: 2, Tron: 1, Solana: 0.02, Sui: 0.02, Aptos: 0.02, Polygon: 0.03, Algorand: 0.01, Stellar: 0.01, Ripple: 0.01, Base: 0.1, Arbitrum: 0.1, Optimism: 0.1, Binance: 0.1, Avalanche: 0.08, Monad: 0.05, Ink: 0.1, Plasma: 0.05 };
  F.gas = (chain) => (chain in F.GAS ? F.GAS[chain] : 0.25);
  F.cheapestChain = (chains) => (chains.length ? chains.slice().sort((a, b) => F.gas(a) - F.gas(b) || (a < b ? -1 : 1))[0] : 'Ethereum');
  /** The deposit's asset: USDC, or the coin a chain's apps take. */
  F.ASSET = { Bitcoin: 'BTC', 'Babylon Genesis': 'BTC', BSquared: 'BTC', Mezo: 'BTC', Citrea: 'BTC', RSK: 'BTC', Stacks: 'sBTC', Bittensor: 'TAO', Qubic: 'QUBIC', Canton: 'CC', Proton: 'XPR' };
  F.asset = (chain) => F.ASSET[chain] || 'USDC';
  F.chainName = (chain) => ({ Binance: 'BNB Chain', Ripple: 'XRP Ledger' })[chain] || chain;

  /**
   * Playbooks by category: what you do, how many transactions, setup minutes and what the deposit earns
   * on its own (yield) while it waits, so the carry against a T-bill is charged honestly.
   */
  F.PLAYBOOKS = {
    vault: { act: 'Deposit USDC into its largest curated vault', tx: 2, setup: 25, yield: 0.04, kind: 'Vault deposit' },
    lending: { act: 'Supply USDC, then borrow 30% against it and re-supply once (loop 1x)', tx: 4, setup: 35, yield: 0.035, kind: 'Supply and borrow' },
    cdp: { act: 'Mint its stablecoin against collateral and stake the minted balance', tx: 3, setup: 35, yield: 0.03, kind: 'Mint and stake' },
    dex: { act: 'Add liquidity to its deepest stable or major pair pool', tx: 3, setup: 30, yield: 0.02, kind: 'Liquidity pool' },
    perps: { act: 'Post USDC margin and trade a hedged position weekly for volume', tx: 4, setup: 40, yield: 0, kind: 'Margin and volume' },
    rwa: { act: 'Pass its KYC/allowlist, then subscribe to its tokenised fund', tx: 2, setup: 60, yield: 0.04, kind: 'KYC and subscribe' },
    chain: { act: 'Bridge in and use its native apps (swap, lend) every week', tx: 6, setup: 45, yield: 0, kind: 'Use the chain' },
    pay: { act: 'Open a channel or account and send a payment through it every week', tx: 6, setup: 30, yield: 0, kind: 'Pay through it' },
    restake: { act: 'Swap into the asset its pool takes, stake it and delegate to an operator', tx: 3, setup: 40, yield: 0.01, kind: 'Restake' },
  };
  const BY_CATEGORY = {
    Lending: 'lending', 'Collateral Markets': 'lending', 'Leveraged Farming': 'lending',
    CDP: 'cdp', 'Stablecoin Wrapper': 'cdp',
    Dexs: 'dex', 'Liquidity Manager': 'dex', Farm: 'dex',
    Derivatives: 'perps', Options: 'perps', 'Prediction Market': 'perps',
    RWA: 'rwa', CeDeFi: 'rwa', 'RWA Lending': 'rwa',
    Chain: 'chain', Payments: 'pay', 'Anchor BTC': 'chain', 'Decentralized BTC': 'chain',
    Restaking: 'restake', 'Staking Pool': 'restake',
  };
  F.playbookOf = (category) => F.PLAYBOOKS[BY_CATEGORY[category] || 'vault'];

  const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const usd = (v) => (v < 0 ? '-' : '') + (Math.abs(v) >= 100 ? `$${commas(Math.round(Math.abs(v)))}` : `$${Math.abs(v).toFixed(2)}`);

  /** The plan's economics for one ranked row under assumptions `a`. */
  F.economics = function economics(row, a) {
    const pb = F.playbookOf(row.p.category);
    const chain = F.cheapestChain(row.p.chains);
    const gasTx = F.gas(chain);
    const bridge = chain === 'Ethereum' ? 0 : 1 + gasTx;
    const gas = bridge + gasTx * (pb.tx + 1);
    const carry = a.deposit * Math.max(0, a.tbill - pb.yield) * (a.weeks / 52);
    const share = a.deposit / (row.tvlLaunch + a.deposit);
    const drop = row.implied * a.dropShare * share;
    const minutes = 10 + pb.setup + 10 * a.weeks + 10;
    const hours = minutes / 60;
    const net = drop - gas - carry;
    const perHour = net / hours;
    const edge = (row.implied * a.dropShare) / row.tvlLaunch - Math.max(0, a.tbill - pb.yield) * (a.weeks / 52);
    const breakEven = edge > 0 ? gas / edge : null;
    const verdict = net > 0 && perHour >= a.farmWage ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
    return { pb, chain, gasTx, bridge, gas, carry, share, drop, minutes, hours, net, perHour, breakEven, verdict };
  };

  /** The plan as steps: each says what to do, what it costs and how long it takes. */
  F.steps = function steps(row, a, e) {
    const p = row.p;
    const others = p.chains.length > 1 ? `, the cheapest of its ${p.chains.length} chains` : '';
    const on = F.chainName(e.chain);
    return [
      { text: `Fund: hold ${usd(a.deposit)} of ${F.asset(e.chain)} on ${on}${others}${e.bridge ? '; bridge in if it sits elsewhere' : ''}.`, cost: e.bridge ? usd(e.bridge) : '$0', time: '10 min' },
      { text: `Verify: open ${p.name} from its DefiLlama page (defillama.com/protocol/${p.slug}) and match its contract or deposit address on the ${on} explorer before signing.`, cost: '$0', time: '10 min' },
      { text: `${e.pb.kind}: ${e.pb.act.replace('USDC', F.asset(e.chain))} on ${on}: ${e.pb.tx} transactions.`, cost: usd(e.gasTx * e.pb.tx), time: `${e.pb.setup} min` },
      { text: `Hold ${a.weeks} weeks and log its points or position once a week; carry against a ${(a.tbill * 100).toFixed(0)}% T-bill.`, cost: usd(e.carry), time: `${a.weeks * 10} min` },
      { text: `Exit at launch or week ${a.weeks}: 1 transaction. Odds-weighted drop at a ${(a.dropShare * 100).toFixed(0)}% user share: ${usd(e.drop)}; net ${usd(e.net)}, ${usd(e.perHour)}/h: ${e.verdict}.`, cost: usd(e.gasTx), time: '10 min' },
    ];
  };

  /** The board.json form of a step: one line with its cost and time. */
  F.stepLine = (s) => `${s.text} Cost ${s.cost}; time ${s.time}.`;
  F.usd = usd;
  F.clamp = S.clamp;
})(globalThis.KILN);
