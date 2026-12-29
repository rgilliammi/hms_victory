// Bracket real passes with GPU clocks in a separate untimed replay.
export async function passCost(isolate = false) {
  const app = window.victory,
    d = app.renderer.backend.device
  const proto = GPUCommandEncoder.prototype,
    old = proto.beginRenderPass,
    compute = proto.beginComputePass
  const copy = proto.copyTextureToTexture
  const qs = d.createQuerySet({ type: 'timestamp', count: 512 })
  const buf = d.createBuffer({ size: 4096, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC })
  const read = d.createBuffer({ size: 4096, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
  const out = []
  let names = [],
    skipped = 0
  // One timestamp owner per pass. Leave the viewer timer alone outside this diagnostic.
  const wasProbing = app.metrics.passProbe
  app.metrics.passProbe = true
  const stamps = (i) => ({ querySet: qs, beginningOfPassWriteIndex: i, endOfPassWriteIndex: i + 1 })
  proto.beginComputePass = function (opt = {}) {
    if (opt.timestampWrites) {
      skipped++
      return compute.call(this, opt)
    }
    const i = names.length * 2
    names.push(['compute', opt.label || '', false, false])
    return compute.call(this, { ...opt, timestampWrites: stamps(i) })
  }
  proto.beginRenderPass = function (opt) {
    if (opt.timestampWrites) {
      skipped++
      return old.call(this, opt)
    }
    const i = names.length * 2
    names.push([
      opt.label || '',
      opt.colorAttachments[0]?.view?.label || '',
      !!opt.depthStencilAttachment,
      !!opt.colorAttachments[0]?.resolveTarget,
    ])
    return old.call(this, {
      ...opt,
      timestampWrites: stamps(i),
    })
  }
  const copies = []
  proto.copyTextureToTexture = function (s, t, size) {
    copies.push([names.length, size.width, size.height, s.texture.format])
    return copy.call(this, s, t, size)
  }
  const backend = app.renderer.backend
  const draw = backend.draw
  const mat = new Map(Object.entries(app.ship.materials).map(([k, v]) => [v, k]))
  let variant = 'normal'
  const modes = isolate
    ? ['normal', 'sea', 'rig', 'guns', 'plate', 'metal', 'cloth', 'wood', 'paint', 'section', 'normal']
    : ['normal']
  if (isolate)
    backend.draw = function (ro, ...args) {
      const o = ro.object,
        m = mat.get(o.material)
      if (!ro.camera.isOrthographicCamera && variant !== 'normal') {
        if (variant === 'sea' && o.name === 'Sea') return
        if (variant === 'rig' && (o.parent === app.ship.rig || o.name === 'Ropes')) return
        if (variant === 'guns' && o.userData.ordnanceTier) return
        if (variant === 'plate' && (m === 'deck' || m === 'hull')) return
        if (variant === 'section' && (o.name.startsWith('Section ') || o.name === 'Sector batch')) return
        if (variant === m) return
      }
      return draw.call(this, ro, ...args)
    }
  try {
    for (const mode of modes)
      for (let j = 0; j < 6; j++) {
        variant = mode
        names = []
        skipped = 0
        copies.length = 0
        app.sun.shadow.needsUpdate = true
        app.frame()
        if (!names.length || skipped)
          throw Error('Incomplete pass timing. Timed ' + names.length + ', skipped ' + skipped)
        const e = d.createCommandEncoder()
        e.resolveQuerySet(qs, 0, 2 * names.length, buf, 0)
        e.copyBufferToBuffer(buf, 0, read, 0, 4096)
        d.queue.submit([e.finish()])
        await read.mapAsync(GPUMapMode.READ)
        const a = new BigUint64Array(read.getMappedRange())
        const first = a.subarray(0, names.length * 2).reduce((x, y) => (x < y ? x : y))
        out.push({
          variant,
          passes: names.map((k, i) => [
            ...k,
            Number(a[2 * i + 1] - a[2 * i]) / 1e6,
            Number(a[2 * i] - first) / 1e6,
          ]),
          copies: [...copies],
        })
        read.unmap()
      }
  } finally {
    if (isolate) backend.draw = draw
    app.metrics.passProbe = wasProbing
    proto.beginComputePass = compute
    proto.beginRenderPass = old
    proto.copyTextureToTexture = copy
    qs.destroy()
    buf.destroy()
    read.destroy()
  }
  return out
}
