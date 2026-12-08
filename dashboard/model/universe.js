// KILN model, part 2 of 6: where every one of the snapshot's protocols goes, each for one stated reason.
// Nothing here names a protocol: the lanes follow from the ten snapshot fields and the house watchlist.
(function (K) {
  'use strict';
  const U = (K.universe = {});

  /** Products of a token that already trades: wrapping, staking, bridging or an exchange's own book. */
  U.SET_ASIDE_CATEGORIES = ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'];
  const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  const WRAPPED = /\b(wrapped|staked|staking)\b/i;
  const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

  /** DefiLlama records a token when it gives a CoinGecko id or a ticker. */
  U.recordsToken = (p) => p.gecko_id !== null || p.symbol !== null;

  /** Why a token-less protocol is set aside, or null when it is a radar subject. */
  U.setAsideReason = function setAsideReason(p) {
    if (U.SET_ASIDE_CATEGORIES.includes(p.category)) return `category ${p.category}`;
    if (VERSIONED.test(p.name)) return 'a versioned product';
    if (WRAPPED.test(p.name)) return 'a wrapped or staked product';
    if (EXCHANGE.test(p.name)) return "an exchange's product";
    return null;
  };

  /** Whole days DefiLlama has tracked the protocol by the snapshot's date; null when unrecorded. */
  U.ageDays = function ageDays(asOf, listedAt) {
    if (!listedAt) return null;
    const d = (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`)) / 86400000;
    return Number.isFinite(d) ? Math.max(0, Math.floor(d)) : null;
  };

  /**
   * One lane per protocol:
   *   watchlist - records no token, on the house list (all ranked)
   *   offlist   - records no token, at or above the floor, kept off the house list by DefiLlama's parent record
   *   early     - records no token, below the floor: the early rows the radar exists to find
   *   comp      - a token trades with a market cap: the priced comparables the size curve is fitted on
   *   traded    - a token is recorded but is no comparable: no market cap, or a bridge, staking or exchange token
   *   aside     - records no token but is a product of one that trades (bridge, staking, exchange, versioned)
   */
  U.classify = function classify(snapshot) {
    const watch = new Set(snapshot.watchlist);
    return snapshot.protocols.map((p) => {
      const age = U.ageDays(snapshot.as_of, p.listed_at);
      let lane;
      let reason = null;
      if (watch.has(p.slug)) lane = 'watchlist';
      else if (U.recordsToken(p)) {
        const priced = p.mcap_usd !== null && p.mcap_usd > 0;
        lane = priced && !U.SET_ASIDE_CATEGORIES.includes(p.category) ? 'comp' : 'traded';
        if (lane === 'traded') reason = priced ? `category ${p.category}` : 'no market cap recorded';
      }
      else if ((reason = U.setAsideReason(p)) !== null) lane = 'aside';
      else lane = p.tvl_usd >= snapshot.floor_usd ? 'offlist' : 'early';
      return { p, age, lane, reason };
    });
  };

  U.RANKED_LANES = ['watchlist', 'offlist', 'early'];
  U.LANE_LABEL = {
    watchlist: 'Ranked: on the watchlist',
    offlist: 'Ranked: off-list, above the floor',
    early: 'Ranked: early, below the floor',
    comp: 'Token trades: a priced comparable',
    traded: 'Token recorded, not a comparable',
    aside: 'Set aside: a product of a traded token',
  };
})(globalThis.KILN || (globalThis.KILN = {}));
