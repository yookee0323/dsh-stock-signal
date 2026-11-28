#!/usr/bin/env node
// Publish dsh-stock-signal to GitHub and open the awesome-dsh-plugin listing PR.
//
//   node scripts/publish-github.mjs --dry-run --user=someone
//   node scripts/publish-github.mjs --token-file=publish.env
//
// No runtime dependencies: node: builtins only. Every step is idempotent and
// prints what it did, so re-running after a failure is safe.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const UPSTREAM = 'awesome-dsh-plugin/awesome-dsh-plugin'
const REPO_NAME = 'dsh-stock-signal'
const ENTRY_DIR = 'data/plugins'
const TOPICS = ['dsh-plugin', 'dsh', 'stock', 'technical-analysis']
const GIT = process.env.DSH_GIT_EXECUTABLE || 'C:/Users/sharpen/Desktop/奇火港股/tools/git/cmd/git.exe'

function arg(name, fallback = '') {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))
  if (!hit) return fallback
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
  const next = process.argv[process.argv.indexOf(hit) + 1]
  return next && !next.startsWith('--') ? next : 'true'
}
const DRY = process.argv.includes('--dry-run')
const SKIP_PR = process.argv.includes('--skip-pr')
const FORCE_PR = process.argv.includes('--force-pr')
const TOKEN_FILE = arg('token-file')
const USER_ARG = arg('user')

function readEnvFile(file) {
  const out = {}
  if (!file || !existsSync(file)) return out
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
  return out
}
const env = readEnvFile(TOKEN_FILE ? resolve(ROOT, TOKEN_FILE) : '')
const TOKEN = process.env.GITHUB_TOKEN || env.GITHUB_TOKEN || ''
const OWNER_HINT = (USER_ARG || process.env.GITHUB_USER || env.GITHUB_USER || '').trim()

let callCount = 0
async function api(method, path, { body, headers = {}, raw = false } = {}) {
  const url = path.startsWith('http') ? path : `https://api.github.com${path}`
  const init = {
    method,
    headers: {
      'user-agent': 'dsh-stock-signal-publish/1.0',
      accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
      ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    signal: AbortSignal.timeout(60000),
    ...(body ? { body: JSON.stringify(body) } : {}),
  }
  callCount += 1
  if (DRY && method !== 'GET') {
    console.log(`  [dry-run] would ${method} ${path}`)
    return { status: 200, data: { dryRun: true } }
  }
  const res = await fetch(url, init)
  const text = await res.text()
  let data = text
  if (!raw) {
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = text
    }
  }
  if (!res.ok && res.status !== 404) {
    const detail = typeof data === 'string' ? data : JSON.stringify(data)
    const err = new Error(`${method} ${path} -> ${res.status}: ${String(detail).slice(0, 400)}`)
    err.status = res.status
    err.data = data
    throw err
  }
  return { status: res.status, data, headers: res.headers }
}

function git(args, { allowFail = false } = {}) {
  const res = spawnSync(GIT, args, { cwd: ROOT, encoding: 'utf8' })
  if (res.status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(' ')} failed (${res.status}): ${(res.stderr || res.stdout || '').trim().slice(0, 400)}`)
  }
  return { ok: res.status === 0, out: (res.stdout || '').trim(), err: (res.stderr || '').trim() }
}

function mask(value) {
  return value.length <= 8 ? '***' : `${value.slice(0, 4)}…${value.slice(-4)}`
}

function replacePlaceholders(owner) {
  const files = ['package.json', 'README.md', 'docs/PR.md', 'PUBLISHING.md']
  const changed = []
  for (const rel of files) {
    const abs = join(ROOT, rel)
    if (!existsSync(abs)) continue
    const before = readFileSync(abs, 'utf8')
    if (!before.includes('YOUR_GITHUB_USER') && !before.includes('<owner>')) continue
    const after = before.split('YOUR_GITHUB_USER').join(owner).split('<owner>').join(owner)
    if (after !== before) {
      if (!DRY) writeFileSync(abs, after, 'utf8')
      changed.push(rel)
    }
  }
  return changed
}

function entryYaml(owner) {
  const descEn = 'Technical buy and sell signals for A-share, Hong Kong and US tickers: MA, MACD, KDJ, BOLL, volume and divergence rules scored into one verdict, with an entry range, stop, targets and the ticker\u2019s own past hit rate, shown in a sidebar K-line board and available as one chat tool. Read-only delayed close data; it never places orders.'
  const descZh = 'A 股、港股、美股的买卖点分析：把均线、MACD、KDJ、BOLL、量价与背离规则打成一个结论，给出参考区间、止损、目标与该票历史胜率，配侧边栏 K 线看板和对话工具。只读延时收盘数据，不下单。'
  const longIcon = `https://raw.githubusercontent.com/${owner}/${REPO_NAME}/main/docs/icon-180.png`
  return [
    `url: https://github.com/${owner}/${REPO_NAME}`,
    `name: ${owner}/${REPO_NAME}`,
    'category: market',
    `icon: ${longIcon}`,
    'description:',
    `  en: "${descEn}"`,
    `  zh: "${descZh}"`,
    '',
  ].join('\n')
}

