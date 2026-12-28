import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { workshop } from '../src/battery.js'
import { contacts as seatFittings } from '../src/contacts.js'
import { deckY } from '../src/deckLevel.js'
import { sickBay } from '../src/sickBay.js'

async function interior(M) {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const primitives = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
  return Object.values(M).map((material) => {
    const m = primitives.find((p) => p.getMaterial().getName() === material)
    const geometry = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
    for (const [attr, key] of [
      ['position', 'POSITION'],
      ['color', 'COLOR_0'],
    ]) {
      const a = m.getAttribute(key)
      geometry.setAttribute(attr, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    return { material, geometry }
  })
}

function vertices(g, fn) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i))
}

test('sick berth props stay fitted to the exported stations, cambered deck and stool tops', async () => {
  const M = { metal: 'W_metal', paint: 'W_paint', cloth: 'W_cloth', wood: 'W_wood' }
  const children = await interior(M)
  const node = { Static_inside: { children }, Static_outside: { children: [] } }
  seatFittings(node, M, new T.Group(), deckY)
  const sizes = children.map((o) => o.geometry.index.count)
  const { part, finish } = workshop()
  const pieces = []
  const add = (type, g, c, r, sky, metal) => {
    const geo = part(type, g, c, r, metal, sky)
    geo.computeBoundingBox()
    pieces.push({ type, geo, box: geo.boundingBox })
  }
  assert.deepEqual(sickBay({ node, M, deckY, add }), { shoes: 6, layers: 9, stools: 3, bowls: 1 })
  // Original six shoe/buckle assemblies, soup, spoon, bowl, nine boxes and three tripod stools only.
  assert.deepEqual(
    children.map(({ geometry }, i) => (sizes[i] - geometry.index.count) / 3),
    [236, 1304, 108, 420]
  )
  assert.deepEqual(sickBay({ node, M, deckY, add: () => assert.fail('duplicate prop') }), {
    shoes: 0,
    layers: 0,
    stools: 0,
    bowls: 0,
  })
  const contacts = { paint: 0, wood: 0, cloth: 0, metal: 0 }
  for (const { type, geo } of pieces) {
    let lowest = Infinity
    vertices(geo, (x, y, z) => {
      assert.ok(x > 15.5 && x < 23.04 && z > 2.5 && z < 3.67 && y < 6.24)
      lowest = Math.min(lowest, y - deckY(x, 5.1, z))
    })
    assert.ok(lowest > -0.008)
    if (lowest < 0.001) contacts[type]++
  }
  assert.deepEqual(contacts, { paint: 6, wood: 9, cloth: 2, metal: 0 })
  const meshes = Object.fromEntries(finish())
  for (const g of Object.values(meshes))
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
  const wood = new T.Mesh(meshes.wood, new T.MeshBasicMaterial())
  const seatY = new T.Raycaster(new T.Vector3(18.46, 6.3, 2.75), new T.Vector3(0, -1, 0)).intersectObject(
    wood
  )[0].point.y
  const bowl = pieces.find((b) => b.type === 'metal' && b.box.max.z - b.box.min.z > 0.17)
  assert.ok(Math.abs(bowl.box.min.y - seatY) < 0.00001)
  const spoon = pieces.filter(
    (b) => b.type === 'paint' && b.box.min.y >= seatY - 0.0001 && b.box.max.z < 2.65
  )
  assert.equal(spoon.length, 2)
  for (const { box, geo } of spoon) {
    assert.ok(Math.abs(box.min.y - seatY) < 0.0001)
    vertices(geo, (x, _y, z) => {
      const r = Math.hypot(x - 18.45, z - 2.75)
      assert.ok(r > 0.09 && r < 0.17, 'spoon clears the bowl and lies on the flat of the seat')
    })
  }
})
