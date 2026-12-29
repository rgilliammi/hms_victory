import { previousViewer } from './previous-viewer.mjs'
import { cameraFilter, mapCameras } from './camera-filter.mjs'
// Playback and uncapped animation benchmarks for the actual desktop viewer.
// The named lenses are shared with the Cycles gallery. Throttle only the
// submission backlog. Read pixels outside the measured frame interval.
import { preview } from 'vite'
import { liveTrial } from './live-trial.mjs'
import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { measureReplay, replays, shipSun } from './runtime-lenses.mjs'
import { surfaceViews } from './surface-views.mjs'
import { landmarks } from './landmarks.mjs'
const [root, out, pattern = '.', w = '1920', frames = '0', repeat = '1'] = process.argv.slice(2)
const viewport = { width: Number(w), height: (Number(w) * 9) / 16 }
const count = Number(frames)
const passes = Number(repeat)
const inspect = process.argv.includes('--inspect')
const watch = process.argv.includes('--watch')
const still = !count
const turn = process.argv.includes('--turn')
const live = process.argv.includes('--live')
const checkCasters = process.argv.includes('--check-casters')
if (checkCasters && (!live || turn || count < 360))
  throw Error('Check shadow updates on a fixed live view over at least 360 frames')
if (live && still) throw Error('Live timing requires frames')
if (turn && (still || count < 240)) throw Error('Use at least 240 frames per revolution')
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const selection = cameraFilter(pattern)
const probeArg = process.argv.indexOf('--probes')
const folder = process.argv[probeArg + 1]
if (probeArg >= 0 && (!folder || !/^[a-zA-Z0-9_-]+$/.test(folder) || process.env.VICTORY_PROBES))
  throw Error('Use one probe set')
const probeFile = probeArg >= 0 ? join(root, folder, 'probes.json') : process.env.VICTORY_PROBES
const originals = probeFile ? [] : replays(root)
const custom = process.argv.includes('--surface')
  ? surfaceViews(originals)
  : process.argv.includes('--landmarks')
    ? landmarks(originals)
    : null
const pool =
  custom && process.argv.includes('--include-controls') ? [...custom, ...originals] : (custom ?? originals)
const candidates = probeFile
  ? mapCameras(
      JSON.parse(readFileSync(probeFile, 'utf8')),
      process.argv.includes('--mixed') || (turn && 'beam')
    )
  : pool
const list = candidates.filter((v) => selection.test(v.name))
const cameraRecord =
  !probeFile && still ? JSON.parse(readFileSync(join(root, 'LiveDesktop', 'report.json'), 'utf8')) : null
const mode = process.argv.includes('--cinema') ? 'cinema' : 'standard'
if (
  (!list.length && !process.argv.includes('--exterior')) ||
  !Number.isInteger(viewport.height) ||
  !Number.isInteger(count) ||
  count < 0 ||
  !Number.isInteger(passes) ||
  passes < 1 ||
  (!still && (count < 48 || inspect))
)
  throw Error('Invalid replay')
const baseline = process.env.VICTORY_FIRST_COMMIT
  ? await previousViewer(process.env.VICTORY_FIRST_COMMIT)
  : null
