import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { bracePlan } from '../src/braces.js'
import { blockFrames } from '../src/blockFrames.js'
import { shroudBanks } from '../src/shrouds.js'

const data = (path) => readFileSync(new URL('../public/ship/' + path, import.meta.url))
const J = JSON.parse(data('ship.json'))
const src = data('ropes.bin')
const F = new Float32Array(src.buffer, src.byteOffset, src.byteLength / 4)
const banks = shroudBanks(F)
const { runs, skip, routes, blocks } = bracePlan(F, J, banks)

// A conservative length of nearly coincident line above a shared deck
// belay. Crossings at an angle and short turns on pins are not overlaps.
function shared(lines) {
  const pairs = []
  for (let i = 0; i < lines.length; i++) {
    const { a, b, r } = lines[i]
    for (let j = 0; j < i; j++) {
      const { a: u, b: v, r: t } = lines[j]
      const gap = b.distanceTo(v)
      if (gap > r + t) continue
      const ab = a.clone().sub(b),
        uv = u.clone().sub(v),
        len = Math.min(ab.length(), uv.length())
      const diff = ab.normalize().distanceTo(uv.normalize())
      const pinch = Math.min(len, (r + t - gap) / Math.max(diff, 0.00001))
      if (pinch > 0.75) pairs.push({ b, v, pinch })
    }
  }
  return pairs
}
test('separate deck falls including adjacent non-brace lines', () => {
  const long = ({ a, b }) => a.y > 18 && b.y < 15
  const falls = []
  for (let i = 0; i < F.length; i += 12) {
    if (F[i + 8] || F[i + 9] || F[i + 10]) continue
    const row = {
      a: new Vector3().fromArray(F, i),
      b: new Vector3().fromArray(F, i + 4),
      r: F[i + 3],
      id: i / 12,
    }
    if (long(row)) falls.push(row)
  }
  const baseline = shared(falls)
  assert.ok(baseline.some((q) => q.pinch > 9.3 && q.b.x < 0))
  assert.ok(baseline.some((q) => q.pinch > 5.3 && q.b.x > 0))
  const resolved = falls.filter((q) => !skip.has(q.id)).concat(runs.filter(long))
  assert.deepEqual(shared(resolved), [])
  const broken = F.slice()
  broken[[...skip][0] * 12 + 10] = 0
  assert.throws(() => bracePlan(broken, J), /strop/)
})

test('both halves of each brace meet the same moving shell and carry its mast code', () => {
  assert.equal(routes.length, 22)
  const { n, a, q, c } = blockFrames(blocks)
  const block = (p, bone) => {
    for (let i = 0; i < n; i++) {
      if (c[i] !== bone || p.distanceTo(new Vector3().fromArray(a, 4 * i)) > 0.001) continue
      assert.ok(Math.abs(Math.hypot(...q.subarray(4 * i, 4 * i + 4)) - 1) < 1e-6)
      return true
    }
    return false
  }
  for (const r of routes) {
    const { s, k, arm, parts, guide, pendant } = r
    const name = r.name + '/' + s
    assert.equal(J.bones[k], r.name)
    assert.equal(Math.sign(arm.z), s)
    const bone = k >= 10 ? 12 : 0
    assert.ok(block(guide, bone), name)
    if (k === 11) {
      assert.ok(!pendant)
      assert.equal(parts[0].i, k)
      assert.equal(parts[0].a, arm)
    } else {
      const strop = runs.find((p) => p.a === arm && p.b === pendant)
      assert.equal(strop.i, k)
      assert.equal(strop.j, k)
      assert.ok(block(pendant, k), name)
      const legs = parts.filter((p) => p.a.distanceTo(pendant) < 0.05 || p.b.distanceTo(pendant) < 0.05)
      assert.equal(legs.length, 2, name)
      assert.equal(legs[0].j, k, name)
      assert.equal(legs[1].i, k, name)
      assert.ok(legs[0].b.distanceTo(legs[1].a) > legs[0].r * 2)
    }
    assert.equal(parts[0].i, k === 11 ? k : bone)
    const turn = parts.find((p) => p.b === guide)
    assert.equal(turn.j, bone)
    assert.equal(r.fall[0].i, bone)
    assert.equal(r.fall[0].a, guide)
    assert.ok(parts.at(-1).b.distanceTo(r.end) < 0.44, name)
  }
})

