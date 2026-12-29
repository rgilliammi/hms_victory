import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { workshop } from '../src/battery.js'
import { cotShell } from '../src/cabinFit.js'
import { components } from '../src/components.js'
import { deckY } from '../src/deckLevel.js'
import yard from '../src/materials/yard.json' with { type: 'json' }
import { cotRecess, slungCots } from '../src/slungCots.js'

const V = (...p) => new T.Vector3(...p)
async function fittedBerths() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const primitive = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
    .find((p) => p.getMaterial().getName() === 'W_cloth')
  const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(primitive.getIndices().getArray(), 1))
  for (const [name, channel] of [
    ['position', 'POSITION'],
    ['color', 'COLOR_0'],
  ]) {
    const a = primitive.getAttribute(channel)
    g.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
  }
  // Apply ship.js's clearance shift before grouping the cloth for survey.
  const rise = deckY(-25.88, 0.62, 1.35) - deckY(-23.4, 0.62, 2.7)
  const { position: p, color: c } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (
      Math.abs(x + 23.4) < 0.98 &&
      Math.abs(Math.abs(z) - 2.7) < 0.38 &&
      y > 2.23 &&
      y < 2.74 &&
      [0.866, 0.707, 0.748].some((v) => Math.abs(c.getX(i) - v) < 0.003)
    )
      p.setXYZ(i, x - 2.48, y + rise, z - Math.sign(z) * 1.35)
  }
  return components(g).filter((b) => b.size.every((v, i) => Math.abs(v - [1.9, 0.34, 0.72][i]) < 0.003))
}

test('slung canvas, eyelets and blankets track the fitted sick and gunroom berths', async () => {
  const berths = await fittedBerths()
  assert.equal(berths.length, 21)
  assert.equal(cotRecess([-23.4, 2.44, 2.7]), 0, 'no fittings remain at the old gun position')
  const active = berths.filter((b) => cotRecess(b.mid) > 0)
  assert.equal(active.length, 5)
  assert.equal(active.filter((b) => b.mid[0] < 0).length, 2)
  for (const b of active) {
    const [x, y, z] = b.mid
    // The same non-quilted surface supplied to the trim by survey.js.
    b.cotSurface = (u, v) => [
      x + 1.888 * (u - 0.5),
      y +
        0.211 -
        cotRecess(b.mid) +
        0.061 * (2 * u - 1) ** 2 -
        0.059 -
        0.031 * (2 * v - 1) ** 4 +
        0.006 * Math.sin(41 * u + 7 * v) * Math.sin(13 * v) -
        0.0035 * Math.cos(61 * u - 9 * v) * Math.sin(12 * v) +
        0.006 * Math.sin(23 * v + u) * Math.sin(11 * u),
      z + 0.688 * (v - 0.5),
    ]
  }
  const { part, finish } = workshop(),
    eyes = [],
    ties = [],
    covers = []
  function add(g, c, type) {
    if (g.type === 'CircleGeometry') eyes.push(V().fromBufferAttribute(g.attributes.position, 0))
    if (g.type === 'TubeGeometry' && g.parameters.radius === 0.0036) ties.push(g.parameters.path)
    if (g.type === 'PlaneGeometry' && g.parameters.widthSegments === 47) covers.push(g)
    return part(type, g, c, 0.47, 0, 0.055)
  }
  const stats = slungCots({ berths, linen: yard.linen, add, deckY })
  assert.deepEqual(stats, { berths: 5, corners: 20, battens: 10, turns: 100, covers: 2 })
  const envelopes = active.map(
    ({ mid: [x, y, z] }) => new T.Box3(V(x - 1.1, y - 0.17, z - 0.42), V(x + 1.1, y + 1.3, z + 0.42))
  )
  const merged = finish()
  let triangles = 0
  for (const [type, g] of merged) {
    assert(['cloth', 'wood'].includes(type))
    for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite))
    const p = g.attributes.position,
      v = V()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      assert(
        envelopes.some((b) => b.containsPoint(v)),
        'trim stays within the current berths and bridles'
      )
    }
    triangles += p.count / 3
  }
  assert(triangles < 62000)
  assert.equal(eyes.length, 160)
  assert.equal(ties.length, 80)
  for (const tie of ties)
    for (const end of [0, 1]) {
      const p = tie.getPoint(end)
      assert.equal(eyes.filter((q) => q.distanceTo(p) < 0.003).length, 1, 'each end beds in one eyelet')
    }
  for (const { mid } of active) {
    const shell = cotShell(yard.linen, ...mid)
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        for (const j of [1, 4, 7, 10]) {
          const i = s < 0 ? 0 : shell.cols
          const p = V(...shell.side(t, i, j)).lerp(V(...shell.side(t, i - s, j)), 0.62)
          assert(
            eyes.some((q) => q.distanceTo(p) < 0.002),
            'eyes follow the simulated canvas'
          )
        }
  }
  assert.equal(covers.length, 2)
  for (const g of covers) {
    g.computeBoundingBox()
    const b = active.find(({ mid: [x] }) => Math.abs(x - g.boundingBox.getCenter(V()).x) < 0.4)
    const [x, , z] = b.mid
    assert(g.boundingBox.max.x < x + 0.52, 'turned edge stays short of the pillow')
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) - x) / 1.888 + 0.5,
        v = (p.getZ(i) - z) / 0.688 + 0.5
      assert(u > 0 && u < 1 && v > 0 && v < 1)
      const lift = p.getY(i) - b.cotSurface(u, v)[1]
      assert(lift > 0.004 && lift < 0.055, 'cover remains above the sheet')
    }
  }
})
