# 索引 PR（提交到 awesome-dsh-plugin）

**规则变了（2026-11-28 实测确认）**：两个 README 现在由脚本生成，**不要手工编辑 README**。
一个插件一个 YAML 文件，放在 `data/plugins/` 下，文件名 = 仓库地址推出的 slug。

- 文件名：`data/plugins/sharpenwei__dsh-stock-signal.yml`
- 分类：`market`（合法取值之一，与 `suifei/dsh-market-lens` 同节）
- PR 一次只加这一个文件（上限 3 条）

## 要新建的文件（复制即用，把 `sharpenwei` 换成你的 GitHub 用户名）

```yaml
url: https://github.com/yookee0323/dsh-stock-signal
name: sharpenwei/dsh-stock-signal
category: market
icon: https://raw.githubusercontent.com/yookee0323/dsh-stock-signal/main/docs/icon-180.png
description:
  en: "Technical buy and sell signals for A-share, Hong Kong and US tickers: MA, MACD, KDJ, BOLL, volume and divergence rules scored into one verdict, with an entry range, stop, targets and the ticker's own past hit rate, shown in a sidebar K-line board and available as one chat tool. Read-only delayed close data; it never places orders."
  zh: "A 股、港股、美股的买卖点分析：把均线、MACD、KDJ、BOLL、量价与背离规则打成一个结论，给出参考区间、止损、目标与该票历史胜率，配侧边栏 K 线看板和对话工具。只读延时收盘数据，不下单。"
```

要点（CI 会查 / 评审会看）：

- `description.en` 必填、单行、以句号结尾；**含 `: ` 必须加引号**（上面已加）。
- `name` 必须是 `owner/repo` 形状，`url` 必须是 `https://github.com/owner/repo`。
- `icon` 必须是 **GitHub 托管的位图**（png/jpg/webp）——用仓库里的 `docs/icon-180.png`（180×180，由 `icon.svg` 渲染），不要用 SVG。
- 不要写 `npm:` 字段（会被校验拒绝；npm 包与仓库的关联由 registry 自动匹配）。
- 描述只写功能、不写营销词，且必须与代码一致。

## PR 标题

```text
Add sharpenwei/dsh-stock-signal (market)
```

## PR 正文

```markdown
### What

Adds one entry file: `data/plugins/yookee0323__dsh-stock-signal.yml` (category `market`).

### What it does

Classic technical-indicator buy/sell scoring for A-shares, HK and US tickers,
shipped twice: a chat tool (`stock_signal({ symbol, period?, count? })`) and a
sidebar board (candlesticks + MA/BOLL + B/S markers, verdict card, entry zone,
stop, targets, recent signals and the ticker's own historical hit rate).

Read-only delayed public data from EastMoney. No trading, no Level-2, no account
access, no telemetry. Dependency-free host half (only `node:` builtins),
`dsh.bundle.patch` declared, `dsh.client.platform: web`.

### Checklist

- [x] `package.json` declares `dsh.bundle.patch` + `cordis.patch.yml` at the repo root
- [x] repo has real, working code (installed on a live profile; screenshots in `docs/`)
- [x] repo topic `dsh-plugin` added
- [x] repo is more than 1 day old
- [x] `description.en` is one line, ends with a period, matches the code
- [x] single entry file, category `market`
- [x] MIT license + `LICENSE` in repo

### How this differs from the stock plugins already listed

The catalog already has quote panels, screeners and market dashboards
(`dsh-market-lens`, `dsh-stock-bar`, `dsh-quotes`, `dsh-leekbox` and others) —
this one deliberately does not compete with them on live quotes. It answers a
different question: *for this one ticker, is this a buy, a sell, or wait, and
where exactly?*

- **One verdict per ticker, not a screen of many.** 12 rules (MA cross, MACD
  cross, KDJ extremes, BOLL re-entry, volume confirmation, MACD divergence)
  collapse into a single -10...+10 score with published thresholds; the same
  numbers are shown for A-shares, HK and US with the same code path.
- **An actionable plan, not just an indicator readout.** Every verdict carries a
  reference zone (capped at ±1.5xATR so it stays executable), an invalidation
  level, and targets picked from structure where possible.
- **The ticker's own record.** Hit rate, average and best/worst realised move for
  that ticker's past buy and sell signals, measured in the signal's direction and
  using only bars whose 10-bar horizon has closed.
- **Reasons can disagree with the verdict, on purpose.** A fresh opposing cross is
  surfaced as a `反向` / counter-signal instead of being averaged away, so the
  verdict and its reasons never contradict each other.

No order placement, no account binding, no key required: read-only delayed close
data from a public source.
```

## 提 PR 前自查

| 项 | 要求 | 本仓库状态 |
|---|---|---|
| `package.json` 有 `dsh.bundle` | `<repo>/package.json` | ✅ `{"bundle":{"patch":"./cordis.patch.yml"}}` |
| `cordis.patch.yml` 在仓库根 | 同目录 | ✅ |
| 真实可用的代码 | 非占位/纯 README | ✅ 已装进真实 profile 并实测 |
| 仓库满 1 天 | 自动检查（`MIN_AGE_DAYS = 1`） | ✅ 实测首提（仓库建好 28 分钟）CI 即 `success`；若被年龄门拦下，上游 `regate.yml` 每 6 小时重跑、24h 后自动变绿，**不用重提** |
| topic `dsh-plugin` | 自动检查 | ✅ 已加（另加 `dsh`/`stock`/`technical-analysis`） |
| 截图 | 推荐 | ✅ `screenshots.json` → `docs/screenshot-*.png` |
| 图标 | 可选，位图 | ✅ `docs/icon-180.png` |
