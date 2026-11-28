# 发布到 DSH Market（执行手册）

市场索引是 **awesome-dsh-plugin**（npm 包 `dsh-plugin-catalog`，每天构建一次；站点 `awesome-dsh-plugin.com` 与 DSH 的「发现」页都读它）。
收录 = **npm 上有一个能装的包** + **索引仓库的一个 PR**。

## 0. 需要你本人的两样东西

| 需要 | 用途 |
|---|---|
| npm 账号 / Token | 发布 `dsh-stock-signal@0.1.0`（2026-11-28 实测：registry 返回 404，**包名可用**） |
| GitHub 账号 + 公开仓库 | 索引条目要链到源码，评审会看源码；仓库需加 topic `dsh-plugin` |

凭据我不会经手；下面每一步都在本目录执行，替你做不了的那一步会写清楚。

> **本机没有 `node` / `npm` / `gh`，但有 DSH 自带的 Node 运行时。**
> 本文里 `dsh-node` 指：在 PowerShell 里先设 `$env:ELECTRON_RUN_AS_NODE=1`，再把 `$env:DSH_NODE_EXECUTABLE`
> 当作 node 执行。第 3 步的 `scripts/publish-npm.mjs` 就是为这种情况准备的（不依赖 npm CLI）。

## 1. 把占位符换成你的 GitHub 用户名

`package.json` 里三处 `YOUR_GITHUB_USER`（repository / homepage / bugs），改 3 行即可。

## 2. 建仓库并推源码

```powershell
$git = 'C:\Users\sharpen\Desktop\奇火港股\tools\git\cmd\git.exe'   # 本机便携版 git
cd C:\Users\sharpen\Desktop\奇火港股\dsh-plugins\dsh-stock-signal
& $git remote add origin https://github.com/<user>/dsh-stock-signal.git
& $git push -u origin main
```

先在 GitHub 建**空**仓库 `dsh-stock-signal`（不要勾 README / LICENSE / .gitignore）。
推完在仓库 **About → Topics** 加：`dsh-plugin`（可再加 `dsh`、`stock`、`technical-analysis`）。

## 3. 发布 npm 包

先用仓库里的打包脚本自检（不联网、不写 registry）：

```powershell
$env:ELECTRON_RUN_AS_NODE=1
$node = $env:DSH_NODE_EXECUTABLE
& $node scripts\publish-npm.mjs --dry-run
# 期望：19 files / tarball ≈ 315 KB / "--dry-run: nothing sent."
```

然后真发（token 在 https://www.npmjs.com/settings/<user>/tokens 创建，类型选 **Automation**）。
把 token 写进 `publish.env`（从 `publish.env.example` 复制，已被 `.gitignore` 排除，不要贴进聊天），再跑：

```powershell
$env:ELECTRON_RUN_AS_NODE=1
$node = $env:DSH_NODE_EXECUTABLE
& $node scripts\publish-npm.mjs --token-file=publish.env
```

不想落盘就直接给环境变量：`$env:NPM_TOKEN = 'npm_xxx'; & $node scripts\publish-npm.mjs`。

判据：脚本打印 `PUT ... -> 201`，并且 `npm view dsh-stock-signal version`（或
`curl https://registry.npmjs.org/dsh-stock-signal` 看 `dist-tags.latest`）= `0.1.0`。

有 npm CLI 的话等价做法是 `npm publish`（`publishConfig.access=public` 已配好）。

## 4. 在干净 profile 里验证「装得上」

```text
dsh plugin --profile clean add dsh-stock-signal
```

或在 GUI 的「插件 → 发现」里搜 `dsh-stock-signal` 安装。重启后：侧栏出现「买卖点」→ 点开看到 K 线 →
在会话里让模型调用一次 `stock_signal`。两处都出现才算真装上。

## 5. 提索引 PR

仓库：`https://github.com/awesome-dsh-plugin/awesome-dsh-plugin`

在 `README.md` 的「行情 / 交易」类目（`metadata.category: market` 那一节，和 `dsh-market-lens` 同节）按字母序加一行：

```markdown
- [dsh-stock-signal](https://github.com/<user>/dsh-stock-signal) - Stock buy/sell signals: MA/MACD/KDJ/BOLL/volume/divergence scoring for A-shares, HK and US, as a chat tool plus a sidebar board with candlesticks, entry zone, stop, targets and the ticker's historical hit rate (read-only delayed data, no trading).
```

`README.zh.md` 同步一行中文：

```markdown
- [dsh-stock-signal](https://github.com/<user>/dsh-stock-signal) - 买卖点：用 MA/MACD/KDJ/BOLL/量价/背离给 A 股、港股、美股打分的买卖点工具与侧边栏看板，带 K 线、参考区间/止损/目标与该票历史信号胜率（只读延时数据，不下单）。
```

PR 标题：`Add dsh-stock-signal (market)`；正文按仓库 `.github/pull_request_template.md` 的清单逐条勾选。

## 门槛自查

- [x] `package.json` 声明 `dsh.bundle.patch`（不是只有 `dsh.client`）
- [x] `dsh.client.platform = "web"`、`immediately = true`
- [x] `icon` 指向包内 SVG（695 B ≪ 256 KiB）
- [x] `files` 覆盖全部运行文件；**零运行时依赖**（`dependencies` 为空，只用 `node:` 内建）
- [x] `license: MIT` + 仓库内 `LICENSE`
- [x] `engines.dsh >= 0.2.0`、`engines.node >= 20`
- [x] 一个 PR 只加 1 条（上限 3 条）
- [ ] npm 包已发布（第 3 步）
- [ ] GitHub 仓库公开 + topic `dsh-plugin`（第 2 步）
- [ ] 仓库满 1 天后再提 PR（CI 会查首次提交时间）

## 已在本机验证过的事实（2026-11-28）

| 检查 | 结果 |
|---|---|
| npm 包名可用 | `GET registry.npmjs.org/dsh-stock-signal` → 404 |
| 发布用文件集合自足 | 19 个文件，仅 `node:` 内建依赖，`index.js` 可加载，`name="stock-signal"`、`inject=["tools","webServer"]` |
| tarball 合法 | gzip + ustar，`package/` 前缀、0644，解包后可直接 import |
| 市场类目 | `market`（行情/交易，与 `dsh-market-lens` 同节；索引里共 82 条） |
| 插件可用 | 已装进本机 profile 并实测：工具 `stock_signal` + 侧边栏看板（截图见 `docs/`） |

## 收录之后

- 目录每天刷新一次，通常一天内出现在市场与站点。
- 发新版：改 `version` + 更新 `CHANGELOG.md` → 重新执行第 3 步；索引在下一次构建带上新版本。
- 条目若被要求修改（分类不对、描述与功能不符），改 PR 的同一行重提即可。
