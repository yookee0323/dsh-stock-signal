#!/usr/bin/env node
/**
 * Is this plugin in the DSH Market catalog yet?
 *
 * The market index is the npm package `dsh-plugin-catalog` (one `index.json`
 * inside the tarball, rebuilt daily). This script downloads the newest catalog,
 * looks for this plugin's entry and prints what the market card would show.
 *
 *   node scripts/check-listed.mjs
 *   node scripts/check-listed.mjs --owner=someone --repo=my-plugin
 *
 * Exit codes: 0 listed, 1 not listed yet, 2 could not reach the registry.
 * No token, no writes, read-only.
 */
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
for (const arg of args) {
  if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/check-listed.mjs [--owner=<login>] [--repo=<name>]')
    process.exit(0)
  }
}
const own = readFileSync(new URL('../package.json', import.meta.url), 'utf8')
const pkg = JSON.parse(own)
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const REPO = opt('repo') || pkg.name
const OWNER = opt('owner') || (pkg.repository?.url || '').match(/github\.com[/:]([^/]+)\//)?.[1] || ''
const WANT = OWNER ? `github.com/${OWNER}/${REPO}`.toLowerCase() : ''

if (!WANT) {
  console.error('cannot tell the repository owner; pass --owner=<login>')
  process.exit(2)
}

const REGISTRY = 'https://registry.npmjs.org'
const CATALOG = 'dsh-plugin-catalog'
const SITE = 'https://awesome-dsh-plugin.com'

function say(message) {
  console.log(message)
}

/**
 * The market site renders one page per plugin. It is rebuilt from the index on
 * its own schedule, so it can go live before or after the npm catalog does —
 * checking both tells you which half has caught up.
 */
async function sitePage() {
  const url = `${SITE}/p/${OWNER}/${REPO}/`
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'dsh-stock-signal-check' },
      signal: AbortSignal.timeout(15000),
    })
    return { url, status: res.status, live: res.ok }
  } catch (error) {
    return { url, status: `unreachable (${error.message})`, live: false }
  }
}

/** Read the `index.json` out of the catalog tarball. */
function indexFromTarball(buffer) {
  const tar = gunzipSync(buffer)
  let offset = 0
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '')
    const size = parseInt(header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim(), 8) || 0
    const body = tar.subarray(offset + 512, offset + 512 + size)
    if (name === 'package/index.json' || name === 'index.json') {
      return JSON.parse(body.toString('utf8'))
    }
    offset += 512 + Math.ceil(size / 512) * 512
  }
  throw new Error('index.json not found in the catalog tarball')
}

async function main() {
  const page = await sitePage()
  say(`site page: ${page.url}`)
  say(`site status: ${page.status}${page.live ? ' (LIVE)' : ''}`)
  say('')

  say(`catalog: ${REGISTRY}/${CATALOG}`)
  const meta = await fetch(`${REGISTRY}/${CATALOG}`, {
    headers: { 'user-agent': 'dsh-stock-signal-check' },
    signal: AbortSignal.timeout(20000),
  })
  if (!meta.ok) throw new Error(`registry said ${meta.status}`)
  const info = await meta.json()
  const latest = info['dist-tags']?.latest
  const version = info.versions?.[latest]
  if (!latest || !version?.dist?.tarball) throw new Error('catalog has no latest version')
  say(`latest catalog version: ${latest} (published ${info.time?.[latest] || 'unknown'})`)

  const tarball = await fetch(version.dist.tarball, {
    headers: { 'user-agent': 'dsh-stock-signal-check' },
    signal: AbortSignal.timeout(120000),
  })
  if (!tarball.ok) throw new Error(`tarball said ${tarball.status}`)
  const index = indexFromTarball(Buffer.from(await tarball.arrayBuffer()))
  const plugins = index.plugins || index.items || []
  say(`catalog entries: ${plugins.length}`)

  const SLUG = `${OWNER}/${REPO}`.toLowerCase()
  const repoHost = (entry) => String(entry.repository?.url || entry.url || '')
    .toLowerCase()
    .replace(/^git\+/, '')
    .replace(/\.git$/, '')
    .replace(/^https?:\/\//, '')
  const hit = plugins.find((entry) => repoHost(entry) === WANT)
    || plugins.find((entry) => String(entry.title || '').toLowerCase() === SLUG)
    || plugins.find((entry) => String(entry.name || '').toLowerCase() === SLUG)

  if (!hit) {
    say('')
    say(`NOT LISTED IN THE CATALOG YET — no entry for ${OWNER}/${REPO}`)
    say('the catalog rebuilds daily after the index PR is merged; re-run this check tomorrow')
    if (page.live) {
      say('')
      say('the market page is already live, though — the site caught up first')
      process.exit(0)
    }
    process.exit(1)
  }

  const newest = (hit.versions || []).at(-1) || {}
  say('')
  say('LISTED')
  say(`  title       : ${hit.title}`)
  say(`  category    : ${hit.metadata?.category || '(none)'}`)
  say(`  homepage    : ${hit.homepage || '(none)'}`)
  say(`  repository  : ${hit.repository?.url || '(none)'}`)
  say(`  version     : ${newest.version || '(none)'}  source=${newest.source?.type || '?'}  dsh=${newest.engines?.dsh || '?'}`)
  say(`  description : ${(hit.description?.en || '').slice(0, 120)}…`)
  process.exit(0)
}

main().catch((error) => {
  console.error(`cannot check the catalog: ${error.message}`)
  process.exit(2)
})
