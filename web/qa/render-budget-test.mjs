import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { spans, copyRegions } from '../src/refractionRegions.js'
import { initialIndices, uniformWrites } from '../src/uniformWrites.js'
import { batchSectors } from '../src/batchSectors.js'
import { clusterStream } from '../src/clusterStream.js'

test('turns only trim offscreen ends of an immutable index stream and reverse immediately', () => {
  const geo = new T.BufferGeometry()
  const pos = [],
    ids = []
  for (let x of [-15, 0, 15]) {
    const i = pos.length / 3
    pos.push(x, 0, 0, x + 0.1, 0, 0, x, 0.1, 0)
    for (let j = 0; j < 2048; j++) ids.push(i, i + 1, i + 2)
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(ids)
  geo.computeBoundingSphere()
  const pick = clusterStream(geo)
  const plane = new T.Plane(new T.Vector3(1, 0, 0), -3)
  const f = new T.Frustum(plane)
  for (const other of f.planes.slice(1)) other.constant = 100
  const budget = { trim: true, remaining: 0 }
  const sample = () => pick(f, null, null, budget)
  const cut = sample()
  assert.equal(cut.index, geo.index)
  assert.equal(cut.drawRange.start, 12288)
  assert.equal(cut.drawRange.count, 6144)
  plane.normal.x = -1
  assert.equal(sample().drawRange.start, 0)
  assert.equal(sample().drawRange.count, 6144)
  plane.constant = -30
  assert.equal(sample(), null)
  plane.constant = 30
  assert.equal(sample(), geo)
  assert.equal(geo.drawRange.count, Infinity)
  assert.equal(geo.index.version, 0)
})

test('disjoint uniforms use one complete aligned write while large and partial nonuniform updates stay native', () => {
  const data = new Float32Array(32),
    gpu = { size: data.byteLength }
  let serial = 0,
    writes = 0
  const backend = {
    isWebGPUBackend: true,
    get: () => ({ buffer: gpu }),
    device: {
      queue: {
        writeBuffer(buffer, offset, src) {
          assert.equal(buffer, gpu)
          assert.equal(offset, 0)
          assert.equal(src, data)
          writes++
        },
      },
    },
    updateBinding() {
      serial++
    },
  }
  uniformWrites(backend)
  const b = {
    isUniformsGroup: true,
    updateRanges: [
      { start: 0, count: 1 },
      { start: 16, count: 1 },
    ],
    buffer: data,
  }
  backend.updateBinding(b)
  backend.updateBinding({ ...b, isUniformsGroup: false })
  backend.updateBinding({ ...b, buffer: new Float32Array(4000) })
  backend.updateBinding({ ...b, updateRanges: [b.updateRanges[0]] })
  assert.equal(serial, 3)
  assert.equal(writes, 1)
})

test('glass keeps refracted samples inside exact full-resolution copy rectangles', () => {
  const camera = new T.PerspectiveCamera(65, 16 / 9, 0.02, 1000)
  const probe = spans(),
    obj = new T.Object3D()
  const w = 4531,
    h = 2548
  for (const z of [-15, -4, -1]) {
    probe.start(camera, w, h)
    const box = new T.Box3(new T.Vector3(-0.12, -0.1, z - 0.1), new T.Vector3(0.18, 0.08, z + 0.1))
    assert.ok(probe.add(obj, [box], true))
    const list = probe.finish()
    assert.ok(list)
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const depth of [box.min.z, box.max.z]) {
          const p = new T.Vector3(x, y, depth).project(camera)
          for (const sign of [-1, 1]) {
            const u = (0.5 + 0.5 * p.x + (sign * 0.017) / -depth) * w,
              v = (0.5 - 0.5 * p.y + (sign * 0.017) / -depth) * h
            assert.ok(list.some((r) => u >= r.x && u < r.x + r.width && v >= r.y && v < r.y + r.height))
          }
        }
  }
  assert.equal(probe.add(obj, [new T.Box3(new T.Vector3(-1, -1, -1), new T.Vector3(1, 1, 1))], true), false)
})

test('sparse refraction copies preserve source and destination coordinates and restore backend on failure', () => {
  const target = {},
    dst = { width: 100, height: 100 }
  class Backend {
    _copyFramebufferToTexture() {
      throw Error('unexpected fallback')
    }
  }
  const backend = new Backend()
  const rect = { x: 6, y: 8, width: 22, height: 15 }
  const renderer = {
    backend,
    copyFramebufferToTexture(tex) {
      backend._copyFramebufferToTexture(
        {
          copyTextureToTexture(a, b, size) {
            assert.deepEqual(a.origin, { x: 6, y: 8, z: 0 })
            assert.deepEqual(a.origin, b.origin)
            assert.equal(size.width, 22)
            throw Error('device failure')
          },
        },
        tex,
        {},
        dst,
        { x: 0, y: 0, z: 100, w: 100 },
        0,
        false
      )
    },
  }
  assert.throws(() => copyRegions(renderer, target, [rect]), /device failure/)
  assert.equal(backend._copyFramebufferToTexture, Backend.prototype._copyFramebufferToTexture)
  assert.equal(copyRegions({ backend: {} }, target, [rect]), false)
})

