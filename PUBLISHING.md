# 发布到 DSH Market（执行手册）

市场索引是 **awesome-dsh-plugin**（npm 包 `dsh-plugin-catalog`，每天构建一次；站点 `awesome-dsh-plugin.com` 与 DSH 的「发现」页都读它）。
收录 = **npm 上有一个能装的包** + **索引仓库的一个 PR**。

## 0. 需要你本人的两样东西

| 需要 | 用途 |
|---|---|
| npm 账号 | `npm publish` 发布 `dsh-stock-signal@0.1.0`（2026-11-28 查证：registry 返回 404，**包名可用**） |
| GitHub 账号 + 公开仓库 | 索引条目要链到源码，评审会看源码；仓库需加 topic `dsh-plugin` |

我不会用你的凭据代发。下面 5 步里的命令都在本目录执行。

## 1. 把占位符换成你的 GitHub 用户名

`package.json` 里三处 `YOUR_GITHUB_USER`：

```bash
npm pkg set repository.url="git+https://github.com/<user>/dsh-stock-signal.git" \
            homepage="https://github.com/<user>/dsh-stock-signal#readme" \
            bugs.url="https://github.com/<user>/dsh-stock-signal/issues"
```

（用 VSCode/记事本改也行，共 3 行。）

## 2. 建仓库并推源码

```bash
git init -b main
git add -A
git commit -m "feat: dsh-stock-signal 0.1.0 — 买卖点工具与看板"
# 在 GitHub 建空仓库 dsh-stock-signal（不要勾 README/LICENSE），然后：
git remote add origin git@github.com:<user>/dsh-stock-signal.git
git push -u origin main
```

推到 GitHub 后在仓库 **About → Topics** 加：`dsh-plugin`（另有 `dsh`、`stock`、`ta`）。

## 3. 发布 npm 包

```bash
npm login
npm pack --dry-run     # 看清将发布的文件：index.js client.js lib/ locale/ docs/ icon.svg cordis.patch.yml README LICENSE
npm publish            # publishConfig.access=public 已配好
```

发布成功的判据：`npm view dsh-stock-signal version` 输出 `0.1.0`。

## 4. 在干净 profile 里验证「装得上」

```bash
dsh plugin --profile clean add dsh-stock-signal
```

（或在 GUI 的「插件 → 发现」里搜 `dsh-stock-signal` 安装。）
重启后：侧栏出现「买卖点」图标 → 点开看到 K 线图 → 在会话里让模型调用一次 `stock_signal`。两处都出现才算真装上。

## 5. 提索引 PR

仓库：`https://github.com/awesome-dsh-plugin/awesome-dsh-plugin`

在 `README.md` 里「行情 / 交易」类目（即 `metadata.category: market` 那一节，与 `dsh-market-lens` 同节）按字母序加一行：

```markdown
- [dsh-stock-signal](https://github.com/<user>/dsh-stock-signal) - Stock buy/sell signals: MA/MACD/KDJ/BOLL/volume/divergence scoring for A-shares, HK and US, as a chat tool plus a sidebar board with candlesticks, entry zone, stop, targets and the ticker's historical hit rate (read-only delayed data, no trading).
```

`README.zh.md` 同步一行中文：

```markdown
- [dsh-stock-signal](https://github.com/<user>/dsh-stock-signal) - 买卖点：用 MA/MACD/KDJ/BOLL/量价/背离给 A 股、港股、美股打分的买卖点工具与侧边栏看板，带 K 线、参考区间/止损/目标与该票历史信号胜率（只读延时数据，不下单）。
```

PR 标题：`Add dsh-stock-signal (market)`；正文按仓库 `.github/pull_request_template.md` 的清单逐条勾选。

## 门槛自查（都已满足）

- [x] `package.json` 声明 `dsh.bundle.patch`（不是只有 `dsh.client`）
- [x] `dsh.client.platform = "web"`、`immediately = true`
- [x] `icon` 指向包内 SVG（≤256 KiB）
- [x] `files` 覆盖全部运行文件；零运行时依赖（`dependencies` 为空）
- [x] `license: MIT` + 仓库内 `LICENSE`
- [x] `engines.dsh >= 0.2.0`、`engines.node >= 20`
- [x] 一个 PR 只加 1 条（上限 3 条）
- [x] 仓库满 1 天后再提（CI 会查）
- [ ] npm 包已发布（第 3 步）
- [ ] GitHub 仓库公开 + topic `dsh-plugin`（第 2 步）

## 收录之后

- 目录构建每天刷新一次，通常一天内出现在市场与站点；`npm view dsh-plugin-catalog version` 变了就是新一轮构建。
- 发新版：改 `version` + 更新 `CHANGELOG.md` → `npm publish`；索引在下一次构建带上新版本。
- 条目若被要求修改（分类不对、描述与功能不符），改 PR 的同一行重提即可。

## 我可以替你做的部分

本手册之外的所有代码/元数据/打包文件都已经就绪：`npm pack` 的文件集合、包名可用性、`dsh.bundle` 门槛、干净目录可加载性都已在本机验证过（见下）。

- `docs/screenshot-daily.png` / `docs/screenshot-monthly.png`：README 与市场详情页用图
- 自检脚本：`.debug/` 下不计入发布包（`.gitignore` 已排除）
