import { REVISION } from 'three/webgpu'

// The r188 backend emits a queue.writeBuffer for each separated range.
// The backing store of a small UniformsGroup is authoritative, including
// padding. Upload it once rather than sending many tiny commands.
export function uniformWrites(backend) {
  const original = backend.updateBinding
  if (!backend.isWebGPUBackend || typeof original !== 'function') return
  backend.updateBinding = function (binding) {
    if (binding.isUniformsGroup && binding.updateRanges.length > 1 && binding.buffer.byteLength <= 4096) {
      const array = binding.buffer
      const buffer = this.get(binding).buffer
      if (buffer && array.byteLength <= buffer.size) {
        this.device.queue.writeBuffer(buffer, 0, array)
        return
      }
    }
    return original.call(this, binding)
  }
  packUniforms(backend)
  if (/Chrome\//.test(globalThis.navigator?.userAgent || '')) initialIndices(backend)
}

// On Chrome an initial writeBuffer of a few MiB can block behind
// unrelated work on the GPU. Populate large unmodified index buffers
// when they are allocated. r188 still owns subsequent updates and
// disposal. Leave storage, converted types and vertex layouts to Three.
export function initialIndices(backend, usage = globalThis.GPUBufferUsage) {
  const { attributeUtils, device } = backend
  const original = attributeUtils?.createAttribute
  if (REVISION !== '188' || !usage || !device || !original) return
  attributeUtils.createAttribute = function (attribute, flags) {
    const a = attribute.array
    if (
      !(flags & usage.INDEX) ||
      flags & usage.STORAGE ||
      attribute.itemSize !== 1 ||
      attribute.isInterleavedBufferAttribute ||
      !(a instanceof Uint32Array || a instanceof Uint16Array) ||
      a.byteLength < 512 * 1024
    )
      return original.call(this, attribute, flags)
    const slot = backend.get(attribute)
    if (slot.buffer) return
    let buffer
    try {
      buffer = device.createBuffer({
        label: attribute.name,
        size: Math.ceil(a.byteLength / 4) * 4,
        usage: flags,
        mappedAtCreation: true,
      })
      const bytes = new Uint8Array(buffer.getMappedRange())
      bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
      buffer.unmap()
      slot.buffer = buffer
    } catch {
      // A mapped allocation can fail on a memory-constrained device.
      buffer?.destroy()
      return original.call(this, attribute, flags)
    }
  }
}

// Three r188 builds bind groups with one GPU buffer per object. In this
// ship that is hundreds of small queue writes per pass. Give each small
// graphics uniform group a permanent aligned slice instead. Each page
// keeps an exact CPU mirror so uploads can span unchanged neighbours.
function packUniforms(backend) {
  const { device, bindingUtils: utils, createUniformBuffer: create, destroyUniformBuffer: destroy } = backend
  if (
    REVISION !== '188' ||
    !device?.limits ||
    !utils?.createBindGroup ||
    !create ||
    !destroy ||
    !backend.finishRender ||
    !backend.finishCompute ||
    !backend.copyFramebufferToTexture
  )
    return
  const alignment = device.limits.minUniformBufferOffsetAlignment
  const capacity = 128 * 1024
  if (!(alignment > 0 && alignment <= capacity)) return
  const slices = new WeakMap()
  const dirty = new Set()
  let current
  function allocate() {
    return {
      gpu: device.createBuffer({
        label: 'Ship uniform page',
        size: capacity,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
      }),
      bytes: new Uint8Array(capacity),
      next: 0,
      live: 0,
      start: capacity,
      end: 0,
    }
  }
  function flush() {
    if (!dirty.size) return
    for (const page of dirty) {
      const { start, end } = page
      device.queue.writeBuffer(page.gpu, start, page.bytes, start, end - start)
      page.start = capacity
      page.end = 0
    }
    dirty.clear()
  }

  backend.createUniformBuffer = function (binding) {
    const data = this.get(binding)
    if (data.buffer) return
    // r188 marks object groups visible to all three stages, even on meshes.
    if (!binding.isUniformsGroup || binding.visibility === GPUShaderStage.COMPUTE)
      return create.call(this, binding)
    const size = binding.byteLength
    if (!(size > 0 && size <= 4096 && size % 4 === 0 && size === binding.buffer.byteLength))
      return create.call(this, binding)
    if (!current || current.next + size > capacity) current = allocate()
    const offset = current.next
    current.next += Math.ceil(size / alignment) * alignment
    current.live++
    data.buffer = current.gpu
    slices.set(binding, { page: current, offset, size })
  }
  backend.destroyUniformBuffer = function (binding) {
    const slot = slices.get(binding)
    if (!slot) return destroy.call(this, binding)
    slices.delete(binding)
    this.delete(binding)
    const page = slot.page
    if (!--page.live) {
      dirty.delete(page)
      if (page === current) current = undefined
      page.gpu.destroy()
    }
  }

  // Let Three prepare the whole descriptor, including texture views, dynamic
  // samplers and storage bindings. Interpose only for this call to its helper,
  // without mutating the device, browser prototypes or Three's shared module.
  const build = utils.createBindGroup
  utils.createBindGroup = function (group, layout) {
    const list = group.bindings
    if (!list.some((b) => slices.has(b))) return build.call(this, group, layout)
    const local = {
      get: (b) => backend.get(b),
      device: {
        importExternalTexture: (descriptor) => device.importExternalTexture(descriptor),
        createBindGroup(descriptor) {
          for (const entry of descriptor.entries) {
            const slot = slices.get(list[entry.binding])
            if (slot) {
              entry.resource.offset = slot.offset
              entry.resource.size = slot.size
            }
          }
          return device.createBindGroup(descriptor)
        },
      },
    }
    return build.call({ backend: local }, group, layout)
  }
  const update = backend.updateBinding
  backend.updateBinding = function (binding) {
    const slot = slices.get(binding)
    if (!slot) return update.call(this, binding)
    const { page, offset, size } = slot
    const array = binding.buffer
    if (slot.array !== array) {
      slot.array = array
      slot.bytes = new Uint8Array(array.buffer, array.byteOffset, size)
    }
    page.bytes.set(slot.bytes, offset)
    if (!page.end) dirty.add(page)
    page.start = Math.min(page.start, offset)
    page.end = Math.max(page.end, offset + size)
  }
  // A framebuffer copy can also close and submit the current render pass.
  for (const key of ['finishRender', 'finishCompute', 'copyFramebufferToTexture']) {
    const submit = backend[key]
    backend[key] = function (...args) {
      flush()
      return submit.apply(this, args)
    }
  }
}
