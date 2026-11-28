# 发布到 DSH Market（执行手册）

市场索引是 **awesome-dsh-plugin**（npm 包 `dsh-plugin-catalog`，每天构建一次；站点 `awesome-dsh-plugin.com` 与 DSH 的「发现 / 插件市场」都读它）。

**2026-11-28 实测确认的上架规则（与我们原来的理解不同，以此为准）：**

1. 收录**只需要一个 GitHub 仓库 + 一个 PR**，PR 里只加一个 YAML 文件 `data/plugins/sharpenwei__<repo>.yml`。
2. 两个 README 由脚本生成，**不要手工改 README**（所以不存在「按字母序插一行」这种事了）。
3. **npm 发包是可选加分项**（只影响市场里的下载量数字），不发也能上架、也能 `dsh plugin add <github 地址>` 安装。
4. 硬门槛：仓库里 `package.json` 必须声明 `dsh.bundle`（只有 `dsh.client` 不行）、仓库要有真实代码、**仓库创建满 1 天**、仓库加 `dsh-plugin` topic。

## 需要你本人的东西

| 需要 | 用途 | 必需？ |
|---|---|---|
| GitHub 账号 | 公开仓库 + 提 PR | ✅ 必需（本机实测登录名 `yookee0323`，显示名 Sharpenwei） |
| GitHub token（**classic**，勾 `repo`） | 让我代你建仓库、push、加 topic、提 PR | 二选一：给我 token，或你自己按文档点 |
| npm 账号 + token | 让市场显示下载量 | ⬜ 可选（真要用时再走第 5 步） |

> **必须是 classic token（`ghp_…`）**。fine-grained token（`github_pat_…`）是按仓库授权的，实测两次 403：
> `POST /user/repos → 403 Resource not accessible by personal access token`（不能新建仓库）、
> `POST /repos/awesome-dsh-plugin/awesome-dsh-plugin/forks → 403`（不能 fork 别人的仓库）。
> 脚本现在会在认证后立刻识别 token 类型，fine-grained 会直接停下并打印换 token 的步骤（`--allow-fine-grained` 可跳过该检查，但仍卡在 fork/PR）。

凭据不要贴进聊天：写进本目录 `publish.env`（已 `.gitignore`，不会进仓库）：

```text
GITHUB_TOKEN=ghp_xxx
GITHUB_USER=你的用户名
NPM_TOKEN=npm_xxx        # 可选
```

## 一条命令做完（推荐）

在插件目录（本仓库根目录）里执行：

```powershell
$env:ELECTRON_RUN_AS_NODE = 1
& $env:DSH_NODE_EXECUTABLE scripts\publish-github.mjs --check --token-file=publish.env   # 先体检，随时可跑
& $env:DSH_NODE_EXECUTABLE scripts\publish-github.mjs --token-file=publish.env           # 真正发布
```

它会按顺序做这些事，并且每一步都打印结果（可重复执行，已完成的步骤会跳过）：

1. 校验 token → 读出你的 GitHub 登录名
2. 把 `package.json` / `docs/PR.md` / `PUBLISHING.md` 里的占位符换成真实用户名（本地提交）
3. 建公开仓库 `dsh-stock-signal`（已存在则跳过）→ push `main`
4. 加 topics：`dsh-plugin`、`dsh`、`stock`、`technical-analysis`
5. 按上游 `scripts/lib/entries.mjs` 的规则校验条目 YAML（文件名 slug、允许字段、category、描述单行/引号、icon 必须是 GitHub 位图）
6. fork `awesome-dsh-plugin/awesome-dsh-plugin` → 在 fork 上新建 `data/plugins/sharpenwei__dsh-stock-signal.yml`
7. 开 PR（标题 `Add sharpenwei/dsh-stock-signal (market)`）→ 打印 PR 链接与首批 CI 结果

先预演（不联网写、只做本地检查与计划输出）：

```powershell
& $env:DSH_NODE_EXECUTABLE scripts\publish-github.mjs --dry-run --user=你的用户名
& $env:DSH_NODE_EXECUTABLE scripts\publish-github.mjs --self-test      # 校验器自测（9 例）
```

> **关于「仓库满 1 天」这条门槛**：上游 `check-submission.mjs` 里 `MIN_AGE_DAYS = 1`，但它**会自己变绿**——
> 上游的 `regate.yml` 每 6 小时重跑一次这项检查，仓库满 24h 后 PR 自动通过，**不需要重提、不需要 push 空提交、不需要关掉重开**。
> 所以今天就可以提 PR：唯一一条红叉的文案会是 `repository is 0.3 days old (needs 1) — nothing to do: this check re-runs by itself`。
> 不想看到红叉就先 `--wait-age`，等 24h 后再跑一次（不带该参数）。

## 手工流程（不想给 token 的话）

在你克隆/下载后的仓库根目录里执行（下面假设仓库目录就叫 `dsh-stock-signal`）：

```bash
git remote add origin https://github.com/<user>/dsh-stock-signal.git
git push -u origin main
```

2) 仓库页 About → 齿轮 → Topics 加 `dsh-plugin`。
3) 打开 <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin> → Fork → 在 fork 里新建文件
   `data/plugins/<user>__dsh-stock-signal.yml`（内容见 `docs/PR.md`）→ 提 PR。