const save = captureWriter(join(root, out))
const server = await preview({
  plugins: baseline ? [baseline.plugin] : [],
  preview: { host: '127.0.0.1', port: 0, open: false },
})
let browser, finishTrace
const display = process.argv.includes('--display')
if (display && (!live || still)) throw Error('Display requires live playback')
const stats = (a) => {
  const sorted = a.slice().sort((a, b) => a - b)
  const q = (x) => sorted[Math.round((sorted.length - 1) * x)]
  return {
    n: a.length,
    mean: a.reduce((s, v) => s + v, 0) / a.length,
    median: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
  }
}
async function setup(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'victory', {
      configurable: true,
      set(a) {
        Object.defineProperty(window, 'victory', { configurable: true, writable: true, value: a })
        a.paused = true
      },
    })
  })
  await page.goto(
    server.resolvedUrls.local[0] +
      '?render=' +
      mode +
      (inspect ? '&inspectLight' : '') +
      (watch ? '&dayWatch' : '')
  )
  await page.locator('#go').waitFor()
  await page.evaluate((native) => window.victory.quality(native ? 3 : 2), process.argv.includes('--native'))
  await page.locator('#go').click()
  if (process.argv.includes('--native')) {
    await page.locator('#s-q').selectOption('3', { force: true })
    if (!(await page.evaluate(() => window.victory.metrics.native && window.victory.q === 2)))
      throw Error('High native not selected')
  }
  await page.locator('#load').waitFor({ state: 'hidden' })
  await page.addStyleTag({
    content:
      'body > :not(canvas):not(:has(canvas)), #ui,#walk,#tip,#b-show,#load {visibility:hidden!important}',
  })
  return page.evaluate(async (manual) => {
    document.activeElement.blur()
    const a = window.victory
    a.drift = false
    a.paused = true
    if (manual) await a.renderer.setAnimationLoop(null)
    const device = a.renderer.backend.device
    device.lost.then((x) => {
      window.lost = x.message || 'GPU device lost'
    })
    const gpu = device.adapterInfo || {}
    return {
      renderer: document.querySelector('#lens').value,
      vendor: gpu.vendor,
      architecture: gpu.architecture,
      description: gpu.description,
      quality: a.q,
      auto: a.metrics.auto,
      buffer: [a.renderer.domElement.width, a.renderer.domElement.height],
      start: a.sim.t,
      msaa: a.renderer.samples,
    }
  }, !still)
}
function prepare({ shot, time, offset, manual }) {
  const a = window.victory
  const [x, y, z, yaw, pitch] = shot.pose
  a.paused = true
  a.go(shot.exterior ? shot.name : 'marine')
  a.weather({ ...a.w, time, sunOffset: offset, cloud: 0, wind: 13 })
  a.sim.ports = a.sim.portsWant = 1
  if (shot.exterior) {
    a.camera.zoom = 1
    a.camera.updateProjectionMatrix()
    a.fixed = 0.08
    return
  }
  a.fp.perch = true
  a.fp.deck = shot.source.deck
  a.fp.p.set(x, y, z)
  a.fp.y = yaw
  a.fp.x = pitch
  a.camera.zoom = Math.tan((65 * Math.PI) / 360) / Math.tan((shot.fov * Math.PI) / 360)
  a.camera.updateProjectionMatrix()
  a.fixed = manual ? 0.08 : 0
}
async function settle(manual) {
  const a = window.victory
  const start = performance.now()
  let stable = 0,
    last = 0,
    triangles = 0
  for (let i = 0; i < 240; i++) {
    await new Promise(requestAnimationFrame)
    if (manual) a.frame()
    triangles = a.renderer.info.render.triangles
    const exp = a.renderer.toneMappingExposure
    stable = Math.abs(exp - last) < 0.0002 ? stable + 1 : 0
    last = exp
    if (window.lost) throw Error(window.lost)
    if (i > 14 && stable > 5 && (manual || performance.now() - start > 680)) break
  }
  await a.renderer.backend.device.queue.onSubmittedWorkDone()
  return {
    exposure: last,
    fov: a.camera.getEffectiveFOV(),
    weather: a.w,
    elapsed: a.sim.t,
    world: a.camera.matrixWorld.toArray(),
    triangles,
    buffer: [a.renderer.domElement.width, a.renderer.domElement.height],
  }
}
// Fixed simulation time ensures both builds render exactly the same ship
// motion. No skipped rendering, hidden geometry, auto-resolution or readback.
async function elapsed({ count, warm, turn }) {
  const a = window.victory
  const queue = a.renderer.backend.device.queue
  const samples = [],
    cpu = [],
    gpu = []
  const outstanding = []
  let n = a.metrics.samples,
    triangles,
    calls
  const trace = []
  const up = a.camera.position.clone().set(0, 1, 0)
  const angle = (Math.PI * 2) / count
  async function next(index = -1) {
    const t = turn ? performance.now() : 0
    if (outstanding.length === 3) await outstanding.shift()
    const ready = turn ? performance.now() : 0
    await new Promise(requestAnimationFrame)
    const requested = turn ? performance.now() : 0
    if (turn && index >= 0) {
      if (a.fp.on) a.fp.y += angle
      else a.camera.position.sub(a.ctl.target).applyAxisAngle(up, angle).add(a.ctl.target)
    }
    a.frame()
    triangles = a.renderer.info.render.triangles
    if (turn && index >= 0)
      trace.push([
        (index * 360) / count + 360 / count,
        ready - t,
        requested - ready,
        performance.now() - requested,
        triangles,
      ])
    calls = a.renderer.info.render.drawCalls
    outstanding.push(queue.onSubmittedWorkDone())
    if (window.lost || document.hidden || !a.metrics.shadow || a.metrics.auto || a.q !== 2)
      throw Error(window.lost || 'Invalid real-time workload')
  }
  a.fixed = 1 / 60
  a.paused = false
  for (let i = 0; i < warm; i++) await next()
  await Promise.all(outstanding.splice(0))
  const t0 = a.sim.t
  const first = a.metrics.frame + 1
  const gpuIds = []
  n = a.metrics.samples
  const sample = () => {
    if (n !== a.metrics.samples && a.metrics.sampleFrame >= first) {
      gpu.push(a.metrics.gpu)
      gpuIds.push(a.metrics.sampleFrame - first)
    }
    n = a.metrics.samples
  }
  const start = performance.now()
  let last = start
  for (let i = 0; i < count; i++) {
    await next(i)
    const time = performance.now()
    samples.push(time - last)
    cpu.push(a.metrics.cpu)
    sample()
    last = time
  }
  await Promise.all(outstanding)
  const total = performance.now() - start
  sample()
  const tail = total - (last - start)
  a.paused = true
  if (Math.abs(a.sim.t - t0 - count / 60) > 0.00001 || !triangles || window.lost)
    throw Error(window.lost || JSON.stringify({ t0, end: a.sim.t, expected: count / 60, triangles, calls }))
  return {
    t0,
    t1: a.sim.t,
    total,
    tail,
    ...(turn ? { trace } : {}),
    frames: samples,
    gpuIds,
    cpu,
    gpu,
    ports: a.sim.ports,
    triangles,
    calls,
    final: a.ship.root.matrixWorld.toArray(),
    camera: a.camera.matrixWorld.toArray(),
    draw: [a.renderer.domElement.width, a.renderer.domElement.height],
  }
}
try {
  const args = ['--enable-unsafe-webgpu', '--disable-background-networking']
  if (display) args.push('--start-fullscreen')
  else if (!still) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync')
  browser = await chromium.launch({ channel: 'chrome', headless: !display, args })
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
  page.setDefaultTimeout(180000)
  const chunks = new Set(),
    errors = []
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname
    if (path.endsWith('.js')) chunks.add(path.split('/').pop())
    if (r.status() >= 400) errors.push(path + ' ' + r.status())
  })
  page.on('pageerror', (e) => {
    errors.push(e.message.slice(0, 750))
    console.error(e.message.slice(0, 350))
  })
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('WGSL')) {
      errors.push(m.text().slice(0, 1100))
      if (errors.length < 5) console.error(m.text().slice(0, 650))
    }
  })
  const device = await setup(page)
  console.log(device)
  if (display) {
    const { displayTrace } = await import('./display-trace.mjs')
    const actual = await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      scale: devicePixelRatio,
      screen: [screen.width, screen.height],
      visible: !document.hidden,
    }))
    console.log('Display configuration', actual)
    if (!actual.visible || actual.width !== viewport.width || actual.height !== viewport.height)
      throw Error('Viewport mismatch')
    Object.assign(viewport, actual)
    finishTrace = await displayTrace(browser, save)
  }
  if (
    device.quality !== 2 ||
    device.auto ||
    device.renderer !== mode ||
    device.buffer[0] < viewport.width ||
    device.buffer[1] < viewport.height
  )
    throw Error('Invalid renderer')
  if (process.argv.includes('--exterior')) {
    if (probeFile) throw Error('Use separate exterior and interior runs')
    const names = await page.evaluate(() =>
      Object.entries(window.victory.views)
        .filter(([, v]) => v.g === 'sea' && v.p)
        .map(([k]) => k)
    )
    const source = originals.find((v) => v.name === 'Skylight_vault').source
    list.length = 0
    for (const name of names) if (selection.test(name)) list.push({ name, source, pose: [], exterior: true })
    if (!list.length) throw Error('No sea cameras')
  }
  const meta = {
    baseline: baseline?.info ?? null,
    mode,
    turn,
    device,
    viewport,
    watch,
    chrome: browser.version(),
    args,
    count,
    passes,
    dt: 1 / 60,
    depth: live ? 'animationLoop' : 3,
    reverse: live && turn && process.argv.includes('--reverse-turn'),
    display,
    started: new Date().toISOString(),
    shaders: [...chunks].sort(),
    lenses: list.map((s) => s.name),
  }
  save('run.json', JSON.stringify(meta, null, 2))
  if (process.argv.includes('--shell')) {
    const { lightShell } = await import('./light-shell.mjs')
    const parts = []
    await page.exposeFunction('shellPart', (data) => parts.push(Buffer.from(data, 'base64')))
    const header = await page.evaluate(lightShell)
    const bytes = Buffer.concat(parts)
    if (!header.total || bytes.length !== 20 * header.total) throw Error('Incomplete lighting shell')
    save('shell.bin', bytes)
    save('shell.json', JSON.stringify({ ...header, sha256: hash(bytes) }, null, 2))
    console.log(header.total, 'opaque faces')
  }
  if (process.argv.includes('--sweep')) {
    if (still || !probeFile || viewport.width !== 3840 || !process.argv.includes('--mixed'))
      throw Error('Sweep requires timed mixed 4K grid')
    const { probeBatch, probes } = await import('./camera-sweep.mjs')
    const { grid } = JSON.parse(readFileSync(join(dirname(probeFile), 'map.json'), 'utf8'))
    const { walk, orbit } = probes(grid)
    const lengths = []
    for (const [key, poses] of [
      ['walk', walk],
      ['orbit', orbit],
    ]) {
      const shot = list.find((x) => (key === 'walk' ? !x.exterior : x.exterior && x.name === 'beam'))
      const [time, offset] = await page.evaluate(shipSun, [shot.source.sun, shot.source.deck])
      await page.evaluate(prepare, { shot, time, offset, manual: true })
      await page.evaluate(settle, true)
      const batchSize = 96,
        steps = 3
      for (let i = 0; i < poses.length; i += batchSize) {
        const batch = poses.slice(i, i + batchSize)
        const samples = await page.evaluate(probeBatch, { batch, steps })
        save(key + i + '.json', JSON.stringify(samples))
        if (errors.length) throw Error(errors.join(' ').slice(-900))
        if (!(i % (5 * batchSize))) console.log(key, i, poses.length)
      }
      lengths.push({ key, count: poses.length, batchSize, steps })
    }
    save('sweep.json', JSON.stringify({ ...meta, lengths, finished: new Date().toISOString() }, null, 2))
  } else if (process.argv.includes('--load-model')) {
    const { loadModel } = await import('./load-model.mjs')
    const boxes = await page.evaluate(loadModel)
    if (!boxes.length) throw Error('No sectors')
    save('boxes.json', JSON.stringify(boxes))
    console.log(boxes.length, 'clusters')
  } else {
    const results = []
    for (let pass = 0; pass < passes; pass++)
      for (const shot of pass % 2 ? [...list].reverse() : list) {
        const { name, source } = shot
        const [time, offset] = await page.evaluate(shipSun, [source.sun, source.deck])
        const original = cameraRecord?.results.find((x) => x.name === (source.control ?? name))
        if (
          still &&
          !shot.exterior &&
          !probeFile &&
          (Math.abs(time - original.weather.time) > 1e-5 ||
            Math.abs(offset - original.weather.sunOffset) > 1e-5)
        )
          throw Error('Changed ship clock')
        await page.evaluate(prepare, { shot, time, offset, manual: !still })
        const state = await page.evaluate(settle, !still)
        const measured = shot.exterior
          ? await page.evaluate((name) => {
              const a = window.victory
              const v = a.views[name]
              if (a.fp.on || !a.ctl.enabled || Math.abs(a.camera.getEffectiveFOV() - v.f) > 1e-4)
                throw Error('Invalid exterior ' + name)
              return {
                exterior: true,
                from: v.p,
                target: v.q,
                local: a.ship.root.matrixWorld.clone().invert().multiply(a.camera.matrixWorld).toArray(),
                quality: a.q,
              }
            }, name)
          : await page.evaluate(measureReplay, shot)
        const key = (passes > 1 ? 'p' + pass + '_' : '') + name
        if (process.argv.includes('--study')) {
          const { study } = await import('./cost-study.mjs')
          await study(page, key, save, liveTrial)
          continue
        }
        if (process.argv.includes('--stages')) {
          const { passCost } = await import('./pass-cost.mjs')
          const ablate = process.argv.includes('--pass-study')
          save(key + '_cost.json', JSON.stringify(await page.evaluate(passCost, ablate)))
          if (ablate) continue
        }
        if (still) {
          if (process.argv.includes('--isolate') && ['high', 'beam', 'quarter'].includes(name)) {
            const { isolate } = await import('./isolate.mjs')
            await isolate(page, name, save)
          }
          if (process.argv.includes('--shadow-history') && ['high', 'beam', 'quarter'].includes(name)) {
            const { shadowHistory } = await import('./isolate.mjs')
            await shadowHistory(page, name, save)
          }
          const ray = process.argv.indexOf('--pick')
          if (ray >= 0) {
            const { traceRays } = await import('./shots-ray.mjs')
            const sample = await traceRays(page, process.argv[ray + 1])
            save(key + '_rays.json', JSON.stringify(sample, null, 2))
          }
          for (const channel of inspect
            ? source.control && !process.argv.includes('--all-channels')
              ? [0, 1, 2, 3]
              : [0, 1, 2, 3, 4, 5, 6, 7, 8]
            : [0]) {
            if (inspect)
              await page.evaluate(async (i) => {
                window.victory.ship.inspection.value = i
                for (let j = 0; j < 5; j++) await new Promise(requestAnimationFrame)
              }, channel)
            const pic = await page.screenshot({ type: 'jpeg', quality: 97 })
            const file = key + (channel ? '_' + channel : '') + '.jpg'
            save(file, pic)
            results.push({ ...shot, ...state, measured, channel, pass, file, sha256: hash(pic) })
          }
          console.log(key, state.exposure, state.triangles)
        } else {
          const warm = results.length ? 36 : 90
          const cpuTrace = process.argv.includes('--cpu-trace')
            ? await page.context().newCDPSession(page)
            : null
          if (cpuTrace) {
            await cpuTrace.send('Profiler.enable')
            await cpuTrace.send('Profiler.setSamplingInterval', { interval: 150 })
            await cpuTrace.send('Profiler.start')
          }
          const trial = await page.evaluate(live ? liveTrial : elapsed, {
            count,
            warm,
            turn,
            reverse: meta.reverse,
          })
          if (checkCasters) {
            const { frames, indices, peak } = trial.casterUpdates
            console.log(key, 'shadow changes', frames, 'frames', indices, 'indices, peak', peak)
          }
          if (turn) {
            save(key + '_turn.json', JSON.stringify(trial.trace))
            delete trial.trace
          }
          if (cpuTrace) {
            const { profile } = await cpuTrace.send('Profiler.stop')
            await cpuTrace.detach()
            save(key + '_cpu.json', JSON.stringify(profile))
          }
          // Instrument a separate, untimed frame after draining the GPU queue.
          if (process.argv.includes('--draws')) {
            const draws = await page.evaluate(() => {
              const a = window.victory,
                backend = a.renderer.backend
              const bins = new Map()
              const labels = new Map(Object.entries(a.ship.materials).map(([k, v]) => [v, k]))
              const original = backend.draw
              backend.draw = function (ro, ...args) {
                const o = ro.object
                const key = [
                  ro.camera.isOrthographicCamera ? 'ortho' : 'persp',
                  o.name || o.type,
                  o.parent?.name,
                  labels.get(o.material) || o.material.name || o.material.type,
                ].join('/')
                const bounds = o.geometry.boundingBox
                const bin = bins.get(key) ?? {
                  key,
                  n: 0,
                  tri: 0,
                  section: !!o.userData.sectionGeometry,
                  bounds: bounds
                    ? [...bounds.min.toArray(), ...bounds.max.toArray()].map((v) => Math.round(v * 100) / 100)
                    : null,
                }
                const params = ro.getDrawParameters()
                bin.n++
                if (params) bin.tri += (params.vertexCount * params.instanceCount) / 3
                bins.set(key, bin)
                return original.call(this, ro, ...args)
              }
              try {
                // elapsed() pauses the clock. Include the moving frame’s sun pass.
                a.sun.shadow.needsUpdate = true
                a.frame()
              } finally {
                backend.draw = original
              }
              return Array.from(bins.values()).sort((a, b) => b.n - a.n)
            })
            save(key + '_draws.json', JSON.stringify(draws, null, 2))
          }
          const { total, frames, cpu, gpu, ...motion } = trial
          const fps = (count * 1000) / total
          const record = {
            name,
            pass,
            measured,
            state,
            motion,
            warm,
            total,
            fps,
            ms: stats(frames),
            cpu: stats(cpu),
            gpu: gpu.length ? stats(gpu) : null,
          }
          if (errors.length) throw Error(errors.join(' ').slice(-1200))
          if (!Number.isFinite(fps) || state.buffer.some((v, i) => v !== trial.draw[i]) || trial.ports !== 1)
            throw Error('Invalid timing for ' + name)
          save(key + '.json', JSON.stringify({ ...record, frames, cpuSamples: cpu, gpuSamples: gpu }))
          results.push(record)
          console.log(
            key,
            'FPS',
            fps.toFixed(1),
            'p95',
            record.ms.p95.toFixed(1),
            'GPU',
            record.gpu?.median.toFixed(1),
            trial.triangles
          )
        }
        if (errors.length) throw Error(errors.join(' ').slice(-1200))
      }
    save(
      'report.json',
      JSON.stringify(
        { ...meta, shaders: [...chunks].sort(), results, finished: new Date().toISOString() },
        null,
        2
      )
    )
    if (checkCasters) {
      if (!results.some((r) => r.motion.casterUpdates.frames))
        throw Error('No changing shadow selections in this test. Use the hold and battery probes.')
      for (const { name, motion } of results)
        if (motion.casterUpdates.peak > 262144)
          throw Error('Shadow stream rewrite at ' + name + ' of ' + motion.casterUpdates.peak + ' indices')
    }
  }
} finally {
  await browser?.close()
  await server.close()
  if (finishTrace) await finishTrace()
}
