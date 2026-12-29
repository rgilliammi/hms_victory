// A set can contain multiple sibling runs (e.g. before, after, report).
// Only the writer's own verified, flat review outputs are disposable.
import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

export const marker = '.victory-capture'
const schema = 'victory-review-v1'
const processSet = randomUUID()
const lifetime = 14 * 86400000
const identifier = /^[a-zA-Z0-9_-]{1,100}$/
const reviewFile = /\.(?:html?|jpe?g|png|webp|avif|json|csv|mp4|webm|gif|bin|log|txt|svg)$/i
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const flat = (name) => typeof name === 'string' && !/[\\/:\0]/.test(name) && reviewFile.test(name)

export function reviewSet() {
  const set = process.env.VICTORY_REVIEW_SET ?? processSet
  if (!identifier.test(set)) throw Error('Use a short alphanumeric review set ID with optional - or _')
  return set
}

function regular(file) {
  const stat = fs.lstatSync(file)
  return stat.isFile() && stat.nlink === 1
}

// Large movies should not require a second movie-sized allocation to expire.
function fileHash(file) {
  const digest = createHash('sha256')
  const buffer = Buffer.allocUnsafe(1024 * 1024)
  const fd = fs.openSync(file, 'r')
  try {
    let count
    while ((count = fs.readSync(fd, buffer)) > 0) digest.update(buffer.subarray(0, count))
    return digest.digest('hex')
  } finally {
    fs.closeSync(fd)
  }
}

function inspect(dir) {
  const file = path.join(dir, marker)
  if (!fs.existsSync(file) || !regular(file)) return
  const text = fs.readFileSync(file, 'utf8')
  if (!text) return // legacy marker
  let entry
  try {
    entry = JSON.parse(text)
  } catch {
    return
  }
  if (
    entry?.schema !== schema ||
    entry.dir !== dir ||
    typeof entry.set !== 'string' ||
    !identifier.test(entry.set) ||
    !Number.isSafeInteger(entry.created) ||
    entry.created <= 0 ||
    !Array.isArray(entry.files)
  )
    return
  return { ...entry, text }
}

function intact({ dir, files, text }) {
  if (fs.lstatSync(dir).isSymbolicLink() || fs.realpathSync(dir) !== dir) return false
  if (inspect(dir)?.text !== text || !files.length) return false
  const names = new Set(fs.readdirSync(dir))
  names.delete(marker)
  if (files.length !== names.size) return false
  return files.every((f) => {
    if (!flat(f?.name) || !names.delete(f.name)) return false
    const file = path.join(dir, f.name)
    return fs.existsSync(file) && regular(file) && fileHash(file) === f.sha256
  })
}

export function pruneReviews(parent, now = Date.now()) {
  const root = fs.realpathSync(parent)
  const groups = new Map()
  for (const d of fs.readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory() || d.isSymbolicLink()) continue
    const dir = path.join(root, d.name)
    if (fs.realpathSync(dir) !== dir) continue
    const item = inspect(dir)
    if (!item) continue
    if (!groups.has(item.set)) groups.set(item.set, { created: item.created, runs: [] })
    const group = groups.get(item.set)
    group.created = Math.min(group.created, item.created)
    group.runs.push(item)
  }
  const sorted = [...groups.values()]
    .filter((group) => group.runs.every((run) => run.files.length > 0))
    .sort((a, b) => b.created - a.created)
  const removed = []
  for (const [index, group] of sorted.entries()) {
    if (index < 2 && now - group.created < lifetime) continue
    if (!group.runs.every(intact)) {
      console.warn('Preserving changed review set', group.runs[0].set)
      continue
    }
    for (const { dir, files } of group.runs) {
      for (const { name } of files) fs.unlinkSync(path.join(dir, name))
      fs.unlinkSync(path.join(dir, marker))
      fs.rmdirSync(dir)
      removed.push(dir)
    }
  }
  return removed
}

export function trackReview(dir, set) {
  const files = []
  const created = Date.now()
  const file = path.join(dir, marker)
  const original = fs.lstatSync(file, { bigint: true })
  if (original.size !== 0n || !regular(file) || fs.realpathSync(dir) !== dir)
    throw Error('Expected fresh review marker')
  // A concurrent sweep must spare earlier siblings of an active comparison.
  const pending = JSON.stringify({ schema, dir, set, created, files: [] })
  fs.writeFileSync(file, pending)
  function finish() {
    process.off('exit', finish)
    if (!fs.existsSync(file)) return
    const current = fs.lstatSync(file, { bigint: true })
    if (
      current.ino !== original.ino ||
      !regular(file) ||
      fs.realpathSync(dir) !== dir ||
      fs.readFileSync(file, 'utf8') !== pending
    )
      return
    if (!files.length) {
      // An empty abandoned run cannot hold completed siblings forever.
      fs.writeFileSync(file, '')
      return
    }
    fs.writeFileSync(file, JSON.stringify({ schema, dir, set, created, files }))
    pruneReviews(path.dirname(dir))
  }
  process.once('exit', finish)
  return {
    finish,
    record(name, data) {
      files.push({ name, sha256: hash(data) })
    },
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw Error('Supply one review parent directory')
  for (const dir of pruneReviews(process.argv[2])) console.log('Expired review', dir)
}