4) 等 CI：**当天就能提**，唯一红的会是「仓库满 1 天」那条，它由上游 `regate.yml` 每 6 小时重跑，满 24h 自动变绿。

## 可选：发 npm 包（让市场显示下载量）

先在 <https://www.npmjs.com/settings/~/tokens> 建一个 **Automation** token，写进 `publish.env` 的 `NPM_TOKEN=`，然后：

```powershell
$env:ELECTRON_RUN_AS_NODE = 1
& $env:DSH_NODE_EXECUTABLE scripts\publish-npm.mjs --dry-run          # 自检：约 20 个文件 ≈ 320 KB
& $env:DSH_NODE_EXECUTABLE scripts\publish-npm.mjs --token-file=publish.env
```

判据：打印 `PUT ... -> 201`，且 `registry.npmjs.org/dsh-stock-signal` 的 `dist-tags.latest = 0.1.0`。
注意索引侧要求 npm 包的 `repository` 指回本仓库（`package.json` 已配好，只差 `sharpenwei`）。

## 门槛自查

- [x] `package.json` 声明 `dsh.bundle.patch`，`cordis.patch.yml` 在仓库根
- [x] `dsh.client.platform = "web"`、`immediately = true`
- [x] `icon` 指向包内 SVG（695 B）；市场卡片图标另备 `docs/icon-180.png`（180×180 位图）
- [x] `files` 覆盖全部运行文件；**零运行时依赖**
- [x] `license: MIT` + `LICENSE`
- [x] `engines.dsh >= 0.2.0`、`engines.node >= 20`
- [x] `screenshots.json`（1–8 张，路径在仓库内）
- [x] 条目 YAML 通过本地校验（文件名 = `url` 推出的 slug，**大小写必须一致**；只允许 `url/name/category/description/icon/tarball` 六个字段）
- [ ] GitHub 仓库公开 + topic `dsh-plugin`
- [ ] 提 PR（当天即可；「仓库满 1 天」那条红叉会由上游 `regate.yml` 每 6 小时自动重跑，24h 后变绿）
- [ ] （可选）npm 包已发布

## 已在本机验证过的事实（2026-11-28）

| 检查 | 结果 |
|---|---|
| 上架入口 | 只认 `data/plugins/*.yml`；README 由 `npm ci && node scripts/generate-readme.mjs` 生成 |
| 合法 category | `market` 在列表内（共 23 个取值） |
| 条目字段 | `url` / `name` / `category` / `description.en`（+ 可选 `zh`、`icon`、`tarball`） |
| `icon` 限制 | 必须 GitHub 托管位图，SVG 会被拒 → 已生成 `docs/icon-180.png` |
| `npm:` 字段 | 禁止手写，会被校验拒绝 |
| 索引规模 | 7156 条，`market` 分类 82 条 |
| npm 包名 | `dsh-stock-signal` 未被占用（404） |
| 插件可用 | 已装进本机 profile 并实测：工具 `stock_signal` + 侧边栏看板（截图见 `docs/`） |
| 条目真伪校验 | 用上游自己的 `data/plugins` 读取器 + `validateEntries()` 跑过：**0 problems**，文件名与 `slugFor(url)` 完全一致 |
| 干净检出 | `git archive` 导出的仓库内容单独跑过探测：host 契约 `["tools","webServer"]`、client 60 键 locale、插槽两处，全部通过 |

## 收录之后

- 目录每天重建一次，通常 24h 内出现在市场与站点。
- 换截图：直接推自己仓库（读 `screenshots.json`），不用再提 PR。
- 发新版：改 `version` + `CHANGELOG.md` → 重新发 npm（可选）；GitHub 侧的安装不需要改条目。
- 条目描述被指与功能不符时：改 fork 里那个 YAML 重提 PR。

### Verified after publishing (2026-11-29)

- Installed the public repo into a clean profile with `dsh plugin --profile market-test add github:yookee0323/dsh-stock-signal` → `+ dsh-stock-signal 0.1.0` in 15.3 s; the profile recorded `dsh.profile.bundles: ["@deepseek-ai/dsh-base", "dsh-stock-signal"]` and `cordis.patch.yml` stayed empty, so the bundle patches itself.
- `node scripts/check-listed.mjs` answers both halves of "am I published yet": it probes the live market page (`/p/<owner>/<repo>/`) and scans the newest `dsh-plugin-catalog` for the entry, then prints the card fields. Validated both ways — `suifei/dsh-market-lens` reports `site 200 (LIVE)` + `LISTED` (0.34.8), ours reports `404` + `NOT LISTED IN THE CATALOG YET` (exit 1), and the site can go live before the catalog rebuild does.
- Release `v0.1.0` carries the prebuilt tarball `dsh-stock-signal-0.1.0.tgz` (319 138 B): downloading the public asset returns 200 + gzip magic, and a clean profile installs straight from that URL (`dsh plugin --profile market-test2 add <tarball url>` → `+ dsh-stock-signal 0.1.0` in 9.2 s, bundle auto-registered).
- The PR entry now includes `tarball:` pointing at that release asset, so the market page can offer the tarball install path and count release downloads; the upstream validator re-run reports `UPSTREAM VALIDATOR: 0 problems` with the field in place.
- Release assets feed the card's `githubReleaseDownloads` figure, which is counted separately from npm downloads and never added to it.
