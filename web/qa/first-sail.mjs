// Production cold start and interactive frame gaps. Use the installed browsers
// with a fresh profile, normal vsync and no GPU flags or quality overrides.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { previousViewer } from './previous-viewer.mjs'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { mapCameras } from './camera-filter.mjs'
import { runFirefox } from './firefox.mjs'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const [out, engine = 'firefox', w = '1920', h = '1080', samples = '240', mode = 'standard', speed = '0'] =
  process.argv.slice(2)
const width = Number(w),
  height = Number(h),
  count = Number(samples),
  mbps = Number(speed)
if (
  !out ||
  !['firefox', 'chrome'].includes(engine) ||
  !['standard', 'aboard', 'cinema', 'reflection', 'squall'].includes(mode) ||
  !Number.isInteger(count) ||
  count < 0 ||
  count > 8192 ||
  ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 8192) ||
  !Number.isFinite(mbps) ||
  mbps < 0 ||
  (mbps && engine !== 'chrome')
)
  throw Error('Usage: node qa/first-sail.mjs output engine width height frames mode [Chrome Mbit/s]')

const diagnostic = process.env.VICTORY_DIAGNOSE === '1'
const salvo = process.env.VICTORY_GUNNERY === '1'
if (salvo && (mode === 'aboard' || count < 240 || diagnostic))
  throw Error('Use a desktop mode with at least 240 live frames for a broadside')

// Replay the same measured camera sites in a real window on both
// engines. Keep ordinary moving daylight here. lighting-run separately
// reproduces each map's exact sun and unlimited frame submission.
const probes = process.env.VICTORY_PROBES
  ? mapCameras(JSON.parse(readFileSync(process.env.VICTORY_PROBES, 'utf8')), true)
  : []
if (probes.length && (salvo || diagnostic || mode !== 'standard' || count < 48))
  throw Error('Use at least 48 live standard frames for a map replay')
const options = { count, salvo, probes }

