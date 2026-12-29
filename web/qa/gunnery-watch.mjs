// Fixed simulation steps for visual review, separate from real-time benchmarks.
// Every take gets a fresh ship. Record the live canvas and never write raw frames.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { encoder } from './movie.mjs'
import { previousViewer } from './previous-viewer.mjs'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const [out, ...selected] = process.argv.slice(2)
const fps = 24,
  width = 1280,
  height = 720
const views = {
  battery: { from: [-15, 7.1, 23.7], to: [1, 4.4, 14.6], fov: 31, frames: 96 },
  broadside: { from: [-24, 15, 78], to: [0, 9, 1.5], fov: 30, frames: 144, salvo: true },
  gunport: { from: [0.88, 4.43, 3.55], to: [1.3, 4.04, 8.51], deck: 'MGD', frames: 84 },
  impact: { from: [-15, 7.1, 23.7], to: [1, 4.4, 14.6], fov: 31, frames: 119, impact: true },
  dusk: { from: [-15, 7.1, 23.7], to: [1, 4.4, 14.6], fov: 31, frames: 96, time: 1130 },
}
const names = selected.length ? selected : Object.keys(views)
if (!out || names.some((key) => !Object.hasOwn(views, key)))
  throw Error('Supply a new capture directory or - for a diagnostic sample, then optional camera names')
