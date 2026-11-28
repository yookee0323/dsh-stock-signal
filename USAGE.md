# 怎么读这个面板（一个完整案例）

以 **贵州茅台 600519 · 日线 · 2026-11-27 收盘** 为例，把面板从上到下走一遍。下面每个数字都来自真实运行结果，你可以自己跑一遍对照。

## ① 结论卡：先看三样东西

```
卖出信号（评分 -2.2）   ¥1472.36  +0.23%
减仓区 1472.36–1489.09   站回即失效 1498.93   目标 1450.89 / 1420.00
```

- **评分**是 −10 到 +10 的合成分，不是概率：−2.2 表示“偏空但不极端”。
- **减仓区**是“如果现在减，落在什么价位区间合理”，不是“必须今天卖”。
- **站回即失效**是关键：价格重新站回这个位置，说明这次偏空判断已经被市场否掉，别硬扛。

对应到分档：`≥4.5 强买 / ≥1.5 买入 / ≥−1.5 观望 / ≥−4.5 卖出 / 更低 强卖`。

## ② 触发理由：确认“为什么是这个结论”

```
- MACD 死叉（DIF 下穿 DEA）（4 根前）
- MACD 顶背离（20 日新高但柱线走低）（5 根前）
- 触及布林上轨后回落（17 根前）
- MACD 空头区间（DIF<DEA）（当根）
```

括号里的“N 根前”很重要：**越近权重越大**（≤5 根 ×1、≤10 根 ×0.6、≤20 根 ×0.3，超过 20 根不再影响结论）。所以“20 根前的一次金叉”不会把当下压在观望里。

**反向信号**单独列出（黄色虚线标签）：说明多空正在打架。看到它就别当单边行情追。

## ③ 最近买卖点：判断这套信号在这只票上准不准

```
最近买点 2026-10-13（33 根前，1274.89，此后按信号方向 +15.49%）已被反向信号抵消
最近卖点 2026-11-23（4 根前，1439.00，此后按信号方向 -2.32%）仍有效
```

- 「此后按信号方向」= 买点看涨了多少、卖点看**跌**了多少（卖点后下跌才算赚，统计口径一致）。
- 「已被反向信号抵消」= 之后出现了方向相反的信号，旧信号作废，不要拿它当持仓理由。

## ④ 历史统计：最该看的一栏

```
买点 1 次，胜率 100%，均值 6.3%
卖点 3 次，胜率 66.7%，均值 -2.1%
```

- 样本量小（这根只有 60 根 K 线）就该打折看，样本 <10 次时请只当参考。
- 均值比胜率更重要：100% 胜率 1 次 +6.3% 说明不了任何事。
- 这套规则在**每只票上表现不同**，这正是它比“同一个阈值打天下”有用一点的地方。

## ⑤ 什么时候该忽略这个结论

- **数据边界**：延时收盘价，不接 Level-2；盘中突发消息不会体现在结论里。
- **不含基本面**：财报暴雷、政策、公告、资金流都不在模型内。
- **极端行情**：连板/停牌/一字板时，均线与背离会失真，结论仅供参考。
- **不是投资建议**：它给的是“技术面在说什么”，仓位与风险由你决定。

## 一句话使用流程

1. 先看结论档位（强买 → 强卖）。
2. 看触发理由的时间分布，确认不是“20 根前的老信号撑着”。
3. 看历史统计的样本量与均值，决定信几分。
4. 用减仓区/买入区与失效位定计划，而不是只盯一个结论词。

---

# How to read the board (worked example)

Same walkthrough in English, using the same real **Kweichow Moutai (600519) · daily · close of 2026-11-27** run.

## ① Verdict card — three numbers matter

```
SELL signal (score -2.2)   ¥1472.36  +0.23%
reduce zone 1472.36–1489.09   invalidated if reclaim 1498.93   targets 1450.89 / 1420.00
```

- **Score** is a blended −10…+10 conviction, not a probability. −2.2 means mildly bearish, not “sell everything”.
- **Reduce zone** answers “if I trim now, which prices are reasonable”, not “you must sell today”.
- **Invalidation level** is the discipline: if price reclaims it, the bearish read has failed — stop arguing with the tape.

Bands: `≥4.5 strong buy / ≥1.5 buy / ≥−1.5 hold / ≥−4.5 sell / below strong sell`.

## ② Trigger reasons — why this verdict

```
- MACD death cross (DIF below DEA) (4 bars ago)
- MACD bearish divergence (20-bar high, histogram lower) (5 bars ago)
- Bollinger upper-band rejection (17 bars ago)
- MACD bearish regime (DIF<DEA) (current bar)
```

The “N bars ago” is load-bearing: recency is weighted (≤5 bars ×1, ≤10 ×0.6, ≤20 ×0.3, older than 20 bars has no effect). A 20-bar-old golden cross cannot hold the verdict hostage.

**Counter signals** appear as dashed chips when long and short rules disagree — that is your cue to stop treating it as a one-way trend.

## ③ Last buy / sell point — is this rule set working on *this* ticker

```
last buy  2026-10-13 (33 bars ago, 1274.89, +15.49% since, in signal direction) — cancelled by a later opposite signal
last sell 2026-11-23 (4 bars ago, 1439.00, -2.32% since, in signal direction) — still valid
```

“In signal direction” means a sell point is scored by how much price **fell** afterwards, so buys and sells share one yardstick. “Cancelled” means a stronger opposite signal came later — do not keep using the old one as a reason to hold.

## ④ Historical stats — the part worth trusting most

```
buys: 1 sample, 100% hit rate, +6.3% average
sells: 3 samples, 66.7% hit rate, -2.1% average
```

- Small samples deserve heavy discount; below ~10 samples treat it as anecdote.
- The average matters more than the hit rate: one 100% winner is noise.
- Performance differs per ticker — that is the point of showing it instead of a single global threshold.

## ⑤ When to ignore the verdict

- **Data boundary**: delayed closes, no Level-2, no intraday news in the model.
- **No fundamentals**: earnings, policy, filings, money flow are all out of scope.
- **Distorted situations**: limit-up/limit-down ladders and suspensions break MAs and divergence.
- **Not investment advice**: the board reports what the technicals say; position sizing and risk are yours.

## One-line workflow

1. Read the band (strong buy → strong sell).
2. Check the age distribution of the reasons — no stale signal should carry the verdict.
3. Look at sample size and average before trusting the stats.
4. Plan with the zone and the invalidation level, not with the verdict word alone.