// Optional instrumented run. Never use these timings for FPS comparisons.
function traceGPU() {
  if (!window.GPUDevice) return
  const shaders = new WeakMap()
  const pipelineUsage = new WeakMap()
  // Only the first call controls the backing store. Re-requesting a 2D
  // context with readback enabled after drawing cannot fix the stall.
  const painted = new WeakMap()
  const context = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, opts, ...args) {
    const result = context.call(this, type, opts, ...args)
    if (result && type === '2d' && !painted.has(this)) painted.set(this, !!opts?.willReadFrequently)
    return result
  }
  let id = 0
  let origin
  Object.defineProperty(window, 'victory', {
    configurable: true,
    set(a) {
      Object.defineProperty(window, 'victory', { configurable: true, writable: true, value: a })
      const names = new Map(Object.entries(a.ship.materials).map(([k, m]) => [m, k]))
      const backend = a.renderer.backend
      // Attach a draw name to newly resident buffers and CPU time.
      // Driver calls can return quickly even when JS waits on mapped memory.
      for (const path of ['_geometries', '_nodes', '_bindings', '_pipelines']) {
        const manager = a.renderer[path]
        const update = manager.updateForRender
        manager.updateForRender = function (ro, ...args) {
          const start = performance.now()
          const bytes = counters['createBuffer:large']?.bytes || 0
          const result = update.call(this, ro, ...args)
          const t = performance.now() - start
          const allocated = (counters['createBuffer:large']?.bytes || 0) - bytes
          if (t >= 4 || allocated > 512 * 1024) {
            const key = [
              path,
              ro.object.name || ro.object.parent?.name || ro.object.type,
              names.get(ro.object.material) || ro.object.material?.name || ro.object.material?.type,
            ]
            ;(counters.costs ??= []).push([...key, Math.round(t), Math.round(allocated / 1024)])
          }
          return result
        }
      }
      const original = backend.createRenderPipeline
      backend.createRenderPipeline = function (ro, ...args) {
        origin = [
          names.get(ro.material) || ro.material.type,
          ro.object.name || ro.object.parent?.name || ro.object.type,
          ro.object.receiveShadow,
        ]
        try {
          return original.call(this, ro, ...args)
        } finally {
          origin = null
        }
      }
    },
  })
  window.inventory = (a) => {
    const ship = a.ship
    const labels = new Map(Object.entries(ship.materials).map(([k, m]) => [m, k]))
    const backend = a.renderer.backend
    const seen = new Set()
    const ranges = new Map()
    function range(a) {
      if (!a) return null
      if (ranges.has(a)) return ranges.get(a)
      let min = Infinity,
        max = -Infinity
      if (!a.normalized)
        for (const v of a.array) {
          min = Math.min(min, v)
          max = Math.max(max, v)
        }
      const result = [a.array.constructor.name.slice(0, -5), min, max]
      ranges.set(a, result)
      return result
    }
    const meshes = []
    const inside = new Set(ship.node.Static_inside.children)
    const outside = new Set(ship.node.Static_outside.children)
    a.scene.traverse((o) => {
      if (!o.isMesh) return
      const g = o.geometry
      let allocated = 0,
        pending = 0,
        resident = 0
      const attrs = [g.index, ...Object.values(g.attributes), o.instanceMatrix]
      for (const attr of attrs) {
        if (!attr) continue
        const base = backend.getBufferAttribute(attr)
        const buffer = backend.has(base) && backend.get(base).buffer
        if (buffer) resident += buffer.size
        if (seen.has(base)) continue
        seen.add(base)
        if (buffer) allocated += buffer.size
        else pending += base.array.byteLength
      }
      let area = ''
      for (let p = o; p; p = p.parent) {
        if (inside.has(p)) area = 'inside'
        if (outside.has(p)) area = 'outside'
        if (p.parent === ship.body && !area) area = p.name || 'body'
        if (p.parent === ship.rig && !area) area = p.name || 'rig'
      }
      if (!g.boundingBox && g.attributes.position?.itemSize === 3) g.computeBoundingBox()
      const bbox =
        g.boundingBox &&
        [...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()].map((n) => Math.round(n * 100) / 100)
      meshes.push({
        area,
        name: o.name || o.type,
        parent: o.parent?.name,
        mat: labels.get(o.material) || o.material.type,
        enclosed: !!o.userData.belowSill,
        resident,
        allocated,
        pending,
        bbox,
        count: o.count,
        transparent: o.material.transparent,
        visible: o.visible && o.layers.isEnabled(0),
        cast: o.castShadow,
        pos: g.attributes.position?.id,
        verts: g.attributes.position?.count,
        inds: g.index?.count,
        material: o.material.id,
        attrs: labels.has(o.material) && ['normal', 'color', 'uv', 'uv1'].map((k) => range(g.attributes[k])),
      })
    })
    return meshes
  }
  let counters = {}
  window.flushGPU = () => {
    const snapshot = counters
    counters = {}
    return snapshot
  }
  function track(type, name, size) {
    const original = type.prototype[name]
    if (!original) return
    type.prototype[name] = function (...args) {
      const bytes = size?.(...args) || 0
      const k = name + (size ? (bytes < 4096 ? ':small' : ':large') : '')
      const bin = (counters[k] ??= { calls: 0, bytes: 0, ms: 0, max: 0 })
      const start = performance.now()
      const value = original.apply(this, args)
      const t = performance.now() - start
      bin.calls++
      if (name === 'writeBuffer' && args[0].usage & GPUBufferUsage.UNIFORM) {
        bin.uniformCalls = (bin.uniformCalls || 0) + 1
        bin.uniformBytes = (bin.uniformBytes || 0) + bytes
      }
      bin.bytes += bytes
      bin.ms += t
      bin.max = Math.max(bin.max, t)
      if (name === 'setPipeline') {
        const usage = pipelineUsage.get(args[0])
        if (usage) usage.calls++
      }
      if (name === 'createShaderModule') shaders.set(value, [++id, args[0].code.length])
      if (name === 'createRenderPipeline' || name === 'createRenderPipelineAsync') {
        const { vertex, fragment, multisample } = args[0]
        const usage = { label: args[0].label, calls: 0 }
        if (name === 'createRenderPipelineAsync')
          value.then(
            (p) => pipelineUsage.set(p, usage),
            () => {}
          )
        else pipelineUsage.set(value, usage)
        ;(bin.pipelines ??= []).push([
          Math.round(start),
          origin,
          shaders.get(vertex?.module),
          shaders.get(fragment?.module),
          multisample?.count,
          vertex?.buffers?.map((b) => b?.arrayStride),
          usage,
        ])
      }
      if (name === 'createComputePipeline' || name === 'createComputePipelineAsync') {
        const s = args[0].compute
        ;(bin.kernels ??= []).push([Math.round(start), args[0].label, shaders.get(s.module)])
      }
      if (name === 'copyExternalImageToTexture') {
        const s = args[0].source
        ;(bin.images ??= []).push([
          s.currentSrc?.split('/').at(-1)?.slice(0, 60) || s.constructor.name,
          s.width,
          s.height,
          Math.round(t),
          Math.round(start),
          painted.get(s),
        ])
      }
      return value
    }
  }
  track(GPUDevice, 'createBuffer', (d) => d.size)
  track(GPUQueue, 'writeBuffer', (_, __, data, first = 0, n) => {
    const k = data.BYTES_PER_ELEMENT || 1
    return n == null ? data.byteLength - first * k : n * k
  })
  for (const key of [
    'createBindGroup',
    'createShaderModule',
    'createRenderPipeline',
    'createRenderPipelineAsync',
    'createComputePipeline',
    'createComputePipelineAsync',
  ])
    track(GPUDevice, key)
  for (const key of ['submit', 'copyExternalImageToTexture', 'writeTexture']) track(GPUQueue, key)
  for (const key of ['copyTextureToTexture', 'finish']) track(GPUCommandEncoder, key)
  for (const key of ['setBindGroup', 'setVertexBuffer', 'setPipeline', 'drawIndexed', 'draw'])
    track(GPURenderPassEncoder, key)
}