const save = out === '-' ? null : captureWriter(out)
const mode = process.env.VICTORY_GUN_RENDER || 'standard'
if (!['standard', 'temporal', 'reflection', 'cinema'].includes(mode)) throw Error('Invalid desktop mode')
function prepare({ view, width, height, fps, mode, baseline }) {
  const a = window.victory
  a.drift = false
  a.paused = true
  a.fixed = 1 / fps
  a.renderer.frameAutoUpdate = false
  a.weather({ ...a.w, time: view.time ?? 840 })
  a.sim.portsWant = true
  a.sim.ports = 1
  a.sim.pose(0)
  const { from, to } = view
  if (view.deck) {
    a.go('marine')
    a.fp.deck = view.deck
    a.fp.perch = true
    a.fp.p.set(...from)
    a.fp.y = Math.atan2(from[2] - to[2], to[0] - from[0])
    a.fp.x = Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2]))
  } else {
    a.go('beam')
    const origin = a.ship.root.position
    a.camera.position.set(...from).add(origin)
    a.ctl.target.set(...to).add(origin)
    a.camera.fov = view.fov
    a.camera.updateProjectionMatrix()
  }
  const step = () => {
    a.renderer.updateFrame(1 / fps)
    a.frame()
  }
  for (let i = 0; i < 24; i++) step()
  const side = a.ship.guns
    .filter((g) => g.side === 1)
    .sort((g, h) => h.live.elements[12] - g.live.elements[12])
  const guns = view.salvo
    ? side
    : side.filter((g) => g.deck === 'MGD' && Math.abs(g.live.elements[12] - 1.3) < 0.1)
  if (guns.length !== (view.salvo ? 52 : 1)) throw Error('Check ' + guns.length + ' muzzle positions')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  a.snd.gun = a.snd.splash = () => {}
  // A depth bug can hide every particle as easily as it can let one
  // shine through wood. Move a test volume along a visible ray through
  // the breech, with the same projected diameter, and check both cases.
  function thickness(mesh) {
    const { renderer, camera } = a
    const g = mesh.geometry,
      count = g.instanceCount
    const bound = g.attributes.cloudBound,
      state = g.attributes.cloudState
    const path = camera.position
      .clone()
      .set(-0.26, -0.3, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
    const prevBound = bound.array.slice(0, 4),
      prevState = state.array.slice(0, 4)
    const scale = a.probeCost.contact.scale,
      original = scale.value
    function stamp(distance, dense = false) {
      const at = camera.position.clone().addScaledVector(path, distance)
      g.instanceCount = distance ? 1 : 0
      bound.setXYZW(0, at.x, at.y, at.z, (dense ? 0.5 : 0.048) * distance)
      state.setXYZW(0, dense ? 45 : 5, 1.54, 0.27, 0.95)
      state.needsUpdate = bound.needsUpdate = true
      renderer.updateFrame(0)
      a.redraw()
      ctx.drawImage(renderer.domElement, 0, 0, width, height)
      const size = Math.round(height * (dense ? 0.23 : 0.06))
      return ctx.getImageData(
        Math.round(0.37 * width - size / 2),
        Math.round(0.65 * height - size / 2),
        size,
        size
      ).data
    }
    try {
      const off = stamp(0)
      const delta = (next) => next.reduce((sum, x, i) => sum + Math.abs(x - off[i]), 0) / off.length
      const back = delta(stamp(10)),
        front = delta(stamp(0.34))
      if (!(front > 12 && back < 0.5)) throw Error('Breech occlusion ' + JSON.stringify({ front, back }))
      // Contact shadows use opaque depth. They should darken a visible
      // carriage but never trace its edges onto a thick intervening cloud.
      const surface = stamp(0, true),
        fog = stamp(0.34, true)
      scale.value = 7
      const change = (image, control) =>
        image.reduce((n, x, i) => n + Math.abs(x - control[i]), 0) / image.length
      const clear = change(stamp(0, true), surface)
      const through = change(stamp(0.34, true), fog)
      if (!(clear > 0.2 && through < 0.2 * clear))
        throw Error('Contact through smoke ' + JSON.stringify({ clear, through }))
      return { front, back, clear, through }
    } finally {
      scale.value = original
      bound.array.set(prevBound)
      state.array.set(prevState)
      g.instanceCount = count
      bound.needsUpdate = state.needsUpdate = true
    }
  }
  let next = 0,
    seed = 4321
  const clock = []
  let strikes = 0,
    firstHit
  function contactPixels(marks) {
    const read = () => {
      ctx.drawImage(a.renderer.domElement, 0, 0, width, height)
      return ctx.getImageData(0, 0, width, height).data
    }
    const on = read()
    try {
      marks.visible = false
      a.renderer.updateFrame(0)
      a.redraw()
      const off = read()
      let count = 0
      for (let i = 0; i < on.length; i += 4) if (Math.abs(on[i] - off[i]) > 8) count++
      if (count < width * height * 0.0003) throw Error('No flash on timber or no foam at splash ' + count)
      return count
    } finally {
      marks.visible = true
    }
  }
  const splash = a.fx.splash.bind(a.fx)
  a.fx.splash = (p, ...rest) => {
    strikes++
    firstHit ??= a.sim.t
    if (view.impact) {
      a.camera.position.copy(p).add(a.camera.position.clone().set(-14, 4, 9))
      a.ctl.target.copy(p)
      a.ctl.target.y += 2
      a.ctl.target.z += 2
    }
    splash(p, ...rest)
  }
  a.paused = false
  window.gunFrame = (i, capture) => {
    // Only place timers scheduled directly by the shot on the simulation
    // clock. Otherwise the older viewer splashes sooner on slower captures.
    const now = i / fps
    while (next < guns.length && now >= 0.25 + next * 0.062) {
      const delay = window.setTimeout
      try {
        if (baseline) window.setTimeout = (fn, t) => clock.push({ time: now + t / 1000, fn })
        seed = 48138521 + next * 345
        a.fire(guns[next++])
      } finally {
        window.setTimeout = delay
      }
    }
    for (let k = clock.length - 1; k >= 0; k--) if (clock[k].time <= now) clock.splice(k, 1)[0].fn()
    seed = 47474 + i
    step()
    const { renderer, camera, fx } = a
    if (capture) ctx.drawImage(renderer.domElement, 0, 0, width, height)
    return {
      image: capture ? canvas.toDataURL('image/jpeg', width > 640 ? 0.96 : 0.84).split(',')[1] : undefined,
      eye: camera.position.toArray(),
      direction: camera.quaternion.toArray(),
      shot: next,
      strikes,
      t: a.sim.t,
      particles: fx.P.length,
      volumes: fx.powder?.geometry.instanceCount ?? 0,
      calls: renderer.info.render.drawCalls,
      contact:
        !baseline &&
        mode === 'standard' &&
        (view.impact ? Math.abs(a.sim.t - firstHit - 0.5) < 0.5 / fps : i === 6)
          ? contactPixels(fx.powder.marks)
          : undefined,
      depth: !baseline && i === 12 && view.deck && mode === 'standard' ? thickness(fx.powder) : undefined,
    }
  }
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  return {
    agent: navigator.userAgent,
    device: a.renderer.backend.device.adapterInfo.vendor,
    buffer: [a.renderer.domElement.width, a.renderer.domElement.height],
    weather: a.w,
    ship: a.ship.root.position.toArray(),
    guns: guns.map((g) => g.name),
    fov: a.camera.fov,
  }
}
const revision = process.env.VICTORY_GUN_COMMIT
const baseline = revision ? await previousViewer(revision) : null
const server = await preview({
  plugins: baseline ? [baseline.plugin] : [],
  preview: { host: '127.0.0.1', port: 0, open: false },
})
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const name of names) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(180000)
    const errors = []
    page.on('console', (m) => {
      if (m.type() === 'error' || /validation error|invalid shader|uncaptured/i.test(m.text()))
        errors.push(m.text().slice(0, 650))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      let state = 1949
      Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
      Object.defineProperty(window, 'victory', {
        configurable: true,
        set(a) {
          Object.defineProperty(window, 'victory', { value: a, writable: true, configurable: true })
          a.paused = true
        },
      })
    })
    await page.goto(server.resolvedUrls.local[0] + '?render=' + mode + '&probeCost')
    await page.locator('#go').waitFor()
    await page.evaluate(() => window.victory.quality(2))
    await page.click('#go')
    await page.locator('#load').waitFor({ state: 'hidden' })
    await page.evaluate(() => window.victory.renderer.setAnimationLoop(null))
    const view = views[name]
    const device = await page.evaluate(prepare, {
      view,
      width: save ? width : 640,
      height: save ? height : 360,
      mode,
      baseline: Boolean(baseline),
      fps,
    })
    const film = save ? encoder(fps, 21) : null,
      log = []
    try {
      for (let i = 0; i < view.frames; i++) {
        const indices = view.impact ? [36, 48, 58, 64, 71, 77, 85, 97] : [6, 12, 27, 58, view.frames - 1]
        const capture = !!film || indices.includes(i)
        const { image, ...entry } = await page.evaluate(([i, c]) => window.gunFrame(i, c), [i, capture])
        if (errors.length) throw Error(errors.slice(0, 3).join(' '))
        if (capture) {
          if (!image || image.length < 4000) throw Error('Empty shot')
          if (film) await film.write(Buffer.from(image, 'base64'))
          else console.log('sample', i, image)
        }
        log.push(entry)
      }
      await page.evaluate(() => window.victory.renderer.backend.device.queue.onSubmittedWorkDone())
      if (errors.length) throw Error(errors.slice(0, 3).join(' '))
      if (log.at(-1).shot !== device.guns.length || !log.some((r) => r.particles)) throw Error('No discharge')
      if (log.at(-1).strikes !== device.guns.length || log.some((r) => r.strikes > r.shot))
        throw Error('Check splash timing')
      if (!baseline && !log.some((item) => item.volumes)) throw Error('Powder never entered camera')
      if (!baseline && mode === 'standard' && !log.some((r) => r.contact))
        throw Error('Missing shot contact sample')
      if (log[12].depth) console.log('Occlusion', log[12].depth)
      console.log(
        name,
        device.buffer,
        'shot',
        log.at(-1).shot,
        'peak particles',
        Math.max(...log.map((r) => r.particles)),
        'volumes',
        Math.max(...log.map((r) => r.volumes))
      )
      if (save) {
        save(name + '.mp4', await film.finish())
        save(
          name + '.json',
          JSON.stringify({ name, mode, width, height, fps, view, device, baseline: baseline?.info, log })
        )
      }
    } finally {
      film?.stop()
      await page.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
