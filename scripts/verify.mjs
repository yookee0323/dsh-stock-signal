#!/usr/bin/env node
// Offline verification of the published package: no token, no network, no DSH.
// Run locally with:  node scripts/verify.mjs
// In CI it runs on every push (see .github/workflows/ci.yml).

import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const at = (...p) => join(ROOT, ...p)

let failures = 0
const ok = (label, condition, extra = '') => {
  const pass = condition === true
  if (!pass) failures += 1
  console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${extra ? ` - ${extra}` : ''}`)
  return pass
}

// ---------------------------------------------------------------- package.json
const pkg = JSON.parse(readFileSync(at('package.json'), 'utf8'))
console.log('package  %s@%s', pkg.name, pkg.version)
ok('name is dsh-stock-signal', pkg.name === 'dsh-stock-signal', pkg.name)
ok('type is module', pkg.type === 'module')
ok('dsh.bundle.patch declared', Boolean(pkg.dsh?.bundle?.patch), pkg.dsh?.bundle?.patch ?? 'missing')
ok('dsh.client.platform is web', pkg.dsh?.client?.platform === 'web')
ok('no private flag', pkg.private !== true)
ok('no placeholder owner left', !JSON.stringify(pkg).includes('YOUR_GITHUB_USER'))
ok('engines.node >= 20', String(pkg.engines?.node ?? '').includes('20'), pkg.engines?.node ?? 'missing')
ok('engines.dsh declared', Boolean(pkg.engines?.dsh), pkg.engines?.dsh ?? 'missing')

const files = Array.isArray(pkg.files) ? pkg.files : []
ok('files[] lists the runtime entry points', ['index.js', 'client.js', 'cordis.patch.yml', 'locale', 'docs', 'icon.svg'].every((f) => files.includes(f)), files.join(', '))

const missing = files.filter((entry) => !existsSync(at(entry)))
ok('every files[] entry exists on disk', missing.length === 0, missing.join(', '))

const patch = readFileSync(at('cordis.patch.yml'), 'utf8')
ok('cordis.patch.yml references the package name', patch.includes(pkg.name))

// ------------------------------------------------------------------ meta + docs
const meta = pkg.meta ?? {}
ok('meta.title present', typeof meta.title === 'string' && meta.title.trim().length > 0, meta.title)
ok('meta.description present', typeof meta.description === 'string' && meta.description.trim().length > 0)
const detailPath = at(String(meta.detail ?? ''))
const detailSize = existsSync(detailPath) ? statSync(detailPath).size : 0
ok('meta.detail points at a real file', detailSize > 0, `${meta.detail} (${detailSize} B)`)
ok('meta.detail under 1 MiB', detailSize > 0 && detailSize <= 1024 * 1024, `${detailSize} B`)

const iconBytes = existsSync(at('docs/icon-180.png')) ? statSync(at('docs/icon-180.png')).size : 0
ok('docs/icon-180.png under 256 KiB', iconBytes > 0 && iconBytes <= 256 * 1024, `${iconBytes} B`)

// --------------------------------------------------------------------- locales
const zh = JSON.parse(readFileSync(at('locale/zh.json'), 'utf8'))
const en = JSON.parse(readFileSync(at('locale/en.json'), 'utf8'))
const flat = (obj, prefix = '', out = []) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, key, out)
    else out.push(key)
  }
  return out
}
const zhKeys = flat(zh).sort()
const enKeys = flat(en).sort()
ok('zh/en locale key sets match', JSON.stringify(zhKeys) === JSON.stringify(enKeys), `${zhKeys.length} vs ${enKeys.length}`)
ok('locale meta.title present (zh/en)', Boolean(zh.meta?.title && en.meta?.title))
const mojibake = /[\uE000-\uF8FF\uFFFD]/
ok('no mojibake in locale titles', !mojibake.test(`${zh.meta?.title}${en.meta?.title}`))

// ----------------------------------------------------------------- module syntax
const libDir = at('lib')
const libModules = existsSync(libDir)
  ? readdirSync(libDir).filter((f) => f.endsWith('.js')).sort().map((f) => `lib/${f}`)
  : []
const hostModules = ['index.js', ...libModules]
for (const file of hostModules) {
  try {
    await import(pathToFileURL(at(file)).href)
    ok(`parses and imports: ${file}`, true)
  } catch (error) {
    ok(`parses and imports: ${file}`, false, String(error?.message ?? error).split('\n')[0])
  }
}
try {
  // client.js is a classic script: the factory body must compile.
  new Function(readFileSync(at('client.js'), 'utf8'))
  ok('parses: client.js', true)
} catch (error) {
  ok('parses: client.js', false, String(error?.message ?? error).split('\n')[0])
}

// ------------------------------------------------------------- tool + route surface
const host = await import(pathToFileURL(at('index.js')).href)
ok('plugin name is stock-signal', host.name === 'stock-signal', host.name)
ok('injects tools + webServer', JSON.stringify(host.inject) === JSON.stringify(['tools', 'webServer']), JSON.stringify(host.inject))

const quiet = { info() {}, warn() {}, error() {}, debug() {} }

// HTTP surface, driven directly - no server, no network.
const handler = host.createRouteHandler(quiet)
const health = await handler(new Request('http://127.0.0.1:9/stock-signal/health', { headers: { host: '127.0.0.1:9' } }))
const healthBody = await health.json()
ok('GET /stock-signal/health is 200 ok', health.status === 200 && healthBody.ok === true, `${health.status} ${healthBody?.data?.route}`)
ok('health reports the prefix route', healthBody?.data?.route === '/stock-signal', healthBody?.data?.route)

const crossSite = await handler(new Request('http://127.0.0.1:9/stock-signal/health', { headers: { host: '127.0.0.1:9', 'sec-fetch-site': 'cross-site' } }))
ok('cross-site request is refused', crossSite.status === 403, String(crossSite.status))

const crossOrigin = await handler(new Request('http://127.0.0.1:9/stock-signal/health', { headers: { host: '127.0.0.1:9', origin: 'https://evil.example' } }))
ok('foreign origin is refused', crossOrigin.status === 403, String(crossOrigin.status))

const unknown = await handler(new Request('http://127.0.0.1:9/stock-signal/nope', { headers: { host: '127.0.0.1:9' } }))
ok('unknown tail is 404', unknown.status === 404, String(unknown.status))

// apply() wiring, against a fake Cordis context.
const registered = { tools: [], routes: [], provided: {}, effects: 0 }
const ctx = {
  provide(name, value) {
    registered.provided[name] = value
  },
  effect(fn) {
    registered.effects += 1
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  tools: {
    register(tool) {
      registered.tools.push(tool)
      return () => {}
    },
  },
  get(service) {
    if (service !== 'webServer') return undefined
    return {
      register(spec) {
        registered.routes.push(spec)
        return () => {}
      },
    }
  },
}
host.apply(ctx)
ok('apply() registers exactly one tool', registered.tools.length === 1, String(registered.tools.length))
const tool = registered.tools[0] ?? {}
ok('tool is named stock_signal', tool.name === 'stock_signal', tool.name)
ok('tool schema requires symbol', Array.isArray(tool.parameters?.required) && tool.parameters.required.includes('symbol'), JSON.stringify(tool.parameters?.required ?? []))
ok('tool schema enumerates periods', JSON.stringify(tool.parameters?.properties?.period?.enum) === JSON.stringify(['day', 'week', 'month']))
ok('tool declares a text renderer', typeof tool.output?.render === 'function')
ok('apply() registers the panel route', registered.routes.length === 1 && registered.routes[0].kind === 'prefix' && registered.routes[0].path === '/stock-signal', JSON.stringify(registered.routes.map((r) => r.path)))
ok('apply() exposes the stockSignal service', typeof registered.provided.stockSignal?.analyze === 'function')

// -------------------------------------------------------------------- tarball
const build = spawnSync(process.execPath, ['scripts/publish-npm.mjs', '--dry-run'], {
  cwd: ROOT,
  encoding: 'utf8',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
})
ok('publish-npm --dry-run exits 0', build.status === 0, String(build.error?.message ?? `exit ${build.status}`))
const out = `${build.stdout ?? ''}${build.stderr ?? ''}`
const counted = /files\s+(\d+)/.exec(out)
ok('tarball contains the shipped files', Number(counted?.[1] ?? 0) >= 20, `${counted?.[1] ?? '?'} files`)
const size = /tarball\s+(\d+) bytes/.exec(out)
const sha1 = /sha1\s+([0-9a-f]{8,40})/.exec(out)
ok('tarball size is printed', Boolean(size), `${size?.[1] ?? '?'} bytes`)
ok('tarball sha1 is printed', Boolean(sha1), sha1?.[1] ?? '?')

console.log('')
if (failures) {
  console.log(`${failures} check(s) failed`)
  process.exit(1)
}
console.log('all checks passed')