function observe() {
  performance.setResourceTimingBufferSize(2000)
  const marks = (window.sailingMarks = [])
  new MutationObserver((_, o) => {
    const text = document.querySelector('#loadmsg')?.textContent
    if (text && text !== marks.at(-1)?.[0]) marks.push([text, performance.now()])
    if (document.querySelector('#go')?.hidden === false) {
      marks.push(['controls', performance.now()])
      o.disconnect()
    }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] })
}

async function sail({ count, salvo, probes }) {
  const start = performance.now()
  while (document.querySelector('#go')?.hidden !== false) {
    if (
      performance.now() - start > 180000 ||
      /needs a working|unable to load|could not be loaded/i.test(
        document.querySelector('#loadmsg')?.textContent || ''
      )
    )
      throw Error(document.body.innerText.slice(0, 300))
    await new Promise((r) => setTimeout(r, 16))
  }
  const ready = performance.now()
  const a = window.victory,
    b = window.aboard
  const resources = performance
    .getEntriesByType('resource')
    .map((r) => [
      r.name.split('/').pop().slice(0, 80),
      r.startTime,
      r.responseEnd,
      r.encodedBodySize,
      r.transferSize,
      r.decodedBodySize,
    ])
  const stages = performance.getEntriesByType('mark').map((r) => [r.name, r.startTime])
  const startup = window.flushGPU?.()
  const inventory = a && window.inventory?.(a)
  const coldHold = a?.ship.refit.hold && { ...a.ship.refit.hold }
  const dev = a?.renderer.backend.device
  const adapter = dev?.adapterInfo
  // A GPU pipeline cache hit can still hide many synchronous TSL builds
  // on the main thread. Track both layers during the first camera change.
  const builds = []
  if (a && window.flushGPU) {
    const debug = a.renderer.debug
    const previous = debug.onNodeBuilderCreated
    debug.onNodeBuilderCreated = (builder, ro) => {
      previous?.(builder, ro)
      // The same callback receives compute nodes for the sea FFT.
      if (!ro.object || !ro.material || ro.object.material !== ro.material) return
      const m = ro.material
      builds.push([
        m.name || m.type,
        m.userData.print ?? null,
        ro.object.name || ro.object.parent?.parent?.name || '',
      ])
    }
  }
  document.querySelector('#go').click()
  if (a) {
    a.drift = false
    a.quality(2)
  }
  const first = await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))
  )
  // The opening and camera changes can stall several frames before
  // steady sampling. Keep the compile and upload events in frame order
  // so we can also inspect the two frames ahead of a queue fence.
  function transition(i, dt) {
    const c = window.flushGPU()
    const render = [
      ...(c.createRenderPipeline?.pipelines || []),
      ...(c.createRenderPipelineAsync?.pipelines || []),
    ]
    const compute = [
      ...(c.createComputePipeline?.kernels || []),
      ...(c.createComputePipelineAsync?.kernels || []),
    ]
    const upload = (c['writeBuffer:large']?.bytes || 0) + (c['writeBuffer:small']?.bytes || 0)
    const allocated = (c['createBuffer:large']?.bytes || 0) + (c['createBuffer:small']?.bytes || 0)
    const slow = Object.entries(c)
      .filter(([, v]) => v.max >= 4)
      .map(([k, v]) => [k, Math.round(v.max)])
    return {
      i,
      ms: Math.round(dt),
      cpu: Math.round(a.metrics.cpu),
      gpu: Math.round(a.metrics.gpu),
      kb: Math.round(upload / 1024),
      newKB: Math.round(allocated / 1024),
      ...(builds.length ? { builds: builds.splice(0) } : {}),
      ...(slow.length ? { slow } : {}),
      ...(c.costs ? { costs: c.costs } : {}),
      ...(c.copyExternalImageToTexture ? { images: c.copyExternalImageToTexture.images } : {}),
      ...(render.length ? { render } : {}),
      ...(compute.length ? { compute } : {}),
    }
  }
  const trace = a && !!window.flushGPU
  const opening = trace ? transition(-1, first - ready) : undefined
  const runs = []
  async function sampleDraws() {
    if (!window.flushGPU || !a) return
    const backend = a.renderer.backend
    const labels = new Map(Object.entries(a.ship.materials).map(([name, m]) => [m, name]))
    const bins = new Map()
    const original = backend.draw
    backend.draw = function (ro, ...args) {
      const o = ro.object
      const key = [
        ro.camera.isOrthographicCamera ? 'ortho' : 'persp',
        (o.name || o.type).replace(/\d+/g, '#'),
        (o.parent?.name || '').replace(/\d+/g, '#'),
        labels.get(o.material) || o.material?.name || o.material?.type,
      ].join('/')
      const params = ro.getDrawParameters()
      const bin = bins.get(key) ?? { key, n: 0, tri: 0, materials: new Set(), groups: new Set() }
      bin.n++
      if (params) bin.tri += (params.vertexCount * params.instanceCount) / 3
      bin.materials.add(ro.material.id)
      for (const group of ro.getBindings()) bin.groups.add(group.id)
      bins.set(key, bin)
      return original.call(this, ro, ...args)
    }
    try {
      window.flushGPU()
      a.sun.shadow.needsUpdate = true
      await new Promise(requestAnimationFrame)
      return {
        counters: window.flushGPU(),
        groups: [...bins.values()]
          .map(({ materials, groups, ...bin }) => ({
            ...bin,
            materials: materials.size,
            groups: groups.size,
          }))
          .sort((a, b) => b.n - a.n),
      }
    } finally {
      backend.draw = original
    }
  }
  // Zero samples is a cold-start-only trial, still requiring two live frames.
  const route = salvo ? ['beam'] : a ? ['beam', 'mgd', 'cabin', 'qd', 'beam'] : ['aboard']
  for (const leg of !count ? [] : [...route, ...probes]) {
    const mapped = typeof leg === 'object'
    const view = mapped ? leg.name : leg
    const events = trace ? [] : undefined
    const times = [],
      cpu = [],
      gpu = [],
      draws = [],
      triangles = []
    let sample = -1
    const turn = runs.length > 0
    const up = a?.camera.up.clone().set(0, 1, 0)
    const before = performance.now()
    if (a) a.go(mapped && !leg.exterior ? 'marine' : view)
    if (mapped) {
      if (leg.exterior) a.camera.zoom = 1
      else {
        const [x, y, z, yaw, pitch] = leg.pose
        a.fp.perch = true
        a.fp.deck = leg.source.deck
        a.fp.p.set(x, y, z)
        a.fp.y = yaw
        a.fp.x = pitch
        a.camera.zoom = Math.tan((65 * Math.PI) / 360) / Math.tan((leg.fov * Math.PI) / 360)
      }
      a.camera.updateProjectionMatrix()
    }
    // Fire on the same bearing with the same spacing on both revisions.
    // Include the first use of powder in the measured interval.
    let charge
    if (salvo) {
      if (a.fx.powder) throw Error('Allocated smoke before firing')
      a.sim.ports = a.sim.portsWant = 1
      charge = a.ship.guns.filter((g) => g.side === 1).sort((g, h) => h.m.elements[12] - g.m.elements[12])
      if (charge.length !== 52) throw Error('Incomplete battery')
    }
    let last = before,
      next = 0,
      peak = 0,
      start
    for (let i = 0; i < count + 36; i++) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      if (document.hidden || (!a && !b) || a?.metrics.auto)
        throw Error('Benchmark lost visibility or fixed quality')
      if (trace) events.push(transition(i, now - last))
      times.push(now - last)
      last = now
      if (a) {
        if (charge) {
          if (i === 35) start = a.sim.t
          while (next < charge.length && a.sim.t >= start + 0.062 * next) {
            const g = charge[next++]
            a.fire(g)
            if (!g.rec) throw Error('Gun not ready')
          }
          peak = Math.max(peak, a.fx.powder?.geometry.instanceCount || 0)
        }
        const m = a.metrics
        if (turn) {
          const delta = (Math.cos((i * 2 * Math.PI) / count) * 2.5) / count
          if (a.fp.on) a.fp.y += delta
          else a.camera.position.sub(a.ctl.target).applyAxisAngle(up, delta).add(a.ctl.target)
        }
        cpu.push(m.cpu)
        if (i >= 36 && m.samples !== sample && m.gpu != null) gpu.push(m.gpu)
        sample = m.samples
        draws.push(a.renderer.info.render.drawCalls)
        triangles.push(a.renderer.info.render.triangles)
      } else triangles.push(b.frameStats.triangles)
    }
    const stats = (arr) => {
      if (!arr.length) return null
      const s = arr.slice().sort((x, y) => x - y)
      const at = (p) => s[Math.ceil(s.length * p) - 1]
      return {
        mean: s.reduce((v, t) => v + t, 0) / s.length,
        p50: at(0.5),
        p95: at(0.95),
        p99: at(0.99),
        max: s.at(-1),
      }
    }
    if (mapped) {
      if (leg.exterior) {
        if (a.fp.on || !a.ctl.enabled || !a.views[view]?.p) throw Error('Missed exterior ' + view)
      } else if (
        !a.fp.on ||
        !a.fp.perch ||
        a.fp.deck !== leg.source.deck ||
        Math.abs(a.camera.getEffectiveFOV() - leg.fov) > 1e-4 ||
        a.fp.p.toArray().some((v, i) => Math.abs(v - leg.pose[i]) > 0.0001)
      )
        throw Error('Missed first person position ' + view)
    }
    const steady = times.slice(36)
    const frame = stats(steady)
    runs.push({
      view,
      map: mapped ? leg : undefined,
      turn,
      salvo: charge && {
        fired: next,
        peak,
        seconds: a.sim.t - start,
        prepared: performance.getEntriesByName('victory:powderReady')[0]?.startTime,
      },
      frame,
      fps: 1000 / frame.mean,
      overBudget: steady.filter((n) => n >= 10).length,
      missedTime: steady.reduce((n, t) => n + (t >= 10 ? t : 0), 0) / (frame.mean * steady.length),
      over25: steady.filter((n) => n > 25).length,
      entry: stats(times.slice(0, 36)),
      cpu: stats(cpu.slice(36)),
      gpu: stats(gpu),
      draws: stats(draws.slice(36)),
      triangles: stats(triangles.slice(36)),
      times,
      events,
      probe: await sampleDraws(),
    })
  }
  // Exercise the optional firing pipelines separately, after the last
  // ordinary measurement. Check both usage and new synchronous creations.
  let firing
  if (trace && count >= 60 && a.fx.primeBattery) {
    if (a.fx.powder) throw Error('Unexpected firing in the survey')
    window.flushGPU()
    const gun = a.ship.guns.find((g) => g.side === 1 && g.deck === 'MGD')
    a.fire(gun)
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    firing = { count: a.fx.powder?.geometry.instanceCount, ...transition(-2, 0) }
  }
  const canvas = a?.renderer.domElement || document.querySelector('canvas')
  return JSON.stringify({
    agent: navigator.userAgent,
    adapter: adapter && [adapter.vendor, adapter.architecture, adapter.description],
    mode: location.search,
    viewport: [innerWidth, innerHeight],
    buffer: [canvas.width, canvas.height],
    dpr: devicePixelRatio,
    marks: window.sailingMarks,
    ready,
    first,
    resources,
    stages,
    startup,
    opening,
    firing,
    sources: startup && a?.ship.yard.stats.sectors.sources,
    assembly: a && {
      workers: a.ship.yard.stats.sectors.workers,
      overlapped: a.ship.yard.stats.sectors.overlapped,
      work: a.ship.yard.stats.sectors.work,
      fallback: a.ship.yard.stats.sectors.fallback,
      triangles: a.ship.yard.stats.sectors.triangles,
      reduced: a.ship.yard.stats.sectors.reduced,
    },
    inventory,
    coldHold,
    runs,
  })
}

