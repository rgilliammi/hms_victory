import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { workshop } from '../src/battery.js'
import { components } from '../src/components.js'
import { deckY } from '../src/deckLevel.js'
import { cockpitBars, openCockpit, orlopJoinery, shelfCord } from '../src/orlopJoinery.js'

async function load() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const src = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
  const M = { wood: 'W_wood', paint: 'W_paint', deck: 'W_deck', metal: 'W_metal' }
  const children = Object.values(M).map((material) => {
    const m = src.find((p) => p.getMaterial().getName() === material)
    const geometry = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
    for (const [name, attr] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
      ['normal', 'NORMAL'],
    ]) {
      const a = m.getAttribute(attr)
      geometry.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return { material, geometry }
  })
  const raw = readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))
  const F = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  return { node: { Static_inside: { children } }, M, F }
}

const V = (...a) => new T.Vector3(...a)

test('orlop shutters, shelves and hand tools fit the original ship', async (t) => {
  const { node, M, F } = await load()
  const children = node.Static_inside.children
  const painted = children.find((o) => o.material === M.paint).geometry
  const { part, finish } = workshop()
  const added = []
  function add(type, g, c, r, sky, metal) {
    const geo = part(type, g, c, r, metal, sky)
    geo.computeBoundingBox()
    added.push({ type, geo })
    return geo
  }
  const before = painted.index.count
  assert.equal(openCockpit(painted), 8)
  assert.equal(before - painted.index.count, 16 * 12 * 3)
  // Exercise both rail sections: passageWorks relieves the end-bay rails
  // and brings the stiles forward before the finish pass.
  const frame = components(
    painted,
    (r, _g, _b, j) =>
      Math.abs(r - 0.7211) < 0.002 && Math.abs(painted.attributes.position.getX(j) - 15.6) < 0.08
  ).filter(({ mid: [, , z], size: [w, , d] }) => z > 1.9 && Math.abs(w - 0.11) < 0.003 && d < 1)
  const pos = painted.attributes.position
  for (const b of frame) {
    const inset = b.size[1] > 2 ? 0.005 : -0.003
    const ids = new Set(b.faces.flatMap((j) => [0, 1, 2].map((i) => painted.index.getX(i + j))))
    for (const i of ids) pos.setX(i, pos.getX(i) + Math.sign(pos.getX(i) - 15.6) * inset)
  }
  assert(frame.length > 10)
  for (const s of [-1, 1])
    assert.equal(
      cockpitBars(s, deckY, (g, c, type, sky) => add(type, g, c, 0.45, sky)),
      4
    )
  const stats = orlopJoinery({ node, M, F, deckY, add })
  assert.deepEqual(stats, {
    screens: 17,
    boards: 182,
    jambs: 4,
    leaves: 8,
    shelves: 8,
    pulls: 16,
    vessels: 20,
    augers: 3,
    ladles: 5,
    coils: 28,
  })

  await t.test('the original cockpit sightlines and all adjacent door lights stay open', () => {
    const drawn = finish()
    const mat = new T.MeshBasicMaterial({ side: T.DoubleSide })
    // Restrict ray tests to triangles in the cockpit instead of traversing
    // the entire imported ship for each of the individual gaps.
    const meshes = [painted, ...drawn.map(([, g]) => g)].map((g) => {
      const p = g.attributes.position
      const ids = []
      const index = (i) => (g.index ? g.index.getX(i) : i)
      const region = new T.Box3(V(-20.4, -0.6, -2.7), V(-12, 0.22, 2.7))
      const tri = new T.Triangle()
      for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
        const a = index(i),
          b = index(i + 1),
          c = index(i + 2)
        if (p.getX(a) > -10 && p.getX(b) > -10 && p.getX(c) > -10) continue
        tri.setFromAttributeAndIndices(p, a, b, c)
        if (region.intersectsTriangle(tri)) ids.push(a, b, c)
      }
      return new T.Mesh(new T.BufferGeometry().setAttribute('position', p).setIndex(ids), mat)
    })
    const ray = new T.Raycaster()
    ray.far = 0.41
    for (const s of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const x = -19.875 + 1.05 * i
        const y = deckY(x, -1.75, 2.54) + 1.39
        const pitch = i % 2 ? 0.073 : 0.067
        const count = i % 2 ? 4 : 5
        for (let j = 0.5 - count; j < count; j++)
          for (const h of [-0.298, -0.112, 0.112, 0.322]) {
            ray.set(V(x + j * pitch, y + h, s * 2.27), V(0, 0, s))
            assert.equal(ray.intersectObjects(meshes, false).length, 0, 'Blocked grille')
          }
        ray.set(V(x, y, s * 2.27), V(0, 0, s))
        const hit = ray.intersectObjects(meshes, false)[0]
        assert(hit && Math.abs(hit.point.z - s * 2.475) < 0.04, 'Missing centre bar')
      }
  })

  await t.test('both forward entrances retain 700 mm clear width and two metres of headroom', () => {
    const oldTrim = components(
      painted,
      (r, _g, _b, j) => Math.abs(r - 0.7211) < 0.002 && Math.abs(pos.getX(j) - 15.6) < 0.08
    ).filter(
      ({ mid: [x, y], size: [w] }) =>
        Math.abs(x - 15.6) < 0.003 && y < 1 && y > -1.72 && w > 0.096 && w < 0.134
    )
    assert.equal(oldTrim.length, 0, 'Surviving ochre strips')
    const boards = added.filter(
      ({ geo, type }) => type === 'paint' && Math.abs(Math.abs(geo.attributes.uv1.getX(0)) - 0.58) < 0.001
    )
    assert.equal(boards.length, stats.boards)
    for (const { geo } of boards) {
      const size = geo.boundingBox.getSize(V())
      assert.equal(geo.attributes.uv1.getX(0) < 0, size.z > size.x, 'Grain runs across a plank')
    }
    for (const s of [-1, 1]) {
      const z = s * 1.3814,
        y = deckY(15.6, -1.75, z)
      const free = new T.Box3(V(15.49, y + 0.02, z - 0.35), V(15.71, y + 2.02, z + 0.35))
      for (const { geo } of added) assert(!geo.boundingBox.intersectsBox(free), 'New doorway obstruction')
      for (const { geometry: g } of children) {
        const p = g.attributes.position,
          tri = new T.Triangle()
        for (let j = 0; j < g.index.count; j += 3) {
          const a = g.index.getX(j)
          if (Math.abs(p.getX(a) - 15.6) > 1.3 || Math.abs(p.getZ(a) - z) > 1.4) continue
          tri.setFromAttributeAndIndices(p, a, g.index.getX(j + 1), g.index.getX(j + 2))
          assert(!free.intersectsTriangle(tri), 'Original passage fouled')
        }
      }
    }
  })

  await t.test('the tool battens, handles and bowls clear both centreline pillars', () => {
    const posts = [17.4, 19.1].map((x) => new T.Box3(V(x - 0.1, -0.8, -0.2), V(x + 0.1, 0.22, 0)))
    let battens = 0
    for (const { geo, type } of added) {
      const b = geo.boundingBox
      if (type === 'paint' || b.min.x < 16.97 || b.max.z > 0 || b.min.z < -0.2) continue
      for (const post of posts) assert(!b.intersectsBox(post), 'Tool through pillar')
      if (type === 'wood' && b.getSize(V()).y > 0.08) battens++
    }
    assert.equal(battens, 3)
  })

  await t.test('only loose shelf stock is replaced and all turns land on the correct shelf', () => {
    let n = 0
    for (let j = 0; j < F.length; j += 12) if (shelfCord(F, j)) n++
    assert.equal(n, 28 * 49)
    const plank = children.find((o) => o.material === M.deck).geometry
    const mesh = new T.Mesh(plank, new T.MeshBasicMaterial({ side: T.DoubleSide }))
    const coils = added.filter(({ type, geo }) => type === 'cloth' && geo.boundingBox.getSize(V()).z > 0.35)
    assert.equal(coils.length, 28)
    for (const { geo } of coils) {
      // Distinguish the laid portion from the plain whipping at its ends.
      const rm = geo.attributes.uv1
      assert(rm.getX(0) <= -1 && rm.getX(rm.count - 1) < -3.8)
      const b = geo.boundingBox,
        p = b.getCenter(V())
      const ray = new T.Raycaster(p, V(0, -1, 0))
      const hit = ray.intersectObject(mesh, false)[0]
      assert(hit && Math.abs(b.min.y - hit.point.y) < 0.002, 'Coil above shelf')
      assert(b.min.x > 16.38 && b.max.x < 20.02 && Math.abs(p.z) > 2.87)
    }
    const cans = added.filter(({ geo }) => Math.abs(geo.boundingBox.getSize(V()).y - 0.299) < 0.001)
    assert.equal(cans.length, 20)
    for (const { geo } of cans) {
      const b = geo.boundingBox
      const ray = new T.Raycaster(b.getCenter(V()), V(0, -1, 0))
      assert(Math.abs(ray.intersectObject(mesh, false)[0].point.y - b.min.y) < 0.0001, 'Unseated vessel')
    }
  })

  await t.test('solid fittings remain within the deck envelope and triangle allowance', () => {
    const tri = new T.Triangle()
    let triangles = 0
    for (const { geo } of added) {
      const { position: p, normal } = geo.attributes
      assert(p.array.every(Number.isFinite) && normal.array.every(Number.isFinite))
      for (let i = 0; i < p.count; i += 3) {
        tri.setFromAttributeAndIndices(p, i, i + 1, i + 2)
        assert(tri.getArea() > 1e-10)
        for (const { x, y, z } of [tri.a, tri.b, tri.c]) {
          assert(y > deckY(x, -1.75, z) - 0.004 && y < deckY(x, 0.62, z) - 0.015, 'Fitting crosses deck')
          if (x < 0)
            assert(
              (Math.abs(z) > 2.439 && Math.abs(z) < 2.645) ||
                (Math.abs(z) < 0.401 && Math.abs(x + 17.645) < 0.951 && y > -0.816 && y < -0.74)
            )
        }
        triangles++
      }
    }
    assert(triangles < 150000)
  })
})
