# 发布到 DSH Market（执行手册）

市场索引是 **awesome-dsh-plugin**（npm 包 `dsh-plugin-catalog`，每天构建一次；站点 `awesome-dsh-plugin.com` 与 DSH 的「发现 / 插件市场」都读它）。

**2026-11-28 实测确认的上架规则（与我们原来的理解不同，以此为准）：**

1. 收录**只需要一个 GitHub 仓库 + 一个 PR**，PR 里只加一个 YAML 文件 `data/plugins/<owner>__<repo>.yml`。
2. 两个 README 由脚本生成，**不要手工改 README**（所以不存在「按字母序插一行」这种事了）。
3. **npm 发包是可选加分项**（只影响市场里的下载量数字），不发也能上架、也能 `dsh plugin add <github 地址>` 安装。
4. 硬门槛：仓库里 `package.json` 必须声明 `dsh.bundle`（只有 `dsh.client` 不行）、仓库要有真实代码、**仓库创建满 1 天**、仓库加 `dsh-plugin` topic。

## 需要你本人的东西

| 需要 | 用途 | 必需？ |
|---|---|---|
| GitHub 账号 | 公开仓库 + 提 PR | ✅ 必需 |
| GitHub token（classic，勾 `repo`） | 让我代你建仓库、push、加 topic、提 PR | 二选一：给我 token，或你自己按文档点 |
| npm 账号 + token | 让市场显示下载量 | ⬜ 可选（真要用时再走第 5 步） |

凭据不要贴进聊天：写进本目录 `publish.env`（已 `.gitignore`，不会进仓库）：

```text
GITHUB_TOKEN=ghp_xxx
GITHUB_USER=你的用户名
NPM_TOKEN=npm_xxx        # 可选
```

## 一条命令做完（推荐）

```powershell
cd C:\Users\sharpen\Desktop\奇火港股\dsh-plugins\dsh-stock-signal
$env:ELECTRON_RUN_AS_NODE=1
& $env:DSH_NODE_EXECUTABLE scripts\publish-github.mjs --token-file=publish.env
```

它会按顺序做这些事，并且每一步都打印结果（可重复执行，已完成的步骤会跳过）：

1. 校验 token → 读出你的 GitHub 登录名
2. 把 `package.json` / `README` / `docs/PR.md` 里的 `YOUR_GITHUB_USER` 换成真实用户名（本地提交）
3. 建公开仓库 `dsh-stock-signal`（已存在则跳过）→ push `main`
4. 加 topics：`dsh-plugin`、`dsh`、`stock`、`technical-analysis`
5. fork `awesome-dsh-plugin/awesome-dsh-plugin` → 在 fork 上新建 `data/plugins/<owner>__dsh-stock-signal.yml`
6. 开 PR（标题 `Add <owner>/dsh-stock-signal (market)`）→ 打印 PR 链接
7. 再次校验：仓库可访问、`package.json` 能被 `dsh plugin add` 识别（`dsh.bundle` 存在）、topic 已生效

先预演（不联网写、只做本地检查与计划输出）：

```powershell
& $env:DSH_NODE_EXECUTABLE scripts\publish-github.mjs --dry-run --user=你的用户名
```

> **注意**：仓库创建满 1 天才能过 CI。今天 push，PR 建议 24 小时后再提（脚本 `--pr` 之前会检查 `created_at`，不足 1 天会提示你等待，而不是让你吃一个红叉）。

## 手工流程（不想给 token 的话）

```powershell
$git = 'C:\Users\sharpen\Desktop\奇火港股\tools\git\cmd\git.exe'
cd C:\Users\sharpen\Desktop\奇火港股\dsh-plugins\dsh-stock-signal
# 1) 先在 github.com 建空仓库 dsh-stock-signal（不勾 README/LICENSE）
& $git remote add origin https://github.com/<user>/dsh-stock-signal.git
& $git push -u origin main
```

2) 仓库页 About → 齿轮 → Topics 加 `dsh-plugin`。
3) 打开 <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin> → Fork → 在 fork 里新建文件
   `data/plugins/<user>__dsh-stock-signal.yml`（内容见 `docs/PR.md`）→ 提 PR。
4) 等 CI（一天内出现，仓库满 1 天后重提即可）。

## 可选：发 npm 包（让市场显示下载量）

```powershell
$env:ELECTRON_RUN_AS_NODE=1
& $env:DSH_NODE_EXECUTABLE scripts\publish-npm.mjs --dry-run          # 自检：19 files ≈ 315 KB
& $env:DSH_NODE_EXECUTABLE scripts\publish-npm.mjs --token-file=publish.env
```

判据：打印 `PUT ... -> 201`，且 `registry.npmjs.org/dsh-stock-signal` 的 `dist-tags.latest = 0.1.0`。
注意索引侧要求 npm 包的 `repository` 指回本仓库（`package.json` 已配好，只差 `YOUR_GITHUB_USER`）。

## 门槛自查

- [x] `package.json` 声明 `dsh.bundle.patch`，`cordis.patch.yml` 在仓库根
- [x] `dsh.client.platform = "web"`、`immediately = true`
- [x] `icon` 指向包内 SVG（695 B）；市场卡片图标另备 `docs/icon-180.png`（180×180 位图）
- [x] `files` 覆盖全部运行文件；**零运行时依赖**
- [x] `license: MIT` + `LICENSE`
- [x] `engines.dsh >= 0.2.0`、`engines.node >= 20`
- [x] `screenshots.json`（1–8 张，路径在仓库内）
- [ ] GitHub 仓库公开 + topic `dsh-plugin`
- [ ] 仓库满 1 天后提 PR（CI 自动检查创建时间）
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

## 收录之后

- 目录每天重建一次，通常 24h 内出现在市场与站点。
- 换截图：直接推自己仓库（读 `screenshots.json`），不用再提 PR。
- 发新版：改 `version` + `CHANGELOG.md` → 重新发 npm（可选）；GitHub 侧的安装不需要改条目。
- 条目描述被指与功能不符时：改 fork 里那个 YAML 重提 PR。
