// The miniature, tabletop and Quick Look models must come from the current ship.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'

const material = (name) => fs.readFileSync(new URL('../src/materials/' + name, import.meta.url))
const record = JSON.parse(fs.readFileSync(new URL('../../models/exports.json', import.meta.url)))

test('exports match the ship they were made from', () => {
  assert.deepEqual(Object.keys(record), ['walkship.bin', 'roadstead.bin', 'victory.usdz'])
  for (const [name, hash] of Object.entries(record))
    assert.equal(
      createHash('sha256').update(material(name)).digest('hex'),
      hash,
      `${name} differs from models/exports.json. Rebuild the models as models/README.md describes`
    )
})

test('the miniature shows the ship in her 1805 paint, whole and upright', () => {
  const data = gunzipSync(material('roadstead.bin')),
    low = [1e9, 1e9, 1e9],
    high = [-1e9, -1e9, -1e9],
    paint = new Map()
  let at = 0,
    faces = 0
  while (at < data.length) {
    const n = data.readUInt32LE(at),
      t = data.readUInt32LE(at + 4),
      colors = at + 8 + n * 9
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const x = data.readInt16LE(at + 8 + i * 6 + k * 2) / 450
        low[k] = Math.min(low[k], x)
        high[k] = Math.max(high[k], x)
      }
      const dye = [...data.subarray(colors + 3 * i, colors + 3 * i + 3)].join()
      paint.set(dye, (paint.get(dye) ?? 0) + 1)
    }
    for (let i = 0; i < t; i++) assert.ok(data.readUInt32LE(at + 8 + 12 * n + 4 * i) < n)
    faces += t / 3
    at += 8 + 12 * n + 4 * t
  }
  assert.equal(at, data.length)
  assert.ok(faces > 250e3 && faces < 420e3, `${faces} triangles`)
  // Metres from ensign to jib boom, keel to truck and across the yards.
  const size = high.map((x, k) => x - low[k])
  assert.ok(
    size[0] > 80 && size[0] < 100 && size[1] > 60 && size[1] < 75 && size[2] > 25 && size[2] < 40,
    size.join()
  )
  // Ochre strakes, black strakes and copper of the fitted hull.
  for (const dye of ['147,102,48', '4,4,5', '60,31,17']) assert.ok(paint.get(dye) > 500, `hull colour ${dye}`)
})
