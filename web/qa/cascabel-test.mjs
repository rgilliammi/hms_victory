import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { mount, ordnance, tubeFinish } from '../src/battery.js'
import { capKey } from '../src/cascabel.js'
import { deckY } from '../src/deckLevel.js'
import { drawTackle } from '../src/gunLines.js'

const J = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
const V = (...p) => new T.Vector3(...p)

// The bight has the same local path through the eye on every gun. Check
// that invariant before using the smallest gun for the clearance test.
function lead() {
  const p = new T.BufferAttribute(new Float32Array(52 * 3), 3)
  const q = p.clone()
  let reference
  let scale = Infinity
  for (const { k, n, m } of J.guns) {
    if (k !== 'gun') continue
    const l = Math.hypot(m[0], m[2])
    const base = {
      x: m[12],
      z: m[14],
      dx: m[0] / l,
      dz: m[2] / l,
      scale: Math.hypot(...m.slice(0, 3)),
      level: J.decks[n.split('_')[0]] ?? J.decks.QD,
      deckY,
    }
    const gun = { k, first: 0, live: new T.Matrix4(), base }
    const fixed = mount(gun, 0, new T.Matrix4())
    gun.ends = [-1, 1].flatMap((s) =>
      [V(1.6, -0.24, s * 0.91), V(1.6, -0.46, s * 1.05)].map((a) => a.applyMatrix4(fixed))
    )
    scale = Math.min(scale, base.scale)
    for (const recoil of [0, 0.42, 0.86, 1.3, 1.75]) {
      mount(gun, recoil, gun.live)
      drawTackle([gun], p, q)
      const inverse = gun.live.clone().invert()
      for (const i of [0, 26]) {
        const path = [V().fromBufferAttribute(p, i)]
        for (let j = 0; j < 5; j++) path.push(V().fromBufferAttribute(q, i + j))
        for (const v of path) {
          v.applyMatrix4(inverse)
          if (i) v.z = -v.z
        }
        reference ??= path
        for (const [j, v] of path.entries())
          assert(v.distanceTo(reference[j]) < 0.00001, n + ' bight slipped')
      }
    }
  }
  return { reference, scale }
}

test('long guns carry the bight through a closed cast loop at both detail tiers', () => {
  const { reference, scale } = lead()
  // Use the largest strand crest with the full dressing allowance from breeching.js.
  const radius = 0.032 * 1.065 * 1.025
  const curve = new T.CatmullRomCurve3(reference)
  const samples = []
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 80; j++) {
      samples.push(reference[i].clone().lerp(reference[i + 1], j / 80), curve.getPoint((i + j / 80) / 5))
    }
  }
  const triangle = new T.Triangle()
  const point = V()
  const ray = new T.Ray(reference[0], V(0, 1, 0))
  for (const far of [false, true]) {
    const metal = new Map(ordnance(false, far)).get('metal')
    const { position: p, uv1 } = metal.attributes
    let gap = Infinity
    const hits = []
    for (let i = 0; i < p.count; i += 3) {
      if (p.getX(i) > 0 || Math.abs(uv1.getX(i) - tubeFinish) > 0.0001) continue
      triangle.a.fromBufferAttribute(p, i)
      triangle.b.fromBufferAttribute(p, i + 1)
      triangle.c.fromBufferAttribute(p, i + 2)
      if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, point)) hits.push(point.y)
      for (const v of samples) gap = Math.min(gap, triangle.closestPointToPoint(v, point).distanceTo(v))
    }
    assert(gap * scale > radius, 'Breeching cuts into iron')
    assert(
      Math.min(...hits) > 0.12 && Math.max(...hits) < 0.19 && Math.max(...hits) - Math.min(...hits) > 0.04
    )
  }
})

test('the base ring meets the breech all the way around', () => {
  const tri = new T.Triangle()
  const ray = new T.Ray()
  const hit = V()
  for (const far of [false, true]) {
    const { position: p, uv1 } = new Map(ordnance(false, far)).get('metal').attributes
    const lip = [],
      casting = []
    for (let i = 0; i < p.count; i += 3) {
      if (Math.abs(p.getX(i) + 0.045) > 0.05) continue
      if (Math.abs(uv1.getX(i) - tubeFinish) < 0.0001) casting.push(i)
      else if (Math.abs(uv1.getX(i) - 0.29) < 0.0001) {
        const edge = []
        for (let k = i; k < i + 3; k++)
          if (Math.abs(p.getX(k) + 0.045) < 0.0001) edge.push(V().fromBufferAttribute(p, k))
        if (edge.length === 2) lip.push(edge[0].lerp(edge[1], 0.5))
      }
    }
    assert.equal(lip.length, far ? 24 : 64)
    for (const point of lip) {
      // Start at the lip and shoot outwards. Daylight is visible when
      // the casting ends short of that radius.
      ray.set(point, V(0, point.y, point.z).normalize())
      assert(
        casting.some((i) => {
          tri.a.fromBufferAttribute(p, i)
          tri.b.fromBufferAttribute(p, i + 1)
          tri.c.fromBufferAttribute(p, i + 2)
          return ray.intersectTriangle(tri.a, tri.b, tri.c, false, hit)
        })
      )
    }
  }
})

test('both cap keys are tethered by interlocking links clear of the timber', () => {
  for (const side of [-1, 1]) {
    const parts = []
    capKey(side, 1.18, (g) => parts.push(g))
    const [, eye, , staple, ...links] = parts
    assert.equal(links.length, 9)
    for (const link of links) {
      const p = link.attributes.position
      for (let i = 0; i < p.count; i++) assert(side * p.getZ(i) > 0.409)
    }
    // The centre line of each ring must pass through the aperture of
    // its neighbour once. Measure in the plane of the receiving eye.
    const rings = [eye, ...links, staple].map((g) => {
      const { tubularSegments: n, tube } = g.parameters
      const { position: p, normal } = g.attributes
      return Array.from({ length: n }, (_, i) =>
        V().fromBufferAttribute(p, i).addScaledVector(V().fromBufferAttribute(normal, i), -tube)
      )
    })
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i]
      const plane = new T.Plane().setFromCoplanarPoints(a[0], a[a.length / 4], a[a.length / 2])
      const center = a[0].clone().lerp(a[a.length / 2], 0.5)
      let crossings = 0
      for (let j = 0; j < b.length; j++) {
        const cut = plane.intersectLine(new T.Line3(b[j], b[(j + 1) % b.length]), V())
        if (cut && cut.distanceTo(center) < 0.0145) crossings++
      }
      assert.equal(crossings, 1, 'Unlinked retainer at ' + i)
    }
  }
})
