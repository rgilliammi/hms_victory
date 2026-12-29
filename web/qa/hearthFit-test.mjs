import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { uniform } from 'three/tsl'
import { workshop } from '../src/battery.js'
import { components } from '../src/components.js'
import { deckY } from '../src/deckLevel.js'
import { hearthFit } from '../src/hearthFit.js'

// Load the actual two preceding fit passes. Their Vite JSON imports
// need an explicit type under Node. No browser or generated bundles.
async function fitRange(node, body, M) {
  const hook = registerHooks({
    load: (url, context, next) =>
      next(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context),
  })
  try {
    const { details } = await import('../src/details.js')
    const { passageWorks } = await import('../src/passage.js')
    // Stub only the unrelated compass face drawing operations.
    globalThis.document = {
      createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }),
    }
    details({
      node,
      body,
      M,
      deckY,
      cutMask: () => null,
      U: { lamps: uniform(1) },
      time: uniform(0),
      lightwork: { targets: { bottles: [] } },
    })
    passageWorks(body, node, M, deckY, {})
  } finally {
    hook.deregister()
    delete globalThis.document
  }
}

async function ship() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const source = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
  const M = {},
    body = new T.Group()
  const children = ['metal', 'paint', 'wood'].map((key) => {
    const p = source.find((o) => o.getMaterial().getName() === 'W_' + key)
    const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(p.getIndices().getArray(), 1))
    for (const [name, channel] of [
      ['position', 'POSITION'],
      ['normal', 'NORMAL'],
      ['color', 'COLOR_0'],
    ]) {
      const a = p.getAttribute(channel)
      g.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
    }
    M[key] = new T.MeshStandardMaterial()
    return new T.Mesh(g, M[key])
  })
  const node = { Static_inside: { children } }
  await fitRange(node, body, M)
  return { node, body, M }
}

test('range stays on its plinth, preserving the flue, grate, spit and overhead rack', async () => {
  const { node, body, M } = await ship()
  const [iron, bed] = node.Static_inside.children.map((o) => o.geometry)
  const before = iron.index.count,
    plinth = bed.index.count
  const p = iron.attributes.position
  const uptake = components(
    iron,
    (_r, _g, _b, i) =>
      Math.abs(p.getX(i) - 17) < 0.5 && Math.abs(p.getZ(i)) < 0.32 && p.getY(i) > 5.2 && p.getY(i) < 7.85
  ).find((b) => b.size[1] > 2.59)
  const verts = [...new Set(uptake.faces.flatMap((f) => [0, 1, 2].map((i) => iron.index.getX(f + i))))]
  const foot = verts.filter((i) => p.getY(i) < 5.3)
  const lip = verts.filter((i) => p.getY(i) > 7.7).map((i) => [i, p.getX(i), p.getY(i), p.getZ(i)])
  const { part, finish } = workshop()
  const bounds = []
  function add(type, g, c, r, sky, metal) {
    const geo = part(type, g, c, r, metal, sky)
    geo.computeBoundingBox()
    bounds.push(geo.boundingBox)
    return geo
  }
  const stats = hearthFit({ node, body, M, deckY, add })
  assert.deepEqual(stats, {
    ladles: 8,
    links: 138,
    leaves: 4,
    kettles: 1,
    tubs: 2,
    clinkers: 40,
    tileVertices: 14904,
  })
  assert.equal(before - iron.index.count, 8 * 90 * 3, 'only the eight solid spoons are replaced')
  assert.equal(plinth, bed.index.count)
  assert.equal(foot.length, 36)
  for (const i of foot)
    assert(Math.hypot(p.getX(i) - 17.25, p.getZ(i)) < 0.295, 'upper pipe is fully enclosed by the hood')
  for (const [i, x, y, z] of lip) assert.deepEqual([p.getX(i), p.getY(i), p.getZ(i)], [x, y, z])
  const V = (...a) => new T.Vector3(...a)
  const bedHeight = new T.Raycaster(V(15.7, 3.6, 0.55), V(0, -1, 0)).intersectObject(
    node.Static_inside.children[1]
  )[0].point.y
  const staves = bounds.filter((b) => b.max.x < 15.92 && b.max.y - b.min.y > 0.36)
  assert.equal(staves.filter((b) => Math.abs(b.min.y - bedHeight) < 0.0002).length, 40)
  const envelope = new T.Box3(V(15.45, 3.52, -1.25), V(18.35, 5.41, 1.25))
  for (const [, g] of finish()) {
    g.computeBoundingBox()
    assert(envelope.containsBox(g.boundingBox))
    for (const attr of Object.values(g.attributes)) assert(attr.array.every(Number.isFinite))
  }
  // The kettle must rest directly on the procedural tray, with its rim and
  // lugs between the two suspension stays. Measure the actual tray surface.
  const tray = body.getObjectByName('Coppers metal')
  const down = new T.Raycaster(V(18.041, 4.4, 0.446), V(0, -1, 0))
  const top = down.intersectObject(tray)[0].point.y
  const pot = bounds.find((b) => b.containsPoint(V(18.041, 4.39, 0.446)))
  assert(Math.abs(pot.min.y - top) < 0.0002)
  assert(pot.min.z > 0.322 && pot.max.z < 0.57)
  // Every chain link is outboard of the existing suspended side trays.
  const links = bounds.filter(
    (b) => b.min.z > 1.16 && b.max.z < 1.2 && b.max.y - b.min.y < 0.03 && b.max.x - b.min.x < 0.03
  )
  assert.equal(links.length, stats.links)
  const coal = bounds.filter((b) => b.max.x < 17.91 && b.min.x > 17.86 && b.min.y > 3.72 && b.max.y < 3.96)
  assert.equal(coal.length, stats.clinkers)
  assert(
    coal.every((b) => b.max.x > 17.885 && b.min.x < 17.885),
    'fuel intersects the luminous bed behind the bars'
  )
})
