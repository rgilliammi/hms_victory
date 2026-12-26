// Run with node web/qa/rigging-test.mjs after changing the hull or climbing paths.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { MathUtils, Vector3 } from 'three'
import { shroudPath, moveRig, jumpFromRig } from '../src/ladders.js'
import { Walker } from '../src/walk.js'

const file = (name) => readFileSync(new URL('../' + name, import.meta.url))
const ship = JSON.parse(file('public/ship/ship.json'))
const hull = file('public/ship/hull.bin')
const bits = gunzipSync(file('public/ship/passages.vox'))
const mesh = gunzipSync(file('src/materials/walkship.bin'))
const { collision } = JSON.parse(mesh.toString('utf8', 4, 4 + mesh.readUInt32LE(0)))
for (const q of collision) bits[q >> 3] |= 1 << (q & 7)
const walker = new Walker(bits, gunzipSync(file('public/ship/solid.vox')))
let paths = 0
for (const mast of ship.masts) {
  const x = mast.x - 2.4,
    deck = mast.name === 'mizzen' ? 'POOP' : 'QD'
  const y = ship.decks[deck] + (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2) + 0.16
  const column = Math.round(((x + 33) * 255) / 64),
    row = Math.round(((y + 0.6 + 8) * 63) / 20)
  const h = hull.readFloatLE(4 * (row * 256 + column))
  for (const side of [1, -1]) {
    let approaches = 0
    for (const dx of [-1.4, -1, -0.5, 0, 0.5, 1, 1.4])
      for (const inset of [2, 1.7, 1.35, 1, 0.55]) {
        if (!walker.put(x + dx, y, side * (h - inset))) continue
        const p = walker.p
        if (Math.abs(p.x - x) >= 1.48 || Math.abs(p.y - y) >= 0.58 || side * p.z <= h - 2.05) continue
        const curve = shroudPath(mast, side, h, y, p)
        const start = new Vector3().copy(p),
          length = curve.getLength()
        const count = Math.ceil(length / (1.8 * 0.016))
        let prev = start
        for (let i = 0; i <= count; i++) {
          const q = curve.getPointAt(i / count)
          assert(q.distanceTo(prev) < 0.031, 'Sudden movement entering ' + mast.name)
          const eye = MathUtils.lerp(walker.eye, 1.45, MathUtils.smoothstep((length * i) / count, 0, 2))
          assert(
            !walker.at(q.x, q.y + eye, q.z),
            mast.name + ' camera obstructed at ' + [q.x, q.y + eye, q.z]
          )
          prev = q
        }
        assert(curve.getPointAt(0).distanceTo(start) < 1e-6)
        const c = { C: curve, m: mast, s: side, L: length, d: length / 2 }
        const hold = moveRig(c, 0, 0, 0.1, 3, 0)
        assert(hold.distanceTo(moveRig(c, 0, 0, 0.1, 3, 0)) < 1e-6)
        assert(Math.abs(moveRig(c, 0, 1, 0.1, 3, 0).x - hold.x) > 0.1)
        c.d = length - 0.01
        const atTop = moveRig(c, 1, 0, 0.016, 3, 0).clone()
        assert(c.platform)
        assert(atTop.distanceTo(moveRig(c, 0, 0, 0.1, 3, 0)) < 1e-6)
        assert(moveRig(c, 1, 0, 0.1, 3, 0).x > atTop.x)
        moveRig(c, -1, 0, 0.1, 3, 0)
        assert(!c.platform && c.d < length)
        for (const sign of [-1, 1]) {
          const test = { C: curve, m: mast, s: side, L: length, d: length / 2, grip: 0 }
          const before = moveRig(test, 0, 0, 0.016, 3, (sign * Math.PI) / 2)
          const after = moveRig(test, 0, 1, 0.09, 3, (sign * Math.PI) / 2)
          assert((after.x - before.x) * sign > 0.1, 'screen-right traverse')
          assert(moveRig(test, 0, -1, 0.09, 3, (sign * Math.PI) / 2).distanceTo(before) < 0.001)
          jumpFromRig(test, after)
          for (let j = 0; j < 120; j++) moveRig(test, 0, 0, 0.016, 3, 0)
          assert(test.done)
        }
        approaches++
      }
    assert(approaches > 0, 'No approach to ' + mast.name + ' side ' + side)
    console.log(mast.name, side, approaches, 'clear approaches')
    paths++
  }
}
assert.equal(paths, 6)

for (const s of [-1, 1]) {
  assert(walker.put(3, 3, 5.65 * s))
  for (const dir of [1, -1]) {
    for (let i = 0; i < 210; i++) {
      walker.step(0.016, 0, s * dir * 2.36, false)
      assert(!walker.outside(), 'Lost support at gangway')
    }
    assert(
      dir === 1 ? walker.p.z * s > 11.7 && walker.p.z * s < 12 : walker.p.z * s < 6.1,
      'Gangway blocked ' + walker.p.z
    )
  }
}
walker.p.z = 20
assert(walker.outside())
console.log('Gangways, jump descent and both traverse directions passed')
