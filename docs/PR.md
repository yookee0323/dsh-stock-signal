# 索引 PR 模板（复制到 GitHub）

仓库：<https://github.com/awesome-dsh-plugin/awesome-dsh-plugin>

## PR 标题

```text
Add dsh-stock-signal (market)
```

## PR 正文

```markdown
### What

Adds `dsh-stock-signal` to the **market** section.

- npm: `dsh-stock-signal@0.1.0`
- repo: https://github.com/<user>/dsh-stock-signal
- category: `market`

### What it does

Classic technical-indicator buy/sell scoring for A-shares, HK and US tickers,
shipped twice: a chat tool (`stock_signal({ symbol, period?, count? })`) and a
sidebar board (candlesticks + MA/BOLL + B/S markers, verdict card, entry zone,
stop, targets, recent signals and the ticker's own historical hit rate).

Read-only delayed public data from EastMoney. No trading, no Level-2, no account
access, no telemetry. Single dependency-free bundle (host half only imports
`node:` builtins), `dsh.bundle.patch` declared, `dsh.client.platform: web`.

### Checklist

- [x] `package.json` declares `dsh.bundle.patch`
- [x] `icon` is an in-package SVG (695 B)
- [x] `files` covers every runtime file; no runtime dependencies
- [x] MIT license, LICENSE in repo
- [x] `engines.dsh >= 0.2.0`, `engines.node >= 20`
- [x] installed on a real profile and exercised (tool + panel screenshots in `docs/`)
- [x] repo topic `dsh-plugin`
- [x] one entry per PR
```

## README.md 里加的一行（market 节，按字母序）

```markdown
- [dsh-stock-signal](https://github.com/<user>/dsh-stock-signal) - Stock buy/sell signals: MA/MACD/KDJ/BOLL/volume/divergence scoring for A-shares, HK and US, as a chat tool plus a sidebar board with candlesticks, entry zone, stop, targets and the ticker's historical hit rate (read-only delayed data, no trading).
```

## README.zh.md 里加的一行

```markdown
- [dsh-stock-signal](https://github.com/<user>/dsh-stock-signal) - 买卖点：用 MA/MACD/KDJ/BOLL/量价/背离给 A 股、港股、美股打分的买卖点工具与侧边栏看板，带 K 线、参考区间/止损/目标与该票历史信号胜率（只读延时数据，不下单）。
```