function firefox(url, errors) {
  return runFirefox(url, errors, {
    width,
    height,
    preload: diagnostic ? [observe, traceGPU] : [observe],
    expression: '(' + sail.toString() + ')(' + JSON.stringify(options) + ')',
  })
}

async function chrome(url, errors) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: ['--disable-background-networking'],
  })
  try {
    const page = await browser.newPage({ viewport: { width, height } })
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 500)))
    page.on('console', (m) => {
      if (m.type() === 'error' && errors.length < 12) errors.push(m.text().slice(0, 500))
    })
    await page.addInitScript(observe)
    if (diagnostic) await page.addInitScript(traceGPU)
    if (mbps) {
      const session = await page.context().newCDPSession(page)
      await session.send('Network.enable')
      await session.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 40,
        downloadThroughput: mbps * 125000,
        uploadThroughput: mbps * 125000,
      })
    }
    const profile = process.env.VICTORY_CPU_START ? await page.context().newCDPSession(page) : null
    if (profile) {
      await profile.send('Profiler.enable')
      await profile.send('Profiler.setSamplingInterval', { interval: 2000 })
      await profile.send('Profiler.start')
    }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })
    const result = await page.evaluate(sail, options)
    if (profile) {
      const data = await profile.send('Profiler.stop')
      return JSON.stringify({ ...JSON.parse(result), profile: data.profile })
    }
    return result
  } finally {
    await browser.close()
  }
}

