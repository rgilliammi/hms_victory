// Compare two seam scans in the same ship frame, e.g. desktop and portable.
// Matching is conservative: use the same section and axis, then the nearest
// representative sample. Keep unmatched runs for manual review.
import { readFile, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const [, , first, second, output] = process.argv
assert(first && second && output, 'Usage: node qa/compare-seams.mjs first.json second.json new.csv')
const load = async (path) => JSON.parse(await readFile(path, 'utf8'))
const a = await load(first),
  b = await load(second)
const pairs = []
for (const left of a.hits)
  for (const right of b.hits) {
    if (left.view !== right.view || left.along !== right.along) continue
    const distance = Math.hypot(...left.xyz.map((x, i) => x - right.xyz[i]))
    if (distance <= 0.04 && Math.abs(left.width[1] - right.width[1]) <= Math.max(a.mm, b.mm) * 3)
      pairs.push({ left, right, distance })
  }
const used = new Set()
const rows = [
  [
    'Match',
    'View',
    'Axis',
    'X m',
    'Y m',
    'Z m',
    'First span mm',
    'Second span mm',
    'First min mm',
    'First max mm',
    'Second min mm',
    'Second max mm',
    'Sample offset mm',
    'First through fraction',
    'Second through fraction',
    'First meshes',
    'Second meshes',
  ],
]
function record(left, right, distance) {
  const h = left ?? right
  rows.push([
    left && right ? 'Both' : left ? 'First only' : 'Second only',
    h.view,
    h.along,
    ...h.xyz,
    left?.span,
    right?.span,
    left?.width[0],
    left?.width[1],
    right?.width[0],
    right?.width[1],
    distance === undefined ? '' : Math.round(distance * 1000),
    left?.open,
    right?.open,
    left?.parts.join(' / '),
    right?.parts.join(' / '),
  ])
}
for (const { left, right, distance } of pairs.sort((p, q) => p.distance - q.distance)) {
  if (used.has(left) || used.has(right)) continue
  used.add(left)
  used.add(right)
  record(left, right, distance)
}
for (const h of a.hits) if (!used.has(h)) record(h)
for (const h of b.hits) if (!used.has(h)) record(null, h)
const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"'
await writeFile(output, rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n', { flag: 'wx' })
console.log(a.mode, a.hits.length, b.mode, b.hits.length, 'Paired runs', used.size / 2)
