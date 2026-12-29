import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { deckY } from '../src/deckLevel.js'
import { Walker } from '../src/walk.js'
import { pillarStations } from '../src/pillarStations.js'
import { hatchPillars } from '../src/framing.js'

test('paired pillars occupy free grid cells and stop both walking modes', () => {
  const raw = gunzipSync(readFileSync(new URL('../public/ship/passages.vox', import.meta.url)))
  const walker = new Walker(Uint8Array.from(raw))
  const original = Object.create(walker)
  original.g = raw
  const stations = []
  pillarStations((x, z, lo, hi) => {
    const y = deckY(x, lo, z)
    const top = deckY(x, hi, z)
    for (let k = y + 0.125; k < top - 0.38; k += 1 / 16) {
      for (const dx of [-0.105, -0.05, 0, 0.05, 0.105]) {
        for (const dz of [-0.105, -0.05, 0, 0.05, 0.105]) {
          assert.equal(original.at(x + dx, k, z + dz), 0, `Obstruction at ${x}, ${k}, ${z}`)
          assert.equal(walker.at(x + dx, k, z + dz), 1)
        }
      }
    }
    stations.push([x, y, z, top])
  })
  assert.equal(stations.length % 2, 0)
  const shafts = []
  const count = hatchPillars((type, g) => {
    if (g.type !== 'LatheGeometry') return
    assert.equal(type, 'paint')
    g.computeBoundingBox()
    shafts.push(g.boundingBox)
  })
  assert.equal(count, stations.length)
  assert.equal(shafts.length, count)
  stations.forEach(([x, y, z, top], i) => {
    const { min, max } = shafts[i]
    assert.ok(Math.abs(min.x + max.x - 2 * x) < 0.001 && Math.abs(min.z + max.z - 2 * z) < 0.001)
    assert.ok(min.y > y && max.y < top)
    assert.ok(stations.some(([a, b, c]) => a === x && y === b && z === -c))
  })
})
