# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Vera-musee/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Vera-musee/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A radar for protocols that record no token yet: it reads a sealed DefiLlama snapshot, ranks
every pre-token protocol by implied launch value, and gives each one a concrete farm plan
with a budget and a horizon.

Implied value prices a protocol's TVL at the market-cap-to-TVL multiple that already-trading
peers in its category carry in the same snapshot, blended toward the global median when a
category has few traded peers, then adjusted for seven-day TVL growth, years tracked with no
token recorded, and chain breadth.

Run it:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Outputs `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` in the
output directory. The dashboard is static and renders offline; open `dashboard/index.html`
beside the generated `data.js`.

MIT licensed.
