import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { layCable } from '../src/joinery.js'
import { lowerBattery } from '../src/lowerBattery.js'
import { workshop } from '../src/battery.js'
import { lining } from '../src/broadside.js'
import { components } from '../src/components.js'
import { deckY } from '../src/deckLevel.js'
import { framing, hangingKnee } from '../src/framing.js'
import { gunGear } from '../src/gunGear.js'
import { orlopSide, seatKneeFeet } from '../src/orlopSide.js'

const J = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
const box = (g) => new T.Box3().setFromBufferAttribute(g.attributes.position)
const center = (g) => box(g).getCenter(new T.Vector3())

async function structure() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  function paint(group, name = 'W_paint') {
    const m = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === group)
      .getMesh()
      .listPrimitives()
      .find((q) => q.getMaterial().getName() === name)
    const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
    for (const [name, key] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = m.getAttribute(key)
      g.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return { material: 'paint', geometry: g }
  }
  const node = {
    Static_inside: { children: [paint('Static_inside')] },
    Static_outside: { children: [paint('Static_outside')] },
  }
  const tables = components(paint('Static_inside', 'W_deck').geometry).filter((b) =>
    b.size.every((v, i) => Math.abs(v - [0.62, 0.04, 2][i]) < 0.002)
  )
  return { node, tables, paint, liningAt: lining(node, { paint: 'paint' }) }
}

test('orlop lining follows both hull sides and stays inside the shell', async () => {
  const { liningAt } = await structure()
  let outside = 0,
    maxDepth = 0
  const add = (type, g) => {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const depth = liningAt(x, y, Math.sign(z)) - Math.abs(z)
      if (depth < 0) outside++
      maxDepth = Math.max(maxDepth, depth)
    }
  }
  const stats = orlopSide({ liningAt, add, deckY })
  assert.equal(stats.courses, 20)
  assert.equal(stats.gaps, 0)
  assert.equal(outside, 0)
  assert.equal(stats.braces, 52)
  assert.ok(maxDepth < 0.24)
})

