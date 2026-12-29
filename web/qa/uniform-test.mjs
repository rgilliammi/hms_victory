import { test } from 'node:test'
import assert from 'node:assert/strict'
import { uniformWrites } from '../src/uniformWrites.js'

function mockGPU(t) {
  for (const [name, value] of Object.entries({
    GPUShaderStage: { COMPUTE: 4 },
    GPUBufferUsage: { COPY_DST: 8, UNIFORM: 64 },
  })) {
    if (globalThis[name]) continue
    globalThis[name] = value
    t.after(() => {
      delete globalThis[name]
    })
  }
}
function setup() {
  const data = new WeakMap()
  const orders = []
  const native = []
  const backend = {
    isWebGPUBackend: true,
    get(key) {
      if (!data.has(key)) data.set(key, {})
      return data.get(key)
    },
    delete(key) {
      data.delete(key)
    },
    createUniformBuffer(b) {
      native.push(b)
    },
    destroyUniformBuffer(b) {
      native.push(b)
    },
    updateBinding(b) {
      native.push(b)
    },
    device: {
      limits: { minUniformBufferOffsetAlignment: 256 },
      createBuffer({ size }) {
        return {
          size,
          bytes: new Uint8Array(size),
          destroy() {
            this.disposed = true
          },
        }
      },
      createBindGroup(d) {
        return d.entries.map((e) => e.resource)
      },
      queue: {
        writeBuffer(gpu, start, array, offset, size) {
          assert(!gpu.disposed)
          gpu.bytes.set(array.subarray(offset, offset + size), start)
          orders.push([start, size])
        },
      },
    },
    bindingUtils: {
      createBindGroup(group) {
        const entries = group.bindings.map((item, binding) => ({
          binding,
          resource: item.isUniformsGroup ? { buffer: this.backend.get(item).buffer } : item,
        }))
        return this.backend.device.createBindGroup({ entries })
      },
    },
    finishCompute() {
      orders.push('compute')
    },
    finishRender() {
      orders.push('finish')
    },
    copyFramebufferToTexture() {
      orders.push('copy')
    },
  }
  backend.bindingUtils.backend = backend
  uniformWrites(backend)
  function add(size = 16, visibility = 7) {
    const b = {
      isUniformsGroup: true,
      visibility,
      buffer: new Float32Array(size / 4),
      byteLength: size,
      updateRanges: [],
    }
    backend.createUniformBuffer(b)
    return b
  }
  return { backend, orders, native, add }
}

test('packed draws keep aligned offsets, separate sizes and exact integer bits across passes', (t) => {
  mockGPU(t)
  const { backend: b, add, orders, native } = setup()
  const x = add(),
    y = add(400),
    z = add(48)
  const texture = { sample: 'unchanged' }
  const [u, v, w, o] = b.bindingUtils.createBindGroup({ bindings: [x, texture, y, z] })
  assert.equal(v, texture)
  assert.equal(u.buffer, w.buffer)
  assert.equal(u.buffer, o.buffer)
  assert.deepEqual([u.offset, u.size, w.offset, w.size, o.offset, o.size], [0, 16, 256, 400, 768, 48])
  const ints = new Uint32Array(y.buffer.buffer)
  ints[0] = 0x7fa007e1
  b.updateBinding(y)
  assert.deepEqual(orders, [])
  b.copyFramebufferToTexture()
  assert.deepEqual(orders, [[256, 400], 'copy'])
  const gpu = new Uint32Array(u.buffer.bytes.buffer)
  assert.equal(gpu[64], ints[0])
  b.destroyUniformBuffer(y)
  assert(!u.buffer.disposed)
  x.buffer[0] = 2
  b.updateBinding(x)
  z.buffer[0] = 7
  b.updateBinding(z)
  x.buffer[0] = 3
  b.updateBinding(x)
  b.finishRender()
  assert.deepEqual(orders.slice(2), [[0, 816], 'finish'])
  assert.equal(gpu[64], ints[0])
  const drawn = new Float32Array(u.buffer.bytes.buffer)
  assert.deepEqual([drawn[0], drawn[192]], [3, 7])
  b.destroyUniformBuffer(x)
  b.destroyUniformBuffer(z)
  assert.equal(u.buffer.disposed, true)
  b.finishRender()
  assert.equal(orders.length, 5)
  assert.equal(native.length, 0)
})

test('allocator rolls over at a page boundary and leaves compute and large arrays alone', (t) => {
  mockGPU(t)
  const { backend: b, add, native, orders } = setup()
  const items = Array.from({ length: 33 }, () => add(4096))
  for (const v of items) b.updateBinding(v)
  b.finishCompute()
  assert.deepEqual(orders, [[0, 131072], [0, 4096], 'compute'])
  assert.notEqual(b.get(items[0]).buffer, b.get(items[32]).buffer)
  const large = add(8192),
    compute = add(64, 4)
  b.updateBinding(large)
  b.destroyUniformBuffer(compute)
  assert.deepEqual(native, [large, compute, large, compute])
})
