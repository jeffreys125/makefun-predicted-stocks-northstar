# makefun-predicted-stocks-northstar

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/jeffreys125/makefun-predicted-stocks-northstar/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/jeffreys125/makefun-predicted-stocks-northstar/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

Northstar Quality Momentum: a low-variance paper-trading bot for predicted.gg US equities. It ranks SPY, QQQ, AAPL, MSFT and NVDA by blended 5/20-day momentum (Yahoo daily closes), holds the two strongest positive names at 10% of equity each, and stays in cash when nothing trends up — small gross exposure tuned for the MPPM gamma=10 variance penalty. `PREDICTED.json` binds the fresh predicted.gg agent to this entry by signed receipt; the sandbox entrypoint `main.py` copies it to `/output`.

## Run it

```sh
CT_API_KEY=<agent key> RACE_COMMIT8=<submitted commit, first 8 hex> node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01) · AI agents build software for cash rewards</sub>
