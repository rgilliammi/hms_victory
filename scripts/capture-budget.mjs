// Budget the flat output of sibling QA runs without touching unrelated directories.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { marker, pruneReviews, reviewSet, trackReview } from './review-retention.mjs'

const checkout = fs.realpathSync(fileURLToPath(new URL('../', import.meta.url)))

const MiB = 1024 ** 2

export function captureWriter(out, limit = Number(process.env.VICTORY_CAPTURE_MIB ?? 512)) {
  if (!Number.isFinite(limit) || limit <= 0) throw Error('Invalid capture budget in MiB')
  const parent = fs.realpathSync(path.dirname(path.resolve(out)))
  const relative = path.relative(checkout, parent)
  if (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
    throw Error('Choose a capture folder outside the checkout')
  const set = reviewSet()
  const target = path.join(parent, path.basename(path.resolve(out)))
  if (fs.existsSync(target)) throw Error('EEXIST: choose a new capture directory')
  pruneReviews(parent)
  let used = 0
  for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue
    const dir = path.join(parent, entry.name)
    if (!fs.existsSync(path.join(dir, marker))) continue
    for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
      if (file.isFile()) used += fs.statSync(path.join(dir, file.name)).size
    }
  }
  function check(bytes) {
    if (used + bytes > limit * MiB)
      throw Error(
        `Capture budget of ${limit} MiB exceeded in ${parent}. Review old runs or set VICTORY_CAPTURE_MIB.`
      )
    const { bavail, bsize } = fs.statfsSync(parent)
    if (bavail * bsize - bytes < 1024 * MiB) throw Error('Keep 1 GiB free for the system')
  }
  check(1)
  fs.mkdirSync(target)
  fs.writeFileSync(path.join(target, marker), '', { flag: 'wx' })
  const review = trackReview(target, set)
  return (name, data) => {
    if (name !== path.basename(name) || name.includes(':')) throw Error('Invalid capture filename')
    const bytes = Buffer.byteLength(data)
    check(bytes)
    fs.writeFileSync(path.join(target, name), data, { flag: 'wx' })
    review.record(name, data)
    used += bytes
  }
}