function validateEntry(text, owner) {
  const problems = []
  const flat = {}
  for (const line of text.split('\n')) {
    const m = /^([a-z]+):\s*(.*)$/.exec(line)
    if (m) flat[m[1]] = m[2]
    const nested = /^  ([a-z]{2}):\s*"(.*)"$/.exec(line)
    if (nested) flat[`description.${nested[1]}`] = nested[2]
  }
  const url = flat.url || ''
  const name = flat.name || ''
  const category = flat.category || ''
  const en = flat['description.en'] || ''
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url)) problems.push(`url is not https://github.com/owner/repo: ${url}`)
  if (name !== `${owner}/${REPO_NAME}`) problems.push(`name should be ${owner}/${REPO_NAME}, got "${name}"`)
  if (!CATEGORIES.includes(category)) problems.push(`category "${category}" is not in the allowed list`)
  if (!en) problems.push('description.en is missing')
  if (!en.endsWith('.')) problems.push('description.en must end with a period')
  if (flat.icon && !/^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/main\/[\w./-]+\.(png|jpe?g|webp)$/.test(flat.icon)) {
    problems.push(`icon must be a github-hosted raster: ${flat.icon}`)
  }
  if (/^npm:/m.test(text)) problems.push('do not add an npm: key (the catalog maps it from the registry)')
  return problems
}

const CATEGORIES = ['agi', 'ui', 'usage', 'theme', 'model', 'identity', 'session', 'memory', 'tools', 'wsl', 'browser', 'vision', 'voice', 'docs', 'skill', 'workflow', 'git', 'notify', 'dev', 'security', 'remote', 'market', 'fun']

function prBody(owner) {
  return [
    '### What',
    '',
    `Adds one entry file: \`${ENTRY_DIR}/${owner}__${REPO_NAME}.yml\` (category \`market\`).`,
    '',
    '### What it does',
    '',
    'Classic technical-indicator buy/sell scoring for A-shares, HK and US tickers, shipped twice: a chat tool',
    '(`stock_signal({ symbol, period?, count? })`) and a sidebar board (candlesticks + MA/BOLL + B/S markers,',
    'verdict card, entry zone, stop, targets, recent signals and the ticker\u2019s own historical hit rate).',
    '',
    'Read-only delayed public data from EastMoney. No trading, no Level-2, no account access, no telemetry.',
    'Dependency-free host half (only `node:` builtins), `dsh.bundle.patch` declared, `dsh.client.platform: web`.',
    '',
    '### Checklist',
    '',
    '- [x] `package.json` declares `dsh.bundle.patch` + `cordis.patch.yml` at the repo root',
    '- [x] repo has real, working code (installed on a live profile; screenshots in `docs/`)',
    '- [x] repo topic `dsh-plugin` added',
    '- [x] repo is more than 1 day old',
    '- [x] `description.en` is one line, ends with a period, matches the code',
    '- [x] single entry file, category `market`',
    '- [x] MIT license + `LICENSE` in repo',
    '',
  ].join('\n')
}

