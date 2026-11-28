# dsh-stock-signal · 买卖点

DeepSeek Harness 插件：用经典技术指标（MA / MACD / KDJ / BOLL / 量价 / 背离）给 A 股、港股、美股算出买卖点结论，附带评分、操作区间、止损与目标，并统计该标的历史信号胜率。

Stock buy/sell signals for DeepSeek Harness — a chat tool plus a sidebar board for A-shares, HK and US tickers, with candlesticks, scoring, entry zone, stop, targets and historical hit rate. Read-only delayed public data, no trading.

![面板：贵州茅台日线](https://raw.githubusercontent.com/yookee0323/dsh-stock-signal/main/docs/screenshot-daily.png)

## 两种用法

**1. 对话里直接问**（工具 `stock_signal`）：

```text
stock_signal({ symbol: "600519" })                  // 日线
stock_signal({ symbol: "AAPL", period: "week" })     // 周线
stock_signal({ symbol: "腾讯", period: "month" })    // 中文名 / 拼音 / 代码都认
```

返回一段中文报告：现价与涨跌、评分 → 结论、关键指标、参考区间/止损/目标、支撑压力、最近买卖点（是否已被反向信号抵消）、触发理由与反向信号、该标的历史信号统计。

**2. 侧边栏「买卖点」看板**：搜索框输入 `600519` / `hk00700` / `AAPL` / `贵州茅台` / `腾讯` 任一形式；日线·周线·月线切换；K 线带 MA5/MA20、布林带、成交量与 B/S 标记（红涨绿跌），下方是结论卡、操作区间、最近触发、当前指标和历史胜率表。

![面板：苹果月线（长历史后复权并换算到最新价）](https://raw.githubusercontent.com/yookee0323/dsh-stock-signal/main/docs/screenshot-monthly.png)

## 结论怎么来的

12 条规则各自记权重，买入为正、卖出为负：

| 规则 | 权重 |
|---|---|
| MA5 上穿 / 下穿 MA20 | ±2 |
| MACD（DIF）上穿 / 下穿 DEA | ±2 |
| MACD 底背离 / 顶背离 | ±1.5 |
| KDJ 低位金叉（K<35）/ 高位死叉（K>65） | ±1.5 |
| 放量站上 / 跌破 MA20 | ±1 |
| 跌破布林下轨后收回 / 触及上轨后回落 | ±1 |

- 近 20 根内的命中按时间衰减：≤5 根 ×1、≤10 根 ×0.6、≤20 根 ×0.3，更早的不再影响结论；单根净权重上限 ±2.5。
- `评分 = 时机分 × 0.7 + 趋势状态分 × 1`（趋势状态含 MA5/MA20、MACD 多空区间、MA60 上下、KDJ 超买超卖、下降趋势中的反弹惩罚），限制在 −10 ~ +10。
- 阈值：**≥4.5 强买 · ≥1.5 买入信号 · ≥−1.5 观望 · ≥−4.5 卖出信号 · 更低强卖**。
- 触发理由只列与结论同向的规则；近 5 根内的反向规则单独进「反向信号」，同一根 K 线只归入净权重一侧，所以不会出现「同一天买点卖点都有效」。

结论强度是技术面信号强度的相对刻度，不是概率，也不是投资建议。

## 一个完整案例（怎么读面板）

拿贵州茅台 600519 日线走一遍：先看结论档位，再看触发理由的「N 根前」分布（越近权重越大），然后看最近买卖点是否已被反向信号抵消，最后看历史统计的样本量与均值决定信几分。逐步说明见 **[USAGE.md](USAGE.md)**。

## 历史统计口径

- 只统计「信号之后已经走完 10 根」的样本，最后 10 根不计入，避免前视。
- 收益按信号方向计：买点后上涨、卖点后下跌都记为正（表头写「做对为正」）。
- 最近买点/卖点若之后出现更强的反向净权重，标注「已被反向信号抵消」。

## 数据与边界

- 数据来自东方财富公开 K 线接口，**延时收盘价**，不接实时盘口、不接 Level-2、不下单、不构成投资建议。
- 默认前复权；20 年以上的月线在多次分红后前复权价格会穿过 0，此时自动改用后复权，再按最新真实收盘等比换算回正常价格刻度（比例不变，指标与信号不受影响），页脚会标注口径。
- 成交量：A 股由「手」换成「股」，港股/美股为原值。
- 只在你本机发起请求，只发给东方财富，不上传自选、不上报任何数据。
- 结论来自 K 线技术指标，不含基本面、公告、资金流与新闻。

## 安装

在市场页点安装，或在本机终端执行任意一条（等价，选一个）：

```text
# 装进默认 profile
dsh plugin add github:yookee0323/dsh-stock-signal
# 或指定 profile（市场页给的是 web；本机桌面版是 desktop）
dsh plugin --profile desktop add github:yookee0323/dsh-stock-signal
# 直接装 Release 包（不经过 git clone）
dsh plugin add https://github.com/yookee0323/dsh-stock-signal/releases/download/v0.1.0/dsh-stock-signal-0.1.0.tgz
```

**Install** — from the market page, or in a terminal:

```text
# into the default profile
dsh plugin add github:yookee0323/dsh-stock-signal
# or a named profile (the market page prints `web`; the desktop app uses `desktop`)
dsh plugin --profile desktop add github:yookee0323/dsh-stock-signal
# or straight from the release tarball (no git clone)
dsh plugin add https://github.com/yookee0323/dsh-stock-signal/releases/download/v0.1.0/dsh-stock-signal-0.1.0.tgz
```

装完后重启会话即可看到侧边栏「买卖点」图标与 `stock_signal` 工具；已收录进市场后，也可以在会话里用
`plugin_manager action:install_bundle target:dsh-stock-signal` 安装。

本机目录调试（不经过 registry/GitHub）：

```text
dsh plugin add file:"<本仓库目录的绝对路径>"
```

要求 DSH ≥ 0.2.0、Web GUI、Node ≥ 20。插件零运行时依赖、无构建步骤，因此不会触发 `allowBuilds` 提示。

## 兼容与维护

- 数据源变更、阈值或规则调整会写进 [CHANGELOG.md](CHANGELOG.md)；规则细节见 [docs/DETAIL.md](docs/DETAIL.md)。
- 反馈与问题：仓库 Issues。

## 许可

MIT