test('the deckhead fits the export, clears the hatches and leaves room for the guns and loose gear', async () => {
  const { node, liningAt, tables } = await structure()
  const shop = workshop()
  const knees = []
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
  const ray = new T.Raycaster()
  const axis = new T.Vector3(1, 0, 0)
  for (const b of components(node.Static_inside.children[0].geometry)) {
    const [w, h, d] = b.size
    if (
      b.faces.length !== 12 ||
      Math.abs(w - 0.18) > 0.002 ||
      d < 0.998 ||
      d > 1.52 ||
      Math.abs(h - 1.01) > 0.003
    )
      continue
    const pieces = []
    if (!hangingKnee(b, { part: (...args) => pieces.push(shop.part(...args)) }, liningAt, tables)) continue
    const [crook, ...pins] = pieces
    const mesh = new T.Mesh(crook, material)
    const bounds = box(crook)
    for (const table of tables) {
      const envelope = new T.Box3(new T.Vector3(...table.lo), new T.Vector3(...table.hi))
      envelope.max.y += 0.24
      assert(!bounds.intersectsBox(envelope), 'Keep crook clear of the table and dishes')
    }
    knees.push({ mesh, bounds })
    const entry = Math.abs(b.mid[0] - 3) < 0.78 && b.hi[1] > 4 && b.hi[1] < 5
    assert.equal(pins.length, entry ? 2 : 4)
    if (entry) assert(bounds.min.y > 4.66, 'Do not lower the entry lintel')
    for (const pin of pins) {
      ray.set(center(pin).sub(axis), axis)
      const hits = ray.intersectObject(mesh, false)
      assert.equal(hits.length, 2, 'Bolt must pass through both cheeks')
      assert(hits[1].distance - hits[0].distance > 0.23)
    }
    for (const { m, k } of J.guns) {
      if (k !== 'gun' || m[13] < bounds.min.y - 0.4 || m[13] > bounds.max.y + 0.4) continue
      // Envelope of the barrel and trucks over the whole recoil stroke.
      const dx = b.mid[0] - m[12],
        dz = b.mid[2] - m[14]
      if (Math.abs(dx * m[0] + dz * m[2]) > 3.8) continue
      const clearance = Math.abs(dx * m[2] - dz * m[0]) / Math.hypot(m[0], m[2])
      assert(clearance > 0.94, 'Knee too close to the gun at ' + m[12])
    }
  }
  assert.equal(knees.length, 45)
  assert(
    knees.some(
      ({ bounds }) => bounds.min.x < 6.38 && bounds.max.x > 6.38 && bounds.min.z < -6 && bounds.max.y > 4
    )
  )
  const stats = framing({
    J,
    liningAt,
    add(type, geo, c, r, sky) {
      const b = box(geo),
        mid = center(geo)
      const over = [2.9, 5.1, 7.25].find((y) => Math.abs(deckY(mid.x, y, mid.z) - mid.y) < 0.25)
      assert(over)
      for (const [name, [aft, fore, half]] of Object.entries(J.hatches)) {
        if ((over === 7.25 && name !== 'aft') || (over === 5.1 && name === 'main')) continue
        assert(b.min.x > fore || b.max.x < aft || b.min.z > half || b.max.z < -half)
      }
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const gap = deckY(pos.getX(i), over, pos.getZ(i)) - pos.getY(i)
        assert(gap > 0.02 && gap < 0.22)
      }
      shop.part(type, geo, c, r, 0, sky)
    },
  })
  assert.deepEqual(stats, { carlings: 384, ledges: 1279 })
  const [[, geometry]] = shop.finish()
  assert(geometry.attributes.position.count / 3 < 60000)
  const guns = J.guns.map(({ n, k, m }) => {
    const deck = n.split('_')[0],
      scale = Math.hypot(...m.slice(0, 3)),
      norm = Math.hypot(m[0], m[2])
    const base = { x: m[12], z: m[14], dx: m[0] / norm, dz: m[2] / norm, scale, level: J.decks[deck], deckY }
    const matrix = new T.Matrix4().fromArray(m)
    const ends = [-1, 1].flatMap((v) => [
      new T.Vector3(1.6, -0.24, v * 0.91).applyMatrix4(matrix),
      new T.Vector3(1.6, -0.46, v * 1.05).applyMatrix4(matrix),
    ])
    return { name: n, k, deck, base, m: matrix, ends, studs: ends }
  })
  const gear = workshop()
  gunGear({
    node: { Static_inside: { children: [] } },
    M: {},
    J,
    deckY,
    guns,
    liningAt,
    add(type, g, c, r, sky, metal) {
      const bounds = box(g),
        p = g.attributes.position
      for (const knee of knees) {
        if (!bounds.intersectsBox(knee.bounds)) continue
        for (let i = 0; i < p.count; i++) {
          const v = new T.Vector3().fromBufferAttribute(p, i)
          if (!knee.bounds.containsPoint(v)) continue
          ray.set(v, axis)
          assert.equal(
            ray.intersectObject(knee.mesh, false).length % 2,
            0,
            'Loose gear inside knee at ' + v.toArray()
          )
        }
      }
      return gear.part(type, g, c, r, metal, sky)
    },
  })
})