test('batch upload cap defers whole groups and preserves unbatched geometry', () => {
  const body = new T.Group(),
    m = new T.MeshBasicMaterial()
  const pos = new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)
  const cells = Array.from({ length: 7 }, (_, i) => {
    const geo = new T.BufferGeometry().setAttribute('position', pos)
    geo.setIndex(i === 6 ? [0, 1, 2, 0, 2, 1, 1, 2, 0, 2, 1, 0] : [0, 1, 2])
    const mesh = new T.Mesh(geo, m)
    mesh.name = 'Section ' + i
    body.add(mesh)
    return { mesh, geo, low: geo }
  })
  const report = {},
    submit = batchSectors(cells, report, 9)
  const batches = body.children.filter((o) => o.userData.drawOnly)
  assert.equal(batches.length, 2)
  for (const b of batches) {
    assert.ok(b.geometry.boundingSphere, 'Sorting must never scan the shared store on first draw')
    assert.deepEqual(b.geometry.boundingSphere.center.toArray(), [0.5, 0.5, 0])
    assert.ok(b.geometry.boundingBox.containsPoint(new T.Vector3(0, 1, 0)))
  }
  for (let i = 0; i < 4; i++) {
    for (const c of cells) c.mesh.layers.set(0)
    submit(false)
    assert.ok(report.batchIndices <= 9)
    assert.ok(cells[6].mesh.layers.isEnabled(0))
    if (i === 2) assert.equal(report.deferred, 1)
    const total = body.children
      .filter((o) => o.visible && o.layers.isEnabled(0))
      .reduce((s, o) => s + Math.min(o.geometry.index.count, o.geometry.drawRange.count), 0)
    assert.equal(total, 30)
  }
})

// Use an odd number of 16-bit indices and a nonzero source offset. The
// aligned tail belongs to the new GPU buffer, never to the next geometry.
test('initial mapped indices are byte-exact, reusable, and fail back to Three', () => {
  const flags = { INDEX: 16, STORAGE: 128 }
  const normal = [],
    made = [],
    slots = new Map()
  let fail = false,
    destroyed = 0
  const backend = {
    attributeUtils: {
      createAttribute(a, usage) {
        normal.push([a, usage])
      },
    },
    get(a) {
      if (!slots.has(a)) slots.set(a, {})
      return slots.get(a)
    },
    device: {
      createBuffer(desc) {
        assert(desc.mappedAtCreation)
        assert.equal(desc.size % 4, 0)
        const bytes = new ArrayBuffer(desc.size)
        const b = {
          desc,
          bytes,
          open: true,
          getMappedRange() {
            if (fail) throw Error('no memory')
            return bytes
          },
          unmap() {
            this.open = false
          },
          destroy() {
            destroyed++
          },
        }
        made.push(b)
        return b
      },
    },
  }
  initialIndices(backend, flags)
  const make = (attr, usage = 28) => backend.attributeUtils.createAttribute(attr, usage)
  for (const Type of [Uint16Array, Uint32Array]) {
    const src = new Type(262151).fill(23)
    const view = src.subarray(1, src.length - 1)
    view.fill(17)
    const attr = new T.BufferAttribute(view, 1)
    make(attr)
    make(attr)
    const b = backend.get(attr).buffer
    assert(!b.open)
    assert.equal(b.desc.usage, 28)
    assert.deepEqual(new Type(b.bytes, 0, view.length), view)
    assert.equal(new Uint8Array(b.bytes).at(-1), 0)
    make(attr, 28 | flags.STORAGE)
    make(attr, 32)
  }
  assert.equal(made.length, 2)
  assert.equal(normal.length, 4)
  make(new T.Uint16BufferAttribute([1, 2, 3], 1))
  make(new T.Uint8BufferAttribute(new Uint8Array(525000), 1))
  fail = true
  const large = new T.BufferAttribute(new Uint32Array(150000), 1)
  make(large)
  assert.equal(destroyed, 1)
  assert.equal(normal.length, 7)
  assert.equal(backend.get(large).buffer, undefined)
  fail = false
  make(large)
  assert.equal(made.length, 4)
  assert.equal(backend.get(large).buffer, made.at(-1))
})
