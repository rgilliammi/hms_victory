import { Walker } from '../src/walk.js'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { deckY } from '../src/deckLevel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
// Sweep the footprint at half-voxel intervals, including the fringe of each
// aisle. Replay the full approach backwards without teleporting or rescue.
const w = new Walker(gunzipSync(readFileSync(new URL('../public/ship/passages.vox', import.meta.url))))
for (const [name, level, x0, x1, z0, z1] of [
  ['poop', 9.45, -31, -16, -5, 5],
  ['quarter', 7.25, -28, 27, -6.5, 6.5],
  ['upper', 5.1, -28, 26, -6.5, 6.5],
  ['middle', 2.9, -29, 25, -6.5, 6.5],
  ['lower', 0.62, -27, 24, -6.5, 6.5],
  ['orlop', -1.75, -26, 22, -5, 5],
  ['hold', -6.15, -19, 17, -3, 3],
]) {
  test(`Retrace grounded approaches on ${name}`, () => {
    let bad = 0,
      high = 0,
      n = 0,
      example = []
    for (let x = x0; x < x1; x += 0.65)
      for (let z = z0; z < z1; z += 0.65) {
        let ref = level < -5 ? level : deckY(x, level, z),
          y = w.stable(x, ref, z, 1.34)
        if (y === null) continue
        for (let [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          n++
          Object.assign(w.p, { x, y, z })
          w.crouch = false
          w.vx = w.vz = 0
          for (let j = 0; j < 30; j++) {
            w.vx = dx
            w.vz = dz
            w.step(0.03125, dx, dz, false)
          }
          let ex = { ...w.p },
            d = Math.hypot(x - ex.x, z - ex.z)
          if (ex.y - ref > 0.51) high++
          for (let j = 0; j < Math.round(d * 32); j++) {
            w.vx = -dx
            w.vz = -dz
            w.step(0.03125, -dx, -dz, false)
          }
          if (Math.hypot(w.p.x - x, w.p.z - z) > 0.05) {
            bad++
            if (example.length < 2) example.push([x, y, z, dx, dz, ex.y, w.p.y].map((x) => +x.toFixed(3)))
          }
        }
      }
    assert(n > 500)
    assert.equal(bad, 0, JSON.stringify(example))
    if (name === 'hold') assert.equal(high, 0)
  })
}
test('release crouch under a hammock and retreat without jumping or recovery', () => {
  const player = new Walker(new Uint8Array(w.g.length))
  player.at = (x, y) => y < 0 || (x > 0.25 && y > 1.04 && y < 1.32)
  player.crouch = true
  for (let i = 0; i < 60; i++) player.step(1 / 60, 1, 0, false)
  assert(player.p.x > 0.8)
  player.crouch = false
  for (let i = 0; i < 90; i++) player.step(1 / 60, -1, 0, false)
  assert(player.p.x < 0 && player.eye > 1.45)
})

for (const z of [-3.15, 3.15])
  test('roundhouse return ' + z, () => {
    const p = new Walker(gunzipSync(readFileSync(new URL('../public/ship/passages.vox', import.meta.url))))
    const x = 24
    const y = p.stable(x, deckY(x, 5.1, z), z, 1.34)
    assert.notEqual(y, null)
    Object.assign(p.p, { x, y, z })
    p.crouch = true
    for (let i = 0; i < 125; i++) p.step(1 / 60, 1, 0, false)
    assert(p.p.x > 25.51, JSON.stringify(p.p))
    p.crouch = false
    for (let i = 0; i < 145; i++) p.step(1 / 60, -1, 0, false)
    assert(p.p.x < 24.25, JSON.stringify(p.p))
  })
