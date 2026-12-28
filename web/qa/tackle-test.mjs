import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { mount } from '../src/battery.js'
import { deckY } from '../src/deckLevel.js'
import { fallContact } from '../src/gunBay.js'
import { bindTackle, drawTackle, looseFall } from '../src/gunLines.js'
import { fitOut, reeve } from '../src/outfit.js'
import { purchase, tackleBlock } from '../src/tackle.js'
import plan from '../src/materials/gunGear.json' with { type: 'json' }

// Reuse measured anchor positions, including aftermost guns near the
// narrowing stern. Only the desktop viewer equips them with detailed blocks.
const bytes = gunzipSync(readFileSync(new URL('../src/materials/walkship.bin', import.meta.url)))
const { guns, ropes } = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE(0)))
bindTackle(guns, new Float32Array(bytes.buffer, bytes.byteOffset + bytes.length - ropes * 52, ropes * 13))
const V = (...args) => new T.Vector3(...args)
const a = new T.BufferAttribute(new Float32Array(ropes * 3), 3)
const b = a.clone()
const read = (attr, i) => V().fromBufferAttribute(attr, i)
const trace = (i, count) =>
  new T.CatmullRomCurve3([read(a, i), ...Array.from({ length: count }, (_, j) => read(b, i + j))])
for (const g of guns) {
  g.base.deckY = deckY
  g.live = new T.Matrix4()
  g.m = mount(g, 0, new T.Matrix4())
  if (g.k === 'gun') g.purchase = [purchase(g, -1, g.ends[1]), purchase(g, 1, g.ends[3])]
}
const target = guns.find((g) => g.name === 'MGD_P09')

test('fall pays out of the outer sheave, rides over the coil, then clears it', () => {
  const points = [target.purchase[0].tail]
  const lift = (p) => p.y - deckY(p.x, target.base.level, p.z)
  let length = 0
  let gap = Infinity
  let crossover = false
  looseFall(guns, (start, end, run) => {
    assert(start.equals(points.at(-1)))
    assert.equal(run, length)
    assert(lift(end) >= 0.01199)
    if (points.length >= 2)
      assert(
        end
          .clone()
          .sub(start)
          .angleTo(start.clone().sub(points.at(-2))) < 0.47
      )
    const edge = new T.Line3(start, end)
    for (let i = 1; i < points.length - 6; i++) {
      const p = points[i]
      const q = edge.closestPointToPoint(p, true, V())
      gap = Math.min(gap, q.distanceTo(p))
      // Compare the two centreline heights at each actual plan crossing.
      const prev = points[i - 1]
      const r = end.clone().sub(start),
        s = p.clone().sub(prev)
      const cross = (u, v) => u.x * v.z - u.z * v.x
      const offset = prev.clone().sub(start)
      const u = cross(offset, s) / cross(r, s),
        v = cross(offset, r) / cross(r, s)
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        assert(start.y + r.y * u - prev.y - s.y * v > 0.024)
        crossover = true
      }
    }
    points.push(end)
    length += start.distanceTo(end)
  })
  assert(gap >= 0.024 && crossover)
  assert(length > 4 && lift(points.at(-1)) < 0.013)
  assert(points.slice(0, -20).every((p) => p.distanceTo(points.at(-1)) > 0.095))
  const shade = fallContact(T, guns).geometry
  const pos = shade.attributes.position
  for (let i = 0; i < shade.index.count; i += 3) {
    const p = read(pos, shade.index.getX(i))
    const q = read(pos, shade.index.getX(i + 2))
    assert(p.distanceTo(q) < 0.09, 'contact strip bridges the raised turn')
  }
})

