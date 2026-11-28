#!/usr/bin/env node
/**
 * Publish dsh-stock-signal without a local npm CLI.
 *
 *   node scripts/publish-npm.mjs --dry-run     # pack + validate only
 *   NPM_TOKEN=... node scripts/publish-npm.mjs # really publish
 *
 * The tarball is built here (npm-compatible `package/` prefix + gzip) and PUT to
 * the registry with the classic `_attachments` document shape.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const dryRun = process.argv.includes('--dry-run')
const tag = 'latest'

/* optional KEY=VALUE file so the token never has to be pasted into a shell or chat */
const tokenFileArg = process.argv.find(a => a.startsWith('--token-file='))
if (tokenFileArg) {
  const path = tokenFileArg.slice('--token-file='.length).replace(/^["']|["']$/g, '')
  const text = readFileSync(path, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  console.log(`token file  ${path}`)
}

/* ---------- collect files the way npm does ---------- */
const ALWAYS = ['package.json', 'README.md', 'LICENSE', 'CHANGELOG.md']
const files = []
function walk(abs, rel) {
  const st = statSync(abs)
  if (st.isDirectory()) {
    for (const name of readdirSync(abs).sort()) {
      if (name.startsWith('.')) continue
      walk(join(abs, name), rel ? `${rel}/${name}` : name)
    }
    return
  }
  files.push({ abs, rel })
}
for (const entry of new Set([...(pkg.files ?? []), ...ALWAYS])) {
  try { walk(join(ROOT, entry), entry) } catch { throw new Error(`files entry missing: ${entry}`) }
}
files.sort((a, b) => a.rel.localeCompare(b.rel))

/* ---------- minimal ustar writer ---------- */
function header(name, size, mode = 0o644) {
  const h = Buffer.alloc(512, 0)
  h.write(name, 0, 100, 'utf8')
  h.write(mode.toString(8).padStart(7, '0') + '\0', 100, 8, 'ascii')
  h.write('0000000\0', 108, 8, 'ascii')
  h.write('0000000\0', 116, 8, 'ascii')
  h.write(size.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii')
  h.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0', 136, 12, 'ascii')
  h.write('        ', 148, 8, 'ascii')
  h.write('0', 156, 1, 'ascii')
  h.write('ustar\0', 257, 6, 'ascii')
  h.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of h) sum += byte
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii')
  return h
}
const blocks = []
for (const f of files) {
  const data = readFileSync(f.abs)
  const name = `package/${f.rel}`
  if (Buffer.byteLength(name) > 100) throw new Error(`path too long for ustar: ${name}`)
  blocks.push(header(name, data.length))
  blocks.push(data)
  const pad = (512 - (data.length % 512)) % 512
  if (pad) blocks.push(Buffer.alloc(pad, 0))
}
blocks.push(Buffer.alloc(1024, 0))
const tarball = gzipSync(Buffer.concat(blocks), { level: 9 })
const shasum = createHash('sha1').update(tarball).digest('hex')
const integrity = 'sha512-' + createHash('sha512').update(tarball).digest('base64')

/* ---------- assemble the publish document ---------- */
const tarballName = `${pkg.name.replace(/^@[^/]+\//, '')}-${pkg.version}.tgz`
const manifest = {
  ...pkg,
  _id: `${pkg.name}@${pkg.version}`,
  _nodeVersion: process.versions.node,
  dist: {
    tarball: `https://registry.npmjs.org/${pkg.name}/-/${tarballName}`,
    shasum,
    integrity,
  },
}
const doc = {
  _id: pkg.name,
  name: pkg.name,
  description: pkg.description,
  'dist-tags': { [tag]: pkg.version },
  versions: { [pkg.version]: manifest },
  access: 'public',
  _attachments: {
    [tarballName]: {
      content_type: 'application/octet-stream',
      data: tarball.toString('base64'),
      length: tarball.length,
    },
  },
}

console.log(`package      ${pkg.name}@${pkg.version}`)
console.log(`files        ${files.length}`)
for (const f of files) console.log('  ' + f.rel)
console.log(`tarball      ${tarball.length} bytes  sha1 ${shasum.slice(0, 12)}…`)
console.log(`integrity    ${integrity.slice(0, 32)}…`)

if (dryRun) {
  const outArg = process.argv.find(a => a.startsWith('--out='))
  if (outArg) {
    const { writeFileSync } = await import('node:fs')
    writeFileSync(outArg.slice(6), tarball)
    console.log(`\nwrote ${outArg.slice(6)}`)
  }
  console.log('\n--dry-run: nothing sent. Set NPM_TOKEN to publish.')
  process.exit(0)
}

const token = process.env.NPM_TOKEN
const registry = (process.env.NPM_REGISTRY ?? 'https://registry.npmjs.org').replace(/\/$/, '')
if (!token) {
  console.error('\nNPM_TOKEN is not set. Create a token at https://www.npmjs.com/settings/<user>/tokens (type: Automation) and either:')
  console.error('  NPM_TOKEN=npm_xxx node scripts/publish-npm.mjs')
  console.error('  node scripts/publish-npm.mjs --token-file=publish.env   # file with NPM_TOKEN=npm_xxx')
  process.exit(2)
}

const res = await fetch(`${registry}/${pkg.name}`, {
  method: 'PUT',
  headers: {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    accept: 'application/json',
    'user-agent': 'dsh-stock-signal-publisher/1.0',
  },
  body: JSON.stringify(doc),
  signal: AbortSignal.timeout(180000),
})
const text = await res.text()
console.log(`\nPUT ${registry}/${pkg.name} -> ${res.status}`)
if (!res.ok) {
  console.error(text.slice(0, 2000))
  process.exit(1)
}
console.log(text.slice(0, 400))
console.log(`\npublished ${pkg.name}@${pkg.version}. Verify with: curl -s ${registry}/${pkg.name} | head -c 300`)