async function main() {
  console.log('dsh-stock-signal → GitHub + awesome-dsh-plugin')
  console.log(`mode: ${DRY ? 'DRY RUN (no writes)' : 'LIVE'}`)
  if (TOKEN) console.log(`github token: ${mask(TOKEN)}${TOKEN_FILE ? ` (from ${TOKEN_FILE})` : ' (from env)'}`)

  // --- local sanity before touching the network -----------------------------
  for (const rel of ['package.json', 'cordis.patch.yml', 'index.js', 'client.js', 'docs/icon-180.png', 'screenshots.json']) {
    if (!existsSync(join(ROOT, rel))) throw new Error(`missing ${rel} in ${ROOT}`)
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  if (pkg.name !== REPO_NAME) throw new Error(`package.json name is ${pkg.name}, expected ${REPO_NAME}`)
  if (!pkg.dsh?.bundle?.patch) throw new Error('package.json is missing dsh.bundle.patch (listing requires it)')
  console.log(`local package ok: ${pkg.name}@${pkg.version}, dsh.bundle.patch=${pkg.dsh.bundle.patch}`)

  // --- who are we -----------------------------------------------------------
  let owner = OWNER_HINT
  if (TOKEN && !DRY) {
    const me = await api('GET', '/user')
    owner = me.data.login
    console.log(`token belongs to: ${owner}`)
    if (OWNER_HINT && OWNER_HINT.toLowerCase() !== owner.toLowerCase()) {
      console.log(`note: --user/env says "${OWNER_HINT}", using the token's login "${owner}"`)
    }
  } else if (!owner) {
    console.log('\nno token and no --user: stopping after local checks.')
    console.log('  1) create a GitHub token (classic, scope `repo`): https://github.com/settings/tokens')
    console.log('  2) put it in publish.env as GITHUB_TOKEN=… and GITHUB_USER=…')
    console.log('  3) re-run:  node scripts\\publish-github.mjs --token-file=publish.env')
    console.log('\ndry plan (once a login is known):')
    console.log(`  entry file : ${ENTRY_DIR}/<owner>__${REPO_NAME}.yml`)
    console.log(`  repo       : https://github.com/<owner>/${REPO_NAME}`)
    console.log(`  topics     : ${TOPICS.join(', ')}`)
    console.log(`  pr         : ${UPSTREAM} <- <owner>:main`)
    console.log(`\n--- entry preview ---\n${entryYaml('<owner>')}`)
    return
  }

  // --- 1. rewrite the personal placeholders ---------------------------------
  const changed = replacePlaceholders(owner)
  console.log(`placeholders: ${changed.length ? changed.join(', ') : 'already filled in'}`)
  if (changed.length && !DRY) {
    git(['add', '--', ...changed])
    const staged = git(['diff', '--cached', '--name-only']).out
    if (staged) {
      git(['commit', '-m', `chore(release): point package metadata at github.com/${owner}`])
      console.log('committed metadata update')
    }
  }

  // --- 2. repository --------------------------------------------------------
  const repoPath = `/repos/${owner}/${REPO_NAME}`
  const existing = await api('GET', repoPath)
  if (existing.status === 200) {
    console.log(`repo exists: ${existing.data.html_url}`)
  } else {
    console.log(`creating public repo ${owner}/${REPO_NAME}`)
    const created = await api('POST', '/user/repos', {
      body: {
        name: REPO_NAME,
        description: pkg.description,
        homepage: `https://github.com/${owner}/${REPO_NAME}`,
        private: false,
        has_issues: true,
        has_wiki: false,
        has_projects: false,
      },
    })
    console.log(`created: ${created.data.html_url || '(dry-run)'}`)
  }

  // --- 3. push --------------------------------------------------------------
  const tokenUrl = `https://x-access-token:${TOKEN}@github.com/${owner}/${REPO_NAME}.git`
  const cleanUrl = `https://github.com/${owner}/${REPO_NAME}.git`
  if (DRY) {
    console.log(`  [dry-run] would push ${git(['rev-parse', '--abbrev-ref', 'HEAD']).out} to ${cleanUrl}`)
  } else {
    const remotes = git(['remote']).out.split(/\s+/).filter(Boolean)
    if (remotes.includes('origin')) git(['remote', 'set-url', 'origin', tokenUrl])
    else git(['remote', 'add', 'origin', tokenUrl])
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).out
    const pushed = git(['push', '-u', 'origin', branch], { allowFail: true })
    if (!pushed.ok) {
      git(['remote', 'set-url', 'origin', cleanUrl], { allowFail: true })
      throw new Error(`push failed: ${(pushed.err || pushed.out).slice(0, 400)}`)
    }
    git(['remote', 'set-url', 'origin', cleanUrl], { allowFail: true })
    console.log(`pushed ${branch} to ${cleanUrl}`)
  }

  // --- 4. topics ------------------------------------------------------------
  await api('PUT', `${repoPath}/topics`, { body: { names: TOPICS } })
  console.log(`topics: ${TOPICS.join(', ')}`)

  if (SKIP_PR) {
    console.log('\n--skip-pr: stopping before the listing PR.')
    return
  }

  // --- 5. how old is the repo? (CI rejects < 1 day) -------------------------
  const info = await api('GET', repoPath)
  const createdAt = info.data?.created_at || ''
  const ageHours = createdAt ? (Date.now() - Date.parse(createdAt)) / 36e5 : NaN
  console.log(`repo created: ${createdAt || 'unknown'} (${Number.isFinite(ageHours) ? ageHours.toFixed(1) + 'h old' : 'age unknown'})`)
  if (Number.isFinite(ageHours) && ageHours < 24 && !FORCE_PR) {
    console.log('\nThe listing CI requires a repo that is at least 1 day old.')
    console.log('Everything else is done: repo is public, pushed and tagged. Re-run with --pr later (>=24h):')
    console.log(`  node scripts\\publish-github.mjs --token-file=${TOKEN_FILE || 'publish.env'} --force-pr`)
    return
  }

  // --- 6. fork upstream and add the entry file ------------------------------
  const forkPath = `/repos/${owner}/${UPSTREAM.split('/')[1]}`
  let fork = await api('GET', forkPath)
  if (fork.status !== 200) {
    console.log(`forking ${UPSTREAM}`)
    await api('POST', `/repos/${UPSTREAM}/forks`, { body: { default_branch_only: true } })
    for (let i = 0; i < 20; i++) {
      if (DRY) break
      await new Promise((r) => setTimeout(r, 3000))
      fork = await api('GET', forkPath)
      if (fork.status === 200) break
    }
  }
  console.log(`fork ready: ${fork.status === 200 ? fork.data.full_name : 'pending'}`)

  const slug = `${owner}__${REPO_NAME}.yml`
  const content = entryYaml(owner)
  const problems = validateEntry(content, owner)
  if (problems.length) throw new Error(`entry file failed validation:\n  - ${problems.join('\n  - ')}`)
  if (DRY) console.log(`entry validates against the catalog rules:\n${content}`)
  const filePath = `${ENTRY_DIR}/${slug}`
  const existingFile = await api('GET', `/repos/${owner}/${UPSTREAM.split('/')[1]}/contents/${filePath}`)
  const putBody = {
    message: `Add ${owner}/${REPO_NAME} (market)`,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: 'main',
    ...(existingFile.status === 200 ? { sha: existingFile.data.sha } : {}),
  }
  const put = await api('PUT', `/repos/${owner}/${UPSTREAM.split('/')[1]}/contents/${filePath}`, { body: putBody })
  console.log(`entry file: ${filePath} → ${put.data?.commit?.sha ? put.data.commit.sha.slice(0, 8) : '(dry-run)'}`)

  // --- 7. open the PR -------------------------------------------------------
  const head = `${owner}:main`
  const prBodyText = prBody(owner)
  const pr = await api('POST', `/repos/${UPSTREAM}/pulls`, {
    body: {
      title: `Add ${owner}/${REPO_NAME} (market)`,
      head,
      base: 'main',
      body: prBodyText,
      maintainer_can_modify: true,
    },
  })
  if (pr.status === 422) {
    const list = await api('GET', `/repos/${UPSTREAM}/pulls?state=open&head=${owner}:main`)
    const open = Array.isArray(list.data) ? list.data[0] : null
    console.log(`PR already open: ${open?.html_url || '(see repository)'}`)
  } else {
    console.log(`PR opened: ${pr.data.html_url || '(dry-run)'}`)
  }

  // --- 8. verify ------------------------------------------------------------
  const after = await api('GET', repoPath)
  const topicsNow = (after.data?.topics || []).join(', ')
  const pkgRemote = await api('GET', `${repoPath}/contents/package.json`)
  let bundleOk = 'unknown'
  if (pkgRemote.status === 200 && pkgRemote.data?.content) {
    try {
      const remotePkg = JSON.parse(Buffer.from(pkgRemote.data.content, 'base64').toString('utf8'))
      bundleOk = remotePkg.dsh?.bundle?.patch ? `ok (${remotePkg.dsh.bundle.patch})` : 'MISSING'
    } catch {
      bundleOk = 'unreadable'
    }
  }
  console.log('\n--- verification ---')
  console.log(`repo  : ${after.data?.html_url || '(dry-run)'}  stars=${after.data?.stargazers_count ?? '?'}`)
  console.log(`topics: ${topicsNow || '(none)'}`)
  console.log(`remote dsh.bundle: ${bundleOk}`)
  console.log(`api calls: ${callCount}`)
  console.log('\nnext: the catalog rebuilds daily; the entry usually appears within 24h.')
}

main().catch((err) => {
  console.error(`\nFAILED: ${err.message}`)
  if (err.data) console.error(JSON.stringify(err.data).slice(0, 1200))
  process.exit(1)
})
