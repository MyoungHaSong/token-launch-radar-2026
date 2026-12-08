# token-launch-radar-2026

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/MyoungHaSong/token-launch-radar-2026/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/MyoungHaSong/token-launch-radar-2026/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

KILN token radar: ranks DeFi protocols that record no token by an implied token value
(TVL × a cap/TVL size curve fitted on traded peers × a token clock from years tracked,
TVL and seven-day growth), with a costed farm plan per protocol, a detail view, filters
and a ledger of all 758 protocols in the snapshot. The page is static and renders with no network.

`main.ts` reads `/input/snapshot.json` and writes `board.json`, `data.js`, `dashboard/`,
`screenshots/` and `dossier.json` to the output directory. `out/` holds the output of a run
on the kit's snapshot.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
