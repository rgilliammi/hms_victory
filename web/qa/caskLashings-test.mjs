import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { mount, ordnance, workshop } from '../src/battery.js'
import { caskLashings } from '../src/caskLashings.js'
import { contacts } from '../src/contacts.js'
import { deckY } from '../src/deckLevel.js'
import { Walker } from '../src/walk.js'

const ship = (name) => readFileSync(new URL('../public/ship/' + name, import.meta.url))
const J = JSON.parse(ship('ship.json'))
const M = { wood: 'W_wood', metal: 'W_metal' }
const bounds = (g) => new T.Box3().setFromBufferAttribute(g.attributes.position)
const center = (g) => bounds(g).getCenter(new T.Vector3())

async function load() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(ship('ship.glb'))
  const inside = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
  const children = Object.values(M).map((material) => {
    const primitive = inside
      .getMesh()
      .listPrimitives()
      .find((p) => p.getMaterial().getName() === material)
    const index = primitive.getIndices().getArray()
    const geometry = new T.BufferGeometry().setIndex(new T.BufferAttribute(index, 1))
    for (const [key, attr] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = primitive.getAttribute(attr)
      geometry.setAttribute(key, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return { geometry, material }
  })
  const node = { Static_inside: { children }, Static_outside: { children: [] } },
    pieces = [],
    shop = workshop()
  const add = (type, g, c, r, s, m) => {
    pieces.push({ type, g })
    shop.part(type, g, c, r, m, s)
  }
  contacts(node, M, new T.Group(), deckY)
  for (const child of children) child.initial = child.geometry.index.count
  const stats = caskLashings({ node, M, add, deckY })
  return { stats, node, pieces, shop }
}

const scene = load()

test('three complete clusters replace only their source casks and hoops', async () => {
  const { stats, node, shop } = await scene
  assert.deepEqual(stats, { stacks: 3, casks: 13, beds: 6, lashings: 6 })
  for (const { geometry, material, initial } of node.Static_inside.children) {
    assert.equal(initial - geometry.index.count, 15 * 3 * (material === M.wood ? 248 : 4 * 52))
  }
  assert.equal(caskLashings({ node, M, deckY, add: () => assert.fail('duplicate stowage') }).stacks, 0)
  const meshes = shop.finish()
  assert.equal(meshes.length, 3)
  for (const [, g] of meshes) {
    for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite))
  }
})

test('beds follow the deck, bilges clear it and each lashing bears on both iron eyes and the upper row', async () => {
  const { pieces } = await scene
  const eyes = [],
    lines = [],
    tops = []
  let beds = 0
  for (const { type, g } of pieces) {
    const c = center(g)
    const level = c.y > 5 ? 5.1 : 2.9
    const h = c.y - deckY(c.x, level, c.z)
    if (g.type === 'LatheGeometry' && g.parameters.points.length === 7) {
      if (h > 0.6) {
        const p = g.attributes.position
        const axis = new T.Vector3()
          .fromBufferAttribute(p, 6)
          .sub(new T.Vector3().fromBufferAttribute(p, 0))
          .normalize()
        tops.push({ c, axis })
      } else assert(h > 0.289 && h < 0.303)
    }
    if (g.type === 'RoundedBoxGeometry' && bounds(g).max.x - bounds(g).min.x > 1) {
      beds++
      const p = g.attributes.position
      let contacts = 0
      for (let i = 0; i < p.count; i++) {
        const delta = p.getY(i) - deckY(p.getX(i), level, p.getZ(i))
        assert(delta > -0.004)
        if (delta < 0) contacts++
      }
      assert(contacts >= 4)
    }
    if (type === 'metal' && g.type === 'TorusGeometry') eyes.push(g)
    if (g.type === 'TubeGeometry') lines.push(g)
  }
  assert.equal(beds, 6)
  assert.equal(eyes.length, 12)
  assert.equal(lines.length, 6)
  assert.equal(tops.length, 5)
  const seen = new Set()
  let bearings = 0
  for (const line of lines) {
    const p = line.attributes.position
    for (const eye of eyes) {
      const c = center(eye)
      if (!bounds(line).expandByScalar(0.04).containsPoint(c)) continue
      const q = eye.attributes.position
      let distance = Infinity
      const v = new T.Vector3(),
        w = new T.Vector3()
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
        if (v.distanceTo(c) > 0.05) continue
        for (let j = 0; j < q.count; j++)
          distance = Math.min(distance, w.fromBufferAttribute(q, j).distanceTo(v))
      }
      assert(distance < 0.005, 'unsecured eye at ' + c.toArray())
      seen.add(eye)
    }
    // The rope must bear on every upper quarter at its 240 mm radius.
    for (const { c, axis } of tops) {
      if (c.distanceTo(center(line)) > 1) continue
      let radius = Infinity
      const v = new T.Vector3()
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).sub(c)
        radius = Math.min(radius, v.addScaledVector(axis, -v.dot(axis)).length())
      }
      assert(Math.abs(radius - 0.24) < 0.003)
      bearings++
    }
  }
  assert.equal(bearings, 10)
  assert.equal(seen.size, 12)
})

test('the upper deck crossing opens behind P05 while the retained piles still block passage', async () => {
  const walker = new Walker(gunzipSync(ship('passages.vox')))
  for (let i = -12; i <= 12; i++) {
    const z = -3.2 + i / 16
    assert(walker.free(-10.4, deckY(-10.4, 5.1, z), z))
  }
  const { pieces } = await scene
  for (const { g } of pieces) {
    if (g.type !== 'LatheGeometry' || g.parameters.points.length !== 7) continue
    const c = center(g)
    assert(!walker.free(c.x, deckY(c.x, c.y > 5 ? 5.1 : 2.9, c.z), c.z))
  }
})

test('the nearby guns clear their stack through recoil and with the ports closed', async () => {
  const { pieces } = await scene
  const gun = ordnance(false)
  for (const [x, names] of [
    [-10.4, ['UGD_P05']],
    [3, ['MGD_S08', 'MGD_S09']],
    [-16.4, ['MGD_S02', 'MGD_S03']],
  ]) {
    const box = new T.Box3()
    for (const { g } of pieces) if (Math.abs(center(g).x - x) < 2) box.union(bounds(g))
    assert(!box.isEmpty())
    box.expandByScalar(0.035)
    for (const name of names) {
      const { m, k } = J.guns.find((g) => g.n === name)
      const norm = Math.hypot(m[0], m[2])
      const base = {
        x: m[12],
        z: m[14],
        dx: m[0] / norm,
        dz: m[2] / norm,
        scale: Math.hypot(...m.slice(0, 3)),
        level: J.decks[name.slice(0, 3)],
        deckY,
      }
      const pose = { base, k, live: new T.Matrix4() }
      for (const back of [0, 0.58, 1.1625, 1.5, 1.75]) {
        const matrix = mount(pose, back, new T.Matrix4())
        const tri = new T.Triangle()
        for (const [, g] of gun) {
          const p = g.attributes.position
          for (let i = 0; i < p.count; i += 3) {
            tri.a.fromBufferAttribute(p, i).applyMatrix4(matrix)
            tri.b.fromBufferAttribute(p, i + 1).applyMatrix4(matrix)
            tri.c.fromBufferAttribute(p, i + 2).applyMatrix4(matrix)
            if (box.intersectsTriangle(tri)) assert.fail(name + ' fouls the casks at ' + back)
          }
        }
      }
    }
  }
})