test('ship-specific belays and opposite-handed crossjack', () => {
  const belays = [
    '',
    'fore brace bitts',
    'second skid',
    'belfry',
    'main shroud 3',
    'poop cleat',
    'mizzen topsail bitts',
    'mizzen shroud 4',
    'mizzen shroud 5',
    'opposite quarterdeck pin 6',
    'outer taffrail',
    'middle taffrail',
  ]
  for (const { k, s, parts, end, belay, fall } of routes) {
    assert.equal(belays[k], belay)
    assert.equal(Math.sign(end.z), k === 9 ? -s : k === 11 ? 0 : s)
    if (k === 1) assert.ok(Math.abs(end.x - 0.36) < 0.01 && end.y > 8.4)
    if (k === 2) assert.ok(end.x === 10.6 && fall.at(-1).a.x > 11.8)
    if (k === 3) assert.ok(end.x > 13.2 && end.x < 13.3 && fall[1].a.x > 19)
    if (k === 5) assert.ok(Math.abs(fall[0].a.z) - Math.abs(fall[0].b.z) > 0.6)
    if (k === 6) assert.ok(Math.abs(end.x + 20.9) < 0.001)
    if (k === 7) {
      const actual = banks.get('mizzen/' + s).legs[3].at(end.y)
      assert.ok(actual.distanceTo(end) < 0.063)
      assert.ok(Math.abs(fall[1].a.z) > 2.65)
    }
    if (k === 9) {
      const a = parts[0].a
      assert.ok(
        banks
          .get('main/' + -s)
          .legs.at(-1)
          .at(a.y)
          .distanceTo(a) < 0.001
      )
      assert.ok(Math.abs(end.z) > 5.83 && Math.abs(end.z) < 5.91)
    }
    if (k > 9) assert.ok(end.x < -32.8 && end.y > 13.2)
  }
})

// Fit envelopes against the outer edges of the three measured tops.
// Clear upper lines can still strike the fascia at full brace or when
// the topsails are struck. Match the mast pivot and drop in Voyage.pose.
test('sweep working braces past all three tops with the yards set, reefed and struck', () => {
  const tops = [
    [21.42, 23.934, 2.02, 3.05],
    [-3.05, 26.04, 2.25, 3.58],
    [-20, 24.43, 2, 2.5],
  ]
  const up = new Vector3(0, 1, 0)
  for (const { k, s, parts, name } of routes) {
    // The mizzen upper yards return to the moving gaff, above the tops.
    if (k > 9) continue
    const m = J.masts[Math.floor((k - 1) / 4)],
      tier = name.split('_')[1]
    const height = m.yards[tier].z
    const offset = tier === 'c' ? 0 : tier === 't' ? m.o1 : m.o2
    const pivot = new Vector3(m.x - m.k * (height - m.zd) + offset, height, 0)
    const maxDrop = Math.max(
      0,
      { c: 0, t: 0.52 * (height - m.lm - 1), g: 0.55 * (height - m.tm - 0.5), r: 1.5 }[tier]
    )
    for (let j = -16; j <= 16; j++)
      for (const set of [0, 0.5, 1]) {
        const turn = (p, bone) => {
          if (!bone) return p
          const q = p
            .clone()
            .sub(pivot)
            .applyAxisAngle(up, Math.PI / 9 - j * 0.05)
            .add(pivot)
          q.y -= maxDrop * (1 - set)
          return q
        }
        for (const part of parts) {
          const a = turn(part.a, part.i),
            b = turn(part.b, part.j)
          for (const [x, y, w, z] of tops) {
            if (Math.min(a.y, b.y) > y || Math.max(a.y, b.y) < y) continue
            const depth = a.distanceTo(b) * part.sag
            let t = (y - a.y) / (b.y - a.y)
            for (let h = 0; h < 4; h++) t = (y - a.y + 4 * t * (1 - t) * depth) / (b.y - a.y)
            const p = a.clone().lerp(b, t)
            if (t > 0 && t < 1 && Math.abs(p.x - x) < w + 0.02 && Math.abs(p.z) < z + 0.04)
              assert.fail(JSON.stringify({ name, s, angle: j * 0.05, set, x, p }))
          }
        }
      }
  }
})