test('long-gun leads stay separated through recoil on both sides of every carriage', () => {
  let eyeGap = Infinity,
    leadGap = Infinity,
    ropeGap = Infinity
  for (const back of [0, 0.25, 0.6, 1, 1.25, 1.5, 1.75]) {
    for (const g of guns) mount(g, back, g.live)
    drawTackle(guns, a, b)
    for (const g of guns) {
      if (!g.purchase) continue
      const inv = g.live.clone().invert()
      for (const [side, s] of [-1, 1].entries()) {
        const rig = g.purchase[side]
        const k = g.first + 26 * side
        const heavy = trace(k, 14)
        assert(read(b, k + 13).distanceTo(g.ends[2 * side]) < 1e-5)
        assert(read(b, k + 21).distanceTo(g.ends[2 * side + 1]) < 1e-5)
        const drop = plan[g.name]?.[3][side] ?? 0
        const t = rig.tail
        assert(t.y - deckY(t.x, g.base.level, t.z) > drop + 0.02)
        // Sample the smoothed close-up lead where it goes through the eye.
        const centre = V(0.38, -0.247, s * 0.484)
        for (let j = -24; j <= 24; j++) {
          const p = heavy.getPoint((11 + j / 45) / 14).applyMatrix4(inv)
          p.sub(centre).applyAxisAngle(V(0, 1, 0), s * 0.16 - Math.PI / 2)
          const clearance = Math.hypot(p.z, Math.hypot(p.x, p.y) - 0.064) - 0.014
          eyeGap = Math.min(eyeGap, g.base.scale * clearance - 0.035)
        }
        const span = Array.from({ length: 37 }, (_, i) => heavy.getPoint((10 + i / 9) / 14))
        const falls = []
        for (const [lead, first] of rig.starts.entries()) {
          const offset = k + 14 + lead * 4
          assert(read(a, offset).distanceTo(first.clone().applyMatrix4(g.live)) < 1e-5)
          assert(read(b, offset + 3).distanceTo(rig.ends[lead]) < 1e-5)
          const path = trace(offset, 4).getPoints(40)
          const line = new T.Line3(),
            q = V()
          for (const p of path) {
            for (const other of falls) {
              for (let j = 1; j < other.length; j++) {
                line.set(other[j - 1], other[j])
                leadGap = Math.min(leadGap, line.closestPointToPoint(p, true, q).distanceTo(p))
              }
            }
            for (const v of span) ropeGap = Math.min(ropeGap, p.distanceTo(v))
          }
          falls.push(path)
        }
      }
    }
  }
  assert(eyeGap > 0, 'eye clearance ' + eyeGap)
  assert(leadGap > 0.024, 'fall spacing ' + leadGap)
  assert(ropeGap > 0.048, 'breeching to fall spacing ' + ropeGap)
})

test('only standard long guns use the new blocks and pierced iron eyes', () => {
  const list = [target, { ...target, trial: true }, guns.find((g) => g.k === 'carronade')].map((g) => {
    const copy = { ...g }
    delete copy.purchase
    return copy
  })
  reeve(list, [], [], [], [], () => 0)
  assert.deepEqual(
    list.map((g) => !!g.purchase),
    [true, false, false]
  )
  const body = new T.Group()
  fitOut(body, {}, { lids: [] }, deckY, list, () => 0)
  const returns = body.getObjectByName('Breeching returns')
  assert(returns && returns.geometry.attributes.position.array.every(Number.isFinite))
  for (const fixed of [null, list[0].purchase[0].fixed]) {
    let shells = 0,
      turns = 0
    tackleBlock(
      (type, geo) => {
        assert(geo.attributes.position.array.every(Number.isFinite))
        if (geo.type === 'LatheGeometry') shells++
        if (geo.type === 'TubeGeometry' && !geo.parameters.closed && type === 'wood') turns++
      },
      -1,
      fixed
    )
    assert.equal(shells, 2)
    assert.equal(turns, fixed ? 2 : 1)
  }
})

test('carriage hooks seat against the ring on either cheek', () => {
  for (const side of [-1, 1]) {
    let hook
    tackleBlock((type, geo) => {
      if (type === 'metal' && geo.type === 'TubeGeometry') hook = geo.parameters
    }, side)
    const points = hook.path.getPoints(128)
    const gap = Math.min(
      ...points.map((p) => {
        const r = Math.hypot(p.x - 0.15, p.y + 0.455) - 0.061
        return Math.hypot(r, p.z - side * 0.457) - hook.radius - 0.014
      })
    )
    assert(gap >= 0 && gap < 0.001)
    assert(points.some((p) => p.z * side < 0.44) && points.some((p) => p.z * side > 0.476))
  }
})
