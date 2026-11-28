# 上架后的分享素材（LAUNCH KIT）

> 上架成功后的对外说法，直接复制粘贴即可。文件放在仓库根目录、不进入 npm 包（`files[]` 未包含它）。

## 一句话

**中文**：DSH 里的「买卖点」插件——输入一只票，直接给出 A 股/港股/美股的买入、卖出或观望结论，附参考区间、止损、目标位，以及这套信号在这只票上的历史胜率。

**English**：A DeepSeek Harness plugin that turns any A-share / HK / US ticker into a buy / sell / hold call, with an entry zone, stop, targets — and the hit rate of the same rules on that ticker's own history.

## 安装（一行）

```
dsh plugin add github:yookee0323/dsh-stock-signal
```

装完在左侧边栏找「买卖点」图标；不想开面板的话，对话里直接问：

```
stock_signal({ symbol: "600519" })              # 日线
stock_signal({ symbol: "AAPL", period: "week" })# 周线
stock_signal({ symbol: "腾讯", period: "month" })# 中文名也行
```

## 三个能验证的卖点（别写成形容词，写数字）

1. **结论可复盘**：面板底部直接给出「同一套规则在这只票上过去 N 次信号的胜率 / 均值 / 最好 / 最差」，做多做空同一个尺子（卖点后下跌算赚）。
2. **三市场一套口径**：A 股（量从手换算成股）、港股、美股全支持；长历史自动切后复权再等比换算回最新价，不会出现负价格。
3. **非一根筋**：结论会告诉你「哪条规则在起作用」，也会单独列「反向信号」——当根出现反向交叉时不会硬给单边结论。

## 朋友圈 / 微信群（120 字内）

> 给 DeepSeek Harness 写了个「买卖点」插件：输代码就出结论，A 股港股美股都能查，还带参考区间、止损、目标位和这只票上的历史胜率。免费开源，一行命令装：`dsh plugin add github:yookee0323/dsh-stock-signal`

## 微博 / X

中文：
> 发布：DSH「买卖点」插件。输入 600519 / hk00700 / AAPL，返回买入/卖出/观望 + 参考区间 + 止损 + 目标 + **同规则历史胜率**。A/港/美股通用，MIT 开源。
> 安装：`dsh plugin add github:yookee0323/dsh-stock-signal`

English:
> Shipped a «Buy/Sell Points» plugin for DeepSeek Harness: any A-share / HK / US ticker → buy / sell / hold call with entry zone, stop, targets, and the hit rate of those same rules on that ticker's history. MIT, one-line install.
> `dsh plugin add github:yookee0323/dsh-stock-signal`

## 小红书 / 公众号标题备选

- 「我把 12 条技术指标揉成一个分数，A股港股美股一个界面看完」
- 「不好用可以骂，但它会告诉你这套规则在这只票上赢过几次」
- 「不是荐股，是把你自己的判断变可复盘」

## 被问到时的标准回答

**Q：是不是荐股？**
A：不是。它不预测，只把 MA/MACD/KDJ/BOLL/量价/背离 12 条规则按近期权重加权成一个分数，并把历史胜率一起摆出来；数据是延时收盘价，不接 Level-2，也不下单。

**Q：为什么结论是「观望」？**
A：说明多空规则互相抵消，或最近没有新鲜交叉。面板里会列出各条规则的命中时间与权重，能逐条核对。

**Q：能加自选/推送吗？**
A：目前是一次一查。如果需要，可以在此基础上做「自选清单 + 定时体检」，这是下一步最自然的方向。

## 上架后的固定链接

- 市场页（合并后生成）：`https://awesome-dsh-plugin.com/p/yookee0323/dsh-stock-signal/`
- 仓库：`https://github.com/yookee0323/dsh-stock-signal`
- 下载：`https://github.com/yookee0323/dsh-stock-signal/releases/latest`

分享时优先给**市场页**（有安装按钮、下载量、评论），其次给仓库。
