import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three/webgpu'
import { earlyDepth } from '../src/earlyDepth.js'
import { batchSectors } from '../src/batchSectors.js'
import { paneExtent } from '../src/paneTexture.js'

function setup() {
  const body = new T.Group(),
    m = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const p = new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0.0001, 0.0001, 0], 3)
  const cells = Array.from({ length: 4 }, (_, i) => {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', p)
    geo.setIndex(i % 2 ? [0, 1, 2, 0, 1, 4] : [2, 3, 0, 0, 1, 4])
    const mesh = new T.Mesh(geo, m)
    mesh.name = 'Section ' + i
    body.add(mesh)
    return { mesh, geo, low: geo }
  })
  return { body, cells, m }
}
const empty = { Static_inside: new T.Group(), Static_outside: new T.Group() }
test('glass copy retains the projected pane, refraction and filtering footprint', () => {
  const p = new T.Float32BufferAttribute([-1, 1, 0, 0.25, -0.5, 0, -0.3, 0.3, 0], 3)
  const m = new T.Matrix4()
  const cropped = paneExtent(p, m, 4531, 2548, new T.Vector4())
  assert.equal(cropped.x, 0)
  assert.equal(cropped.y, 0)
  assert.ok(cropped.z >= 0.628 * 4531 + 2 && cropped.z < 0.64 * 4531)
  assert.ok(cropped.w >= 0.753 * 2548 + 2 && cropped.w < 0.77 * 2548)
  m.elements[15] = -1
  assert.equal(paneExtent(p, m, 4531, 2548, new T.Vector4()), null)
  m.identity()
  p.setXY(0, 1, -1)
  assert.equal(paneExtent(p, m, 4531, 2548, new T.Vector4()), null)
})
test('occluders retain exact large faces and cannot introduce a cap over an opening', () => {
  const { cells, m } = setup()
  cells[3].mesh.material = m.clone()
  cells[3].mesh.material.transparent = true
  earlyDepth(cells, empty, {})
  for (const { geo, depth } of cells.slice(0, 3)) {
    assert.equal(depth.near.attributes.position, geo.attributes.position)
    assert.deepEqual([...depth.near.index.array], [...geo.index.array.slice(0, 3)])
    assert.equal(depth.item.material.colorWrite, false)
    assert.ok(depth.item.material.polygonOffsetUnits > 0)
    assert.equal(depth.item.castShadow, false)
  }
  assert.equal(cells[3].depth, undefined)
})
test('Dense and interleaved builds choose exactly the same occluders near the area threshold', () => {
  const { cells } = setup()
  for (const [j, cell] of cells.entries()) {
    const data = [],
      padded = [],
      indices = []
    for (let k = 0; k < 400; k++) {
      const t = k * 0.31,
        w = (k % 2 ? 1 : -1) * (0.006 + ((k % 5) - 2) * 1e-6)
      for (const p of [
        [t, j, 0],
        [t + 1, j, 0],
        [t, j + w, 0],
      ]) {
        data.push(...p)
        padded.push(k, ...p)
      }
      indices.push(3 * k, 3 * k + 1, 3 * k + 2)
    }
    cell.geo.setAttribute('position', new T.Float32BufferAttribute(data, 3))
    cell.geo.setIndex(indices)
    const b = new T.InterleavedBuffer(new Float32Array(padded), 4)
    cell.low = new T.BufferGeometry()
      .setAttribute('position', new T.InterleavedBufferAttribute(b, 3, 1))
      .setIndex(indices)
  }
  earlyDepth(cells, empty, {})
  for (const { depth } of cells) {
    assert.ok(depth.near.index.count > 320 && depth.near.index.count < 1050)
    assert.deepEqual(depth.near.index.array, depth.far.index.array)
  }
})

test('batching permits no stale triangles after a cut, mask change or partial re-upload', () => {
  const { cells, body } = setup()
  earlyDepth(cells, empty, {})
  const submit = batchSectors(cells)
  const batch = body.getObjectByName('Sector batch')
  const depth = body.getObjectByName('Depth batch')
  function step(cut = false, count = 4) {
    cells.forEach((c, i) => {
      c.mesh.layers.set(i < count ? 0 : 2)
      c.depth.item.visible = i < count && !cut
    })
    submit(cut)
  }
  step()
  step()
  step()
  assert.ok(batch.visible && depth.visible)
  assert.equal(batch.geometry.drawRange.count, 24)
  assert.equal(depth.geometry.drawRange.count, 12)
  assert.ok(cells.every((c) => c.mesh.layers.isEnabled(2)))
  step(true)
  assert.ok(!batch.visible && !depth.visible)
  assert.ok(cells.every((c) => c.mesh.layers.isEnabled(0)))
  step(false, 3)
  assert.equal(batch.visible, false)
  step(false, 3)
  step(false, 3)
  assert.equal(batch.geometry.drawRange.count, 18)
  cells[0].geo.setDrawRange(0, 3)
  cells[0].geo.index.needsUpdate = true
  step(false, 3)
  assert.equal(batch.visible, false)
  step(false, 3)
  step(false, 3)
  assert.equal(batch.geometry.drawRange.count, 15)
  step(false, 2)
  assert.ok(!batch.visible && !depth.visible)
})

test('Opening batches upload only far indices and release them on the first larger draw', () => {
  const { body, cells } = setup()
  for (const c of cells) {
    c.low = new T.BufferGeometry().setAttribute('position', c.geo.attributes.position)
    c.low.setIndex([...c.geo.index.array.slice(0, 3)])
    c.mesh.geometry = c.low
  }
  const report = {}
  const submit = batchSectors(cells, report)
  const batch = body.getObjectByName('Sector batch')
  submit(false, true, true)
  assert(batch.visible)
  const first = batch.geometry.index
  assert.equal(first.count, 12)
  assert.deepEqual(
    [...first.array],
    cells.flatMap((c) => [...c.low.index.array])
  )
  let released = 0
  first.addEventListener('dispose', () => released++)
  for (const level of ['geo', 'low', 'geo']) {
    for (let i = 0; i < 3; i++) {
      for (const c of cells) {
        c.mesh.geometry = c[level]
        c.mesh.layers.set(0)
      }
      submit(false)
      assert.equal(batch.visible, i === 2)
    }
    const g = batch.geometry
    assert.deepEqual(
      [...g.index.array.slice(0, g.drawRange.count)],
      cells.flatMap((c) => [...c[level].index.array])
    )
    assert.equal(g.index.count, 24)
    assert.equal(released, 1)
  }
})