test('forward, bread room and adjacent cockpit knees finish behind the orlop lining', async () => {
  const { paint, liningAt } = await structure()
  const g = paint('Static_inside', 'W_wood').geometry,
    p = g.attributes.position
  // Check the forward stores independently of the aft repair. A similar
  // silhouette is not enough evidence to move already seated timbers.
  const forward = components(
    g,
    (r, _, blue, i) =>
      Math.abs(r - 0.49) < 0.003 &&
      Math.abs(blue - 0.245) < 0.003 &&
      p.getX(i) > 15 &&
      p.getY(i) > -1 &&
      p.getY(i) < 2
  ).filter((b) => Math.abs(b.size[0] - 0.18) < 0.004 && Math.abs(b.size[1] - 1.01) < 0.004)
  assert.equal(forward.length, 12)
  for (const b of forward) {
    const side = Math.sign(b.mid[2])
    const feet = []
    for (const f of b.faces)
      for (let j = 0; j < 3; j++) {
        const v = new T.Vector3().fromBufferAttribute(p, g.index.getX(f + j))
        if (v.y < b.lo[1] + 0.002) feet.push(v)
      }
    feet.sort((a, b) => a.x - b.x)
    assert(feet.at(-1).x - feet[0].x > 0.175)
    for (let i = 0; i <= 20; i++) {
      const { x, y, z } = feet[0].clone().lerp(feet.at(-1), i / 20)
      const wall = liningAt(x, y, side)
      assert(wall > 0 && side * z - wall >= 0.01, 'Exposed forward knee at ' + [x, y, z])
    }
  }
  const feet = seatKneeFeet(g, liningAt)
  assert.equal(feet, 8)
  for (const side of [-1, 1])
    for (const [cx, cy] of [
      [-19.77, 0.185],
      [-21.48, 0.324],
      [-23.1865, 0.473],
      [-24.893, 0.63],
    ]) {
      const cheeks = new Set()
      const points = []
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        if (side * z < 1 || Math.abs(x - cx) > 0.098 || Math.abs(y - cy) > 0.002) continue
        cheeks.add(Math.sign(x - cx))
        points.push(new T.Vector3(x, y, z))
        assert(side * z >= liningAt(x, y, side), String([x, y, z]))
      }
      assert.equal(cheeks.size, 2)
      // An endpoint test misses a triangular tip between two seated corners.
      points.sort((a, b) => a.x - b.x)
      for (let j = 0; j <= 20; j++) {
        const { x, y, z } = points[0].clone().lerp(points.at(-1), j / 20)
        const wall = liningAt(x, y, side)
        assert(wall > 0 && side * z - wall >= 0.01, 'Exposed knee edge at ' + [x, y, z])
      }
    }
})

test('both full cable sections pass through the exported manger without touching oak', async () => {
  const { paint } = await structure()
  const wood = paint('Static_inside', 'W_wood')
  const body = new T.Group(),
    M = { wood: wood.material, cloth: new T.MeshBasicMaterial(), metal: new T.MeshBasicMaterial() }
  const data = readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))
  layCable(new Float32Array(data.buffer, data.byteOffset, data.length / 4), body, M)
  const surfaces = [wood.geometry]
  const stats = lowerBattery({
    body,
    node: { Static_inside: { children: [wood] } },
    M,
    deckY,
    J,
    add: (_type, g) => surfaces.push(g),
  })
  assert.equal(stats.cables, 2)
  let checked = 0
  const tri = new T.Triangle()
  for (const m of body.children) {
    if (!m.userData.cableGrid) continue
    const p = m.geometry.attributes.position
    const swept = new T.Box3()
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getX(i) - 23.4) < 0.155) swept.expandByPoint(new T.Vector3().fromBufferAttribute(p, i))
    if (swept.isEmpty()) continue
    checked++
    swept.expandByScalar(0.015)
    for (const g of surfaces) {
      if (!box(g).intersectsBox(swept)) continue
      const pos = g.attributes.position
      for (let j = 0; j < (g.index?.count ?? pos.count); j += 3) {
        tri.setFromAttributeAndIndices(
          pos,
          g.index?.getX(j) ?? j,
          g.index?.getX(j + 1) ?? j + 1,
          g.index?.getX(j + 2) ?? j + 2
        )
        assert(!swept.intersectsTriangle(tri), 'Blocked cable section ' + swept.min.toArray())
      }
    }
  }
  assert.equal(checked, 2)
})