const fixedWake = process.env.VICTORY_FIXED_WAKE === '1'
if (fixedWake && (engine !== 'firefox' || !process.env.VICTORY_FIRST_COMMIT))
  throw Error('The static waterline compatibility control requires a Firefox baseline')
const baseline = process.env.VICTORY_FIRST_COMMIT
  ? await previousViewer(process.env.VICTORY_FIRST_COMMIT, { fixedWake })
  : null
const server = await preview({
  plugins: baseline ? [baseline.plugin] : [],
  preview: { host: '127.0.0.1', port: 0, open: false },
})
const errors = []
const cpu = () =>
  os.cpus().reduce(
    (o, c) => {
      o.idle += c.times.idle
      o.total += Object.values(c.times).reduce((s, v) => s + v, 0)
      return o
    },
    { idle: 0, total: 0 }
  )
try {
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?render=' + mode
  const before = cpu()
  const result = JSON.parse(await (engine === 'firefox' ? firefox : chrome)(url, errors))
  const after = cpu()
  result.hostBusy = 1 - (after.idle - before.idle) / (after.total - before.total)
  result.baseline = baseline?.info ?? null
  result.instrumented = diagnostic || !!result.profile
  console.log('Host utilisation', result.hostBusy, 'instrumented', result.instrumented)
  const { agent, adapter, viewport, buffer, marks, ready, first, runs, resources } = result
  console.log(
    result.stages
      .filter(([name]) => name.startsWith('victory:'))
      .map(([name, t]) => name.slice(8) + ' ' + Math.round(t))
      .join(' | ')
  )
  console.log({
    agent,
    adapter,
    viewport,
    buffer,
    marks: marks.slice(-10),
    ready,
    first,
    MB: resources.reduce((s, r) => s + r[3], 0) / 1e6,
  })
  console.table(
    runs.map((r) => ({
      view: r.view,
      fps: r.fps,
      p95: r.frame.p95,
      max: r.frame.max,
      entry: r.entry.max,
      cpu: r.cpu?.mean,
      gpu: r.gpu?.mean,
      over25: r.over25,
      draws: r.draws?.mean,
    }))
  )
  // A different server path must not penalise just the reference bundle.
  const js = resources.filter(([name, , , , , size]) => name.endsWith('.js') && size > 100000)
  if (!js.length || js.some(([, , , encoded, , size]) => !(encoded > 0 && encoded < size)))
    errors.push('Preview JavaScript compression missing from cold trial')
  if (!baseline) {
    const timeline = new Map(result.stages)
    const hulls = resources.filter(([name, , , bytes]) => name === 'ship.glb' && bytes > 0)
    if (hulls.length !== (mode === 'aboard' ? 0 : 1)) errors.push('Unexpected desktop hull transfers')
    if (mode !== 'aboard') {
      if (!(timeline.get('victory:requestHull') <= timeline.get('victory:device')))
        errors.push('Hull request postponed until after renderer setup')
      const decoder = resources.find(([name]) => name === 'draco_decoder.wasm')
      const fittings = resources.find(([name]) => name === 'ship.json')
      if (!(decoder?.[1] <= fittings?.[1]))
        errors.push('Hull decoder no longer requested with first ship inputs')
    }
  }
  if (salvo && (runs[0]?.salvo?.fired !== 52 || (!baseline && !runs[0].salvo.peak)))
    throw Error('Broadside did not complete in view. Increase the sample duration.')
  if (mode === 'standard' && diagnostic && !baseline) {
    const pipelines = ['createRenderPipeline', 'createRenderPipelineAsync'].flatMap(
      (k) => result.startup?.[k]?.pipelines ?? []
    )
    const kernels = ['createComputePipeline', 'createComputePipelineAsync'].flatMap(
      (key) => result.startup?.[key]?.kernels ?? []
    )
    // A live frame can beat the 16 ms ready-button poll. In that case
    // the four alternating wake passes appear in the same trace. Count
    // startup up to the actual submission and check FFT duplication
    // over the complete trace, including those first live frames.
    const timeline = new Map(result.stages)
    const submitted = Math.round(timeline.get('victory:submitted'))
    const openingKernels = kernels.filter(([at]) => at <= submitted)
    const waves = kernels.filter(([, name]) => name?.includes('Sea spectrum'))
    if (!openingKernels.length || !waves.length || waves.length > 4 || openingKernels.length > 20)
      errors.push('Check wave dispatches and startup kernels ' + waves.length + '/' + openingKernels.length)
    const sailPipelines = pipelines.filter(([, origin]) => origin?.[1].startsWith('Sail_')).length
    const primed = result.startup?.createRenderPipelineAsync?.calls || 0
    const canvas = result.startup?.copyExternalImageToTexture?.images ?? []
    const flags = canvas.filter(([, w, h]) => (w === 768 || w === 1024) && h === 512)
    const below = result.inventory.filter((o) => o.enclosed)
    const committed = below.reduce((sum, o) => sum + o.resident, 0)
    const deferred = below.reduce((sum, o) => sum + o.pending, 0)
    console.log({
      below: { cells: below.length, committed, deferred },
      pipelines: pipelines.length,
      primed,
      flagUploadMs: flags.reduce((sum, row) => sum + row[3], 0),
      sailPipelines,
      openingKernels: openingKernels.length,
      followingKernels: kernels.length - openingKernels.length,
      assembly: result.assembly,
      cargo: result.coldHold,
    })
    if (!below.length || committed) errors.push('Exterior uploaded enclosed workshops')
    // Check ordering, not an arbitrary time cutoff on a shared desktop.
    // External canvas transfers can stall behind queued WebGPU compilations.
    // A later GPU-backed canvas can simply inherit the wait avoided by
    // an earlier one. Check every painted 2D source, regardless of time.
    const stalls = canvas.filter((row) => row[5] === false && row[4] > timeline.get('victory:prime'))
    if (engine === 'firefox' && stalls.length)
      errors.push('Late GPU canvas readback ' + stalls.map((row) => row[1] + 'x' + row[2]))
    if (flags.length < 2 || flags.some((row) => row[4] > timeline.get('victory:prime')))
      errors.push('Flag textures submitted after shader work')
    if (
      primed < 48 ||
      ['clouds', 'waves', 'filters'].some(
        (k) => !(timeline.get('victory:' + k) <= timeline.get('victory:prime'))
      ) ||
      !(timeline.get('victory:prime') < timeline.get('victory:weatherDeck')) ||
      !(timeline.get('victory:primeOutfit') <= timeline.get('victory:cabinet')) ||
      !(timeline.get('victory:primedHull') <= timeline.get('victory:ship')) ||
      !(timeline.get('victory:primed') <= timeline.get('victory:ship'))
    )
      errors.push('Common shader setup slipped out of parallel assembly')
    // Reusing the fragment module still recompiles a pipeline if an
    // imported dye has four channels where the primer promised three.
    for (const [, origin, , fragment] of result.startup?.createRenderPipeline?.pipelines ?? []) {
      if (
        fragment?.[1] > 45000 &&
        ['paint', 'metal', 'wood', 'carved', 'cloth', 'gold'].includes(origin?.[0])
      )
        errors.push('Late opaque hull shader on ' + origin.join(' '))
    }
    if (!result.assembly.fallback && result.assembly.workers && !(result.assembly.overlapped >= 8))
      errors.push('Missing overlap between surface workers and fitting')
    if (sailPipelines > 4) errors.push('Canvas is compiling per-sail pipelines again')
    // Exercise actual browser submissions. A mock can miss a renderer version
    // which routes every object around the shared uniform pages.
    for (const row of runs) {
      const bins = Object.values(row.probe.counters)
      const calls = bins.reduce((s, b) => s + (b.uniformCalls || 0), 0)
      const bytes = bins.reduce((s, b) => s + (b.uniformBytes || 0), 0)
      const draws = row.probe.groups.reduce((s, g) => s + g.n, 0)
      console.log(row.view, 'graphics and compute uniform writes', calls, bytes, 'bytes per frame')
      if (!calls || calls > 0.5 * draws) errors.push('Per-draw uniform writes at ' + row.view)
    }
    // Inspect actual shader creations at camera changes. These formats
    // used to stall the first gun deck, cabin or quarterdeck frame.
    const late = runs.flatMap((r) => r.events.flatMap((e) => e.render || []))
    // Keep the existing whole-route budget across startup, entry and
    // every first visit including the optional firing effect.
    late.push(...(result.opening?.render ?? []), ...(result.firing?.render ?? []))
    if (count >= 60 && (!result.firing?.count || result.firing?.render?.length))
      errors.push('Cold firing pipelines')
    const all = [...pipelines, ...late]
    const flagCasters = all.filter(
      ([, origin, , , samples]) => samples === 1 && ['admiral', 'ensign'].includes(origin?.[1])
    )
    if (flagCasters.length !== 1) errors.push('Expected one shared flag shadow pipeline')
    // The deck chart, tabletop, roll and both books use a common
    // print layout. Two lookalike shader variants used to compile here.
    const printing = all.filter((row) => row[6].label.startsWith('renderPipeline_Cabin printing_'))
    if (printing.length !== 1) errors.push('Unexpected paper shader count ' + printing.length)
    if (all.length > 97) errors.push('Check for duplicate viewer pipelines ' + all.length)
    if (count >= 60) {
      const unused = result.startup?.createRenderPipelineAsync?.pipelines?.filter((p) => !p[6].calls) || []
      if (unused.length) errors.push('Unused primed shaders ' + unused.map((p) => p[6].label))
    }
    // Printers are a particularly easy regression. A different material
    // object per page must not rebuild the same lighting graph.
    const latePages = [result.opening, ...(runs[0]?.events ?? [])].flatMap(
      (e) => e?.builds?.filter(([, print]) => print != null) ?? []
    )
    if (latePages.length) errors.push('Cold paper builds on the broadside ' + JSON.stringify(latePages))
    const cabin = runs.find((r) => r.view === 'cabin')
    if (cabin && count >= 60 && !mbps) {
      const scans = cabin.events.flatMap((e) => e.images ?? []).filter(([, w, h]) => w === 3000 && h === 2133)
      const expected = engine === 'firefox' ? 'bellin.jpg' : 'ImageBitmap'
      if (scans.length !== 1 || scans[0][0] !== expected)
        errors.push('Check cabin chart upload ' + expected + ' ' + JSON.stringify(scans))
    }
    const firstVisit = [
      'Spyglass lens',
      'Spray and sparks',
      'Bow spill',
      'Laid breeching',
      'Joinery flame',
      'Visibility bounds',
      'Moving truck contacts',
      'Loose fall contact',
    ]
    for (const [, source] of late)
      if (firstVisit.includes(source?.[1])) errors.push('Late pipeline for ' + source[1])
    if (
      !result.coldHold ||
      result.coldHold.loaded ||
      result.coldHold.instances ||
      result.coldHold.casksLoaded ||
      result.coldHold.stonesLoaded
    )
      errors.push('Missing or warm hold on the opening exterior')
  }
  if (
    result.mode !== '?render=' + mode ||
    viewport[0] !== width ||
    viewport[1] !== height ||
    (!count ? !(first >= ready) : !runs.length) ||
    runs.some((r) => !r.triangles.mean) ||
    errors.length
  )
    throw Error('Invalid benchmark')
  captureWriter(out)('first-sail.json', JSON.stringify({ ...result, mbps }))
} finally {
  if (errors.length) console.error(errors)
  await server.close()
}
