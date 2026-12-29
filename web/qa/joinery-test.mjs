import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { workshop } from '../src/battery.js'
import { lining } from '../src/broadside.js'
import { joinery } from '../src/cabinJoinery.js'
import { components } from '../src/components.js'
import { deckY } from '../src/deckLevel.js'

test('cabin joinery keeps the nine original stern light openings and lands on the real beams', async () => {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  function load(group, material) {
    const source = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === group)
      .getMesh()
      .listPrimitives()
      .find((m) => m.getMaterial().getName() === material)
    const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(source.getIndices().getArray(), 1))
    for (const [name, attr] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = source.getAttribute(attr)
      g.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return g
  }
  const glass = components(load('Static_inside', 'W_pane')).filter(({ mid: [, y] }) => y > 8 && y < 9)
  assert.equal(glass.length, 9)
  // Project the inner edge of the glazing rebate in yard.js forward through
  // the new trim. Intersect triangles, not just their corner points.
  const openings = glass.map(({ mid }) =>
    new T.Box3().setFromCenterAndSize(new T.Vector3(...mid), new T.Vector3(1.1, 0.986, 2 * 1.193 * 0.289))
  )
  const woodwork = load('Static_inside', 'W_paint')
  const beams = components(woodwork).filter(
    ({ mid: [x, y], size: [w, , d] }) => x < -25 && y > 8.4 && y < 9.1 && Math.abs(w - 0.3) < 0.003 && d > 9
  )
  assert.equal(beams.length, 3)
  const geometry = load('Static_outside', 'W_paint')
  const liningAt = lining(
    { Static_outside: { children: [{ material: 'paint', geometry }] } },
    { paint: 'paint' }
  )
  const { part, finish } = workshop()
  // These points lie just outside the final checkerboard squares, where
  // the cabin below used to be visible through the missing margin.
  const gaps = [-1, 1].map(
    (side) => new T.Ray(new T.Vector3(-30.38, 7.21, side * 5.015), new T.Vector3(0, -1, 0))
  )
  const covered = new Set()
  const triangle = new T.Triangle(),
    midpoint = new T.Vector3()
  let casings = 0,
    triangles = 0,
    stiles = 0,
    rails = 0
  const add = (type, g, c, r, sky) => {
    const mesh = part(type, g, c, r, 0, sky)
    const p = mesh.attributes.position
    assert(p.array.every(Number.isFinite))
    assert(mesh.attributes.normal.array.every(Number.isFinite))
    const box = new T.Box3().setFromBufferAttribute(p)
    box.getCenter(midpoint)
    const possible = openings.filter((light) => light.intersectsBox(box))
    const size = box.getSize(new T.Vector3())
    if (box.max.x < -30.4 && size.y > 0.4 && size.y < 0.46 && size.z < 0.1) {
      const seam = (Math.floor(midpoint.z / 1.124) + 0.5) * 1.124
      assert(box.min.z < seam - 0.012 && box.max.z > seam + 0.012, 'Open locker seam')
      assert(box.max.x > -30.795 + 0.01565 * (Math.abs(seam) + 0.562) ** 2)
      stiles++
    }
    if (size.z > 10 && box.max.y < 7.7) {
      rails++
      const curve = (z) => -30.765 + 0.01565 * z * z
      // Sample all eight joints and all nine bay centres. A single closed
      // member must return in front of the stepped carcass at every point.
      for (let j = -8; j <= 8; j++) {
        const z = 0.562 * j
        const y = box.min.y > 7.4 ? 7.625 - 0.0046 * z * z : deckY(curve(z), 5.1, z) + 0.036
        const ray = new T.Ray(new T.Vector3(-30, y, z), new T.Vector3(-1, 0, 0))
        let front = -Infinity
        for (let i = 0; i < p.count; i += 3) {
          const { a, b, c } = triangle.setFromAttributeAndIndices(p, i, i + 1, i + 2)
          const hit = ray.intersectTriangle(a, b, c, true, new T.Vector3())
          if (hit) front = Math.max(hit.x, front)
        }
        assert(front - curve(z) > 0.054 && front - curve(z) < 0.089, 'Gap in locker rail')
      }
    }
    const margin = gaps.filter((ray) => ray.intersectsBox(box))
    if (size.y > 1.8 && size.z > 1) {
      casings++
      const beam = beams.find((b) => Math.abs(b.mid[0] - midpoint.x) < 0.002)
      assert(beam && box.min.x > beam.lo[0] && box.max.x < beam.hi[0], 'Casing misses beam')
      assert(box.max.y > beam.lo[1] && box.max.y < beam.hi[1], 'Unseated casing')
    }
    let volume = 0
    for (let i = 0; i < p.count; i += 3) {
      const { a, b, c } = triangle.setFromAttributeAndIndices(p, i, i + 1, i + 2)
      assert(triangle.getArea() > 1e-9, 'Collapsed moulding')
      for (const ray of margin) {
        const hit = ray.intersectTriangle(a, b, c, true, new T.Vector3())
        if (hit && hit.y > deckY(hit.x, 5.1, hit.z) + 0.012) covered.add(ray)
      }
      for (const light of possible) assert(!light.intersectsTriangle(triangle), 'Stern light obscured')
      for (const { x, y, z } of [a, b, c]) {
        assert(y > deckY(x, 5.1, z) - 0.01 && y < deckY(x, 7.25, z) - 0.04, 'Joinery crosses a deck')
        if (x > -30.7)
          assert(Math.abs(z) <= liningAt(x, y, Math.sign(z) || 1) + 0.015, 'Joinery passes through side')
      }
      volume += a.sub(midpoint).dot(b.sub(midpoint).cross(c.sub(midpoint)))
      triangles++
    }
    assert(volume > 0, 'Inside-out moulding')
  }
  const node = { Static_inside: { children: [{ geometry: woodwork, material: 'paint' }] } }
  const stats = joinery({ node, M: { paint: 'paint' }, add, deckY, liningAt })
  assert.equal(stats.drawers, 9)
  assert.equal(rails, 2)
  assert.equal(stiles, 8)
  const panels = components(woodwork, (r) => Math.abs(r * r - 0.362) < 0.001).filter(
    ({ size: [w, h, d] }) => w < 0.032 && Math.abs(h - 0.3) < 0.002 && Math.abs(d - 0.899) < 0.002
  )
  assert.equal(panels.length, 9)
  for (const p of panels) assert(p.g > p.r && p.b > p.r)
  assert.equal(casings, 6)
  assert.equal(covered.size, 2, 'Missing floorcloth margin')
  assert.equal(stats.triangles, triangles)
  assert(triangles < 15000)
  assert.equal(finish()[0][1].attributes.position.count, triangles * 3)
})
