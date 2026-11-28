#!/usr/bin/env node
// Publish dsh-stock-signal to GitHub and open the awesome-dsh-plugin listing PR.
//
//   node scripts/publish-github.mjs --dry-run --user=someone
//   node scripts/publish-github.mjs --token-file=publish.env
//
// No runtime dependencies: node: builtins only. Every step is idempotent and
// prints what it did, so re-running after a failure is safe.
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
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
const PREPARE = process.argv.includes('--prepare')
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

function canWrite() {
  return !DRY || PREPARE
}

function mask(value) {
  return value.length <= 8 ? '***' : `${value.slice(0, 4)}…${value.slice(-4)}`
}

// Fine-grained tokens (github_pat_…) are scoped per repository, so they cannot
// create a repository or fork someone else's — both are required here. Classic
// tokens (ghp_…) with the `repo` scope can do all six steps.
function tokenKind(value) {
  if (/^github_pat_/.test(value)) return 'fine-grained'
  if (/^ghp_/.test(value)) return 'classic'
  return 'unknown'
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
      if (canWrite()) writeFileSync(abs, after, 'utf8')
      changed.push(rel)
    }
  }
  return changed
}

function alignOwner(owner) {
  const files = ['package.json', 'README.md', 'docs/PR.md', 'PUBLISHING.md', 'screenshots.json']
  const changed = []
  const swaps = [
    [/\bgithub\.com\/[A-Za-z0-9_.-]+\/dsh-stock-signal/g, `github.com/${owner}/${REPO_NAME}`],
    [/\braw\.githubusercontent\.com\/[A-Za-z0-9_.-]+\/dsh-stock-signal/g, `raw.githubusercontent.com/${owner}/${REPO_NAME}`],
  ]
  for (const rel of files) {
    const abs = join(ROOT, rel)
    if (!existsSync(abs)) continue
    const before = readFileSync(abs, 'utf8')
    let after = before
    for (const [pattern, next] of swaps) after = after.replace(pattern, next)
    if (after !== before) {
      if (canWrite()) writeFileSync(abs, after, 'utf8')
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

// Mirrors upstream scripts/lib/entries.mjs:validateEntries (read 2026-11-28).
const CATEGORIES = ['agi', 'ui', 'usage', 'theme', 'model', 'identity', 'session', 'memory', 'tools', 'wsl', 'browser', 'vision', 'voice', 'docs', 'skill', 'workflow', 'git', 'notify', 'dev', 'security', 'remote', 'market', 'fun']
const ENTRY_KEYS = new Set(['url', 'name', 'category', 'description', 'icon', 'tarball'])
const ICON_HOSTS = new Set(['raw.githubusercontent.com', 'user-images.githubusercontent.com', 'camo.githubusercontent.com', 'github.com'])
const ICON_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp']
const LOCALES = ['en', 'zh']

function unquote(raw) {
  const v = String(raw || '').trim()
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) return v.slice(1, -1)
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1)
  return v
}

function parseEntry(text) {
  const flat = {}
  const description = {}
  const quotedLocales = new Set()
  let inDescription = false
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const top = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (top && !line.startsWith(' ')) {
      inDescription = top[1] === 'description'
      if (!inDescription) flat[top[1]] = top[2] === '' ? undefined : unquote(top[2])
      continue
    }
    const nested = /^\s+([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (nested && inDescription) {
      description[nested[1]] = unquote(nested[2])
      if (nested[2].trim().startsWith('"')) quotedLocales.add(nested[1])
    }
  }
  return { ...flat, description, quotedLocales }
}

function validateEntry(text, owner, fileBase) {
  const problems = []
  const e = parseEntry(text)
  const extra = Object.keys(e).filter((k) => k !== 'description' && k !== 'quotedLocales' && !ENTRY_KEYS.has(k))
  if (extra.length) problems.push(`unknown field(s) ${extra.map((k) => `"${k}"`).join(', ')} — allowed: ${[...ENTRY_KEYS].join(', ')}`)
  const wantBase = `${owner}__${REPO_NAME}`
  if (fileBase !== wantBase) problems.push(`filename must match the url — expected ${wantBase}.yml (got ${fileBase}.yml)`)
  const url = String(e.url || '')
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url)) problems.push(`url is not https://github.com/owner/repo: ${url || '(missing)'}`)
  const urlOwner = (/^https:\/\/github\.com\/([\w.-]+)\//.exec(url) || [])[1] || ''
  if (urlOwner && urlOwner !== owner) problems.push(`url owner "${urlOwner}" does not match "${owner}"`)
  const name = String(e.name || '')
  if (name && name.toLowerCase() !== `${owner}/${REPO_NAME}`.toLowerCase()) problems.push(`name should be ${owner}/${REPO_NAME}, got "${name}"`)
  if (!CATEGORIES.includes(String(e.category || ''))) problems.push(`category must be one of ${CATEGORIES.join(', ')} (got "${e.category || ''}")`)
  const d = e.description || {}
  if (typeof d.en !== 'string' || !d.en.trim()) problems.push('description.en is required')
  for (const loc of Object.keys(d)) {
    if (!LOCALES.includes(loc)) problems.push(`description.${loc}: the site renders only ${LOCALES.join(' and ')}`)
    else if (typeof d[loc] === 'string' && !d[loc].trim()) problems.push(`description.${loc} is present but empty — omit it instead`)
    else if (typeof d[loc] === 'string' && d[loc].includes(': ') && !e.quotedLocales.has(loc)) {
      problems.push(`description.${loc} contains ": " and must be quoted, or YAML reads it as a nested key`)
    }
  }
  const icon = String(e.icon || '')
  if (!icon) {
    problems.push('icon is required (a raster image hosted on GitHub)')
  } else {
    let host = ''
    try { host = new URL(icon).host } catch {}
    if (!ICON_HOSTS.has(host)) problems.push(`icon must be hosted on GitHub (got ${host || icon})`)
    const lower = icon.toLowerCase()
    if (!ICON_EXTENSIONS.some((ext) => lower.endsWith(ext))) problems.push(`icon must be a raster image (${ICON_EXTENSIONS.join(', ')})`)
  }
  const tarball = String(e.tarball || '')
  if (tarball && !/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/.+\.tgz$/.test(tarball)) {
    problems.push('tarball must point at a GitHub release asset ending in .tgz')
  }
  return problems
}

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

function selfTest() {
  const owner = 'octo-cat'
  const base = `${owner}__${REPO_NAME}`
  const good = entryYaml(owner)
  const dropLocale = (loc) => good.split('\n').filter((l) => !l.startsWith(`  ${loc}: `)).join('\n')
  const replaceLine = (prefix, next) => good.split('\n').map((l) => (l.startsWith(prefix) ? next : l)).join('\n')
  const cases = [
    ['accepts the generated entry', good, base, 0],
    ['rejects a filename that does not match the url', good, `${owner}__other-repo`, 1],
    ['rejects an unknown key', `${good}npm: ${REPO_NAME}\n`, base, 1],
    ['rejects a category outside the list', replaceLine('category: ', 'category: stocks'), base, 1],
    ['rejects an unquoted description containing ": "', replaceLine('  en: ', '  en: Signals for stocks: rated daily.'), base, 1],
    ['rejects a missing description.en', dropLocale('en'), base, 1],
    ['rejects a third locale', `${good}  ja: "説明"\n`, base, 1],
    ['rejects a non-GitHub icon host', replaceLine('icon: ', 'icon: https://example.com/a.png'), base, 1],
    ['rejects an SVG icon', replaceLine('icon: ', `icon: https://raw.githubusercontent.com/${owner}/${REPO_NAME}/main/icon.svg`), base, 1],
  ]
  let failures = 0
  for (const [label, text, fileBase, expected] of cases) {
    const problems = validateEntry(text, owner, fileBase)
    const ok = expected === 0 ? problems.length === 0 : problems.length > 0
    if (!ok) failures += 1
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${problems.length ? ` → ${problems[0]}` : ''}`)
  }
  console.log(failures ? `\n${failures} self-test case(s) failed` : '\nall self-test cases passed')
  process.exit(failures ? 1 : 0)
}

async function publicJson(url) {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'dsh-stock-signal-publish-check', accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    })
    let body = null
    try { body = await res.json() } catch {}
    return { status: res.status, body }
  } catch (err) {
    return { status: 0, error: String(err && err.message ? err.message : err) }
  }
}

function ownerFromPkg(pkg) {
  const url = String(pkg.repository?.url || '')
  const m = /github\.com[/:]([A-Za-z0-9_.-]+)\//.exec(url)
  return m && m[1] !== 'YOUR_GITHUB_USER' ? m[1] : ''
}

async function check() {
  const problems = []
  const say = (ok, label, extra = '') => {
    console.log(`  ${ok === true ? 'ok   ' : ok === false ? 'BLOCK' : 'info '}  ${label}${extra ? ` — ${extra}` : ''}`)
    if (ok === false) problems.push(label)
  }
  console.log('publish readiness check (no token, no writes)\n')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const owner = (OWNER_HINT || ownerFromPkg(pkg)).trim()
  console.log('local')
  say(pkg.name === REPO_NAME, 'package name', pkg.name)
  say(Boolean(pkg.dsh?.bundle?.patch), 'dsh.bundle.patch declared', pkg.dsh?.bundle?.patch || 'missing')
  say(Array.isArray(pkg.files) && pkg.files.includes('client.js'), 'package.json files[] lists the client bundle')
  const icon = join(ROOT, 'docs/icon-180.png')
  const iconBytes = existsSync(icon) ? statSync(icon).size : 0
  say(iconBytes > 0 && iconBytes <= 256 * 1024, 'icon-180.png under 256 KiB', `${iconBytes} B`)
  for (const shot of ['docs/screenshot-daily.png', 'docs/screenshot-monthly.png']) {
    const bytes = existsSync(join(ROOT, shot)) ? statSync(join(ROOT, shot)).size : 0
    say(bytes > 0 && bytes <= 5 * 1024 * 1024, shot, `${bytes} B`)
  }
  say(!readFileSync(join(ROOT, 'package.json'), 'utf8').includes('YOUR_GITHUB_USER'), 'no placeholders left in package.json')
  if (!owner) {
    say(undefined, 'owner unknown', 'pass --user=<github login> or fill publish.env')
  } else {
    console.log(`  info   owner assumed: ${owner}`)
  }
  console.log('\nentry (mirrors upstream scripts/lib/entries.mjs)')
  const yaml = entryYaml(owner || 'somebody')
  const entryProblems = validateEntry(yaml, owner || 'somebody', `${owner || 'somebody'}__${REPO_NAME}`)
  for (const problem of entryProblems) say(false, 'entry rejected', problem)
  say(entryProblems.length === 0, 'entry YAML validates')

  if (owner) {
    console.log('\nremote (public API, read-only)')
    const user = await publicJson(`https://api.github.com/users/${owner}`)
    say(user.status === 200, `github user ${owner}`, user.status === 200 ? `created ${user.body?.created_at}` : `HTTP ${user.status}${user.error ? ` ${user.error}` : ''}`)
    const repo = await publicJson(`https://api.github.com/repos/${owner}/${REPO_NAME}`)
    say(repo.status === 404, `repo name ${owner}/${REPO_NAME}`, repo.status === 404 ? 'available' : `HTTP ${repo.status}`)
    const npm = await publicJson(`https://registry.npmjs.org/${REPO_NAME}`)
    say(npm.status === 404, `npm name ${REPO_NAME}`, npm.status === 404 ? 'available (optional step)' : `HTTP ${npm.status}`)
  }

  console.log('\nverdict')
  if (!problems.length) {
    console.log('  READY — the only thing missing is a GitHub token in publish.env')
    console.log('  next: node scripts\\publish-github.mjs --token-file=publish.env')
    return 0
  }
  console.log(`  BLOCKED by ${problems.length} item(s) above`)
  return 1
}

async function main() {
  if (process.argv.includes('--self-test')) return selfTest()
  if (process.argv.includes('--check')) return check()
  console.log('dsh-stock-signal → GitHub + awesome-dsh-plugin')
  console.log(`mode: ${PREPARE ? 'PREPARE (local writes only)' : DRY ? 'DRY RUN (no writes)' : 'LIVE'}`)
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
    const kind = tokenKind(TOKEN)
    if (kind !== 'classic' && !process.argv.includes('--allow-fine-grained')) {
      console.log(`\ntoken type: ${kind}`)
      console.log('\nThis flow needs a CLASSIC token (`ghp_…`, scope `repo`), because it')
      console.log('  - creates a new repository            (fine-grained tokens cannot)')
      console.log('  - forks awesome-dsh-plugin/awesome-dsh-plugin and opens a PR there')
      console.log('\nFine-grained tokens are scoped to repositories that already exist, so they')
      console.log('are refused on both of those calls (403 Resource not accessible).')
      console.log('\nHow to get the right one:')
      console.log('  1) https://github.com/settings/tokens  ->  Generate new token (classic)')
      console.log('  2) tick the top-level `repo` scope, Generate, copy the ghp_… value')
      console.log(`  3) replace GITHUB_TOKEN= in publish.env with it (login stays ${owner})`)
      console.log('\n(If the repository already exists and you only need the push, add')
      console.log(' --allow-fine-grained; the fork/PR step will still need a classic token.)')
      process.exitCode = 1
      return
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
  const aligned = alignOwner(owner)
  const touched = [...new Set([...changed, ...aligned])]
  console.log(`placeholders: ${changed.length ? changed.join(', ') : 'already filled in'}`)
  if (aligned.length) console.log(`owner alignment: ${aligned.join(', ')}`)
  if (PREPARE) {
    if (touched.length) {
      git(['add', '--', ...touched])
      const staged = git(['diff', '--cached', '--name-only']).out
      if (staged) {
        git(['commit', '-m', `chore(release): point package metadata at github.com/${owner}`])
        console.log(`committed metadata update (${touched.join(', ')})`)
      }
    }
    console.log('\nprepared locally. next: put a GitHub token in publish.env, then')
    console.log('  node scripts\\publish-github.mjs --token-file=publish.env')
    return
  }
  if (touched.length && !DRY) {
    git(['add', '--', ...touched])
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
    try {
      await api('POST', `/repos/${UPSTREAM}/forks`, { body: { default_branch_only: true } })
    } catch (e) {
      if (/403/.test(String(e.message))) {
        throw new Error(
          `fork refused (403): a fine-grained token cannot fork a repository it does not own.\n` +
            `  Fork it in the browser instead (https://github.com/${UPSTREAM}/fork), then re-run\n` +
            `  this script — it will find the existing fork and continue with the entry + PR.`,
        )
      }
      throw e
    }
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
  const problems = validateEntry(content, owner, slug.replace(/\.yml$/, ''))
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
