import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import * as T from 'three'
import { components } from '../src/components.js'
import { dayWatch } from '../src/dayWatch.js'

async function fixture() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
  const doc = await io.readBinary(readFileSync(new URL('../public/ship/ship.glb', import.meta.url)))
  const m = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === 'Static_inside')
    .getMesh()
    .listPrimitives()
    .find((p) => p.getMaterial().getName() === 'W_cloth')
  const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(m.getIndices().getArray(), 1))
  for (const [name, key] of [
    ['position', 'POSITION'],
    ['color', 'COLOR_0'],
  ]) {
    const a = m.getAttribute(key)
    g.setAttribute(name, new T.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()))
  }
  const F = new Float32Array(
    Uint8Array.from(readFileSync(new URL('../public/ship/ropes.bin', import.meta.url))).buffer
  )
  return { g, F }
}

const run = (g, F) => dayWatch({ children: [{ material: 'cloth', geometry: g }] }, { cloth: 'cloth' }, F)

test('day watch stows only complete hammock sets and preserves all other cloth and ropes', async () => {
  const { g, F } = await fixture()
  // The current export emits these lines as one consecutive run. The runtime
  // uses geometry, so also exercise it with the first and last lines swapped.
  const first = 28429 * 12,
    end = 28789 * 12
  const incomplete = F.slice()
  incomplete[first + 5] += 0.1
  const partial = g.clone()
  assert.deepEqual(run(partial, incomplete), { hammocks: 35, blankets: 16, nettles: 350 })
  assert.equal(components(partial).filter((b) => Math.abs(b.size[0] - 1.944) < 0.004).length, 1)
  assert.deepEqual(incomplete.slice(first + 12, first + 120), F.slice(first + 12, first + 120))

  const a = F.slice(first, first + 12)
  F.copyWithin(first, end - 12, end)
  F.set(a, end - 12)
  const expected = F.slice()
  for (let i = first; i < end; i += 12) expected[i + 3] = 0
  const keep = new Set()
  for (const b of components(g)) {
    const [length, , width] = b.size
    const sling = Math.abs(length - 1.944) < 0.004 && Math.abs(width - 0.66) < 0.004
    const bedding = Math.abs(length - 1.62) < 0.004 && Math.abs(width - 0.594) < 0.004
    if (!sling && !bedding) for (const j of b.faces) keep.add(j)
  }
  const expectedIndex = Array.from(g.index.array).filter((_, i) => keep.has(i - (i % 3)))
  assert.deepEqual(run(g, F), { hammocks: 36, blankets: 17, nettles: 360 })
  assert.deepEqual(Array.from(g.index.array), expectedIndex)
  assert.deepEqual(F, expected)
  assert.deepEqual(run(g, F), { hammocks: 0, blankets: 0, nettles: 0 })
})
