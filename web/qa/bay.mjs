import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { captureWriter } from '../../scripts/capture-budget.mjs'

// Representative port battery. Ship coordinates, angles in radians.
const views = [
  ['port', 4.7, 4.71, -2.81, Math.PI / 2, -0.24],
  ['approach', 1.46, 4.66, -3.15, 0.63, -0.19],
  ['truck', 3.35, 3.66, -4.51, 0.79, -0.19],
  ['reverse', 6.13, 4.33, -6.52, -2.17, -0.15],
  ['overhead', 4.7, 4.3, -3.42, 1.57, 0.44],
  ['breech', 4.16, 4.26, -3.83, 1.28, -0.29],
  ['fall', 3.22, 4.31, -4.74, 1.08, -0.81],
  ['row', -4.2, 4.91, -3.67, 0.21, -0.15],
]
if (process.argv.includes('--route')) {
  const route = Array.from({ length: 9 }, (_, i) => [
    'step' + i,
    -10.5 + i * 1.75,
    4.62 + 0.24 * (1 - i / 8) ** 2,
    -3.13,
    0.18 + i * 0.06,
    -0.12,
  ])
  views.splice(
    0,
    views.length,
    ...route,
    ...route
      .slice(0, -1)
      .reverse()
      .map(([id, ...pose]) => ['back' + id.slice(4), ...pose]),
    ['dusk', 1.46, 4.66, -3.15, 0.63, -0.19],
    ['lantern', 4.16, 4.26, -3.83, 1.28, -0.29]
  )
}
const azimuth = Number(process.argv.find((arg) => arg.startsWith('--sun='))?.slice(6) ?? -64)
if (!Number.isFinite(azimuth) || Math.abs(azimuth) > 180) throw Error('Invalid sun rotation')
const skyOnly = process.argv.includes('--sky')
if (skyOnly && !process.argv.includes('--study')) throw Error('Use --sky with --study')
const rake = process.argv.includes('--rake')
const bench = process.argv.includes('--bench')
const trial = process.argv.includes('--trial')
const lighting = process.argv.includes('--lighting')
const skies = {
  overcast: [840, 2, 13],
  noon: [720, 0, 13],
  golden: [960, 1, 13],
  dawn: [407, 0, 13],
  sunset: [1040, 0, 13],
  moon: [1340, 0, 13],
  lamplight: [1340, 2, 13],
  storm: [840, 2, 39],
}
if (lighting) {
  if (rake || process.argv.includes('--mode=aboard')) throw Error('Use a desktop mode without --rake')
  const pose = views[0].slice(1)
  views.splice(0, views.length, ...Object.keys(skies).map((id) => [id, ...pose]))
}
const selected = process.argv.find((x) => x.startsWith('--mode='))?.slice(7)
const desktop = ['standard', 'temporal', 'reflection', 'cinema']
if (selected && !desktop.includes(selected)) throw Error('Unknown desktop mode')
if (bench && selected !== 'reflection') throw Error('Use --bench with --mode=reflection')
if (
  [
    bench,
    lighting,
    trial,
    process.argv.includes('--route'),
    process.argv.includes('--gallery'),
    process.argv.includes('--study') || process.argv.includes('--channels'),
  ].filter(Boolean).length > 1
)
  throw Error('Choose one capture set')
if (
  rake &&
  (bench ||
    trial ||
    process.argv.includes('--route') ||
    (!selected &&
      !process.argv.includes('--study') &&
      !process.argv.includes('--channels') &&
      !process.argv.includes('--gallery')))
)
  throw Error('Raking light requires a fixed desktop scene')
if (bench) {
  const tests = ['base', 'trace', 'full', 'native', 'super', 'ao']
  const approach = views[1].slice(1)
  views.splice(
    0,
    views.length,
    ...[tests, tests.slice().reverse(), tests].flatMap((list, i) =>
      list.map((name) => [name + i, ...approach])
    )
  )
}
// Repeat the first camera after a move, before changing the light. Keep
// both measurements so startup costs cannot disappear into a warm average.
if (trial)
  views.splice(2, 6, ...['return', 'raking', 'opposite', 'closed'].map((id) => [id, ...views[0].slice(1)]))
const study = process.argv.includes('--study') || process.argv.includes('--channels')
if (process.argv.includes('--portrait'))
  views.splice(0, views.length, ['portrait', 6.23, 4.34, -4.12, 2.22, -0.28], views[2], views[5])
if (study) views.splice(1)
const gallery = process.argv.includes('--gallery')
const underway = process.argv.includes('--underway')
if (underway && (!gallery || process.argv.includes('--fixtures')))
  throw Error('Use --underway with the full gallery')
const viewport = gallery ? { width: 1672, height: 941 } : { width: 1280, height: 720 }
const save = captureWriter(process.argv[2])
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const reports = []
  for (const mode of selected
    ? [selected]
    : trial
      ? desktop
      : study || gallery || lighting
        ? ['standard']
        : ['standard', 'aboard']) {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
    const errors = []
    // The loaded JavaScript identifies the exact bundle, even for an uncommitted build.
    const chunks = new Set()
    page.on('response', (r) => {
      const name = new URL(r.url()).pathname.split('/').pop()
      if (name.endsWith('.js')) chunks.add(name)
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 500))
    })
    page.setDefaultTimeout(180000)
    if (mode !== 'aboard')
      await page.addInitScript(() => {
        Object.defineProperty(window, 'victory', {
          configurable: true,
          set(app) {
            Object.defineProperty(window, 'victory', { value: app, writable: true, configurable: true })
            app.paused = true
          },
        })
      })
    await page.goto(
      'http://127.0.0.1:' +
        server.httpServer.address().port +
        '/?render=' +
        mode +
        (process.argv.includes('--foundry') ? '&foundry' : '') +
        (process.argv.includes('--gloss') ? '&glossguns' : '') +
        (process.argv.includes('--satin') ? '&glossguns=satin' : '') +
        (study ? '&inspectLight' : bench ? '&probeCost' : '')
    )
    // Stop at a deterministic simulation tick before the UI fades. The
    // duration of shader compilation and the splash varies by machine.
    await page
      .locator('#go')
      .waitFor()
      .catch((e) => {
        throw Error(errors.join('\n').slice(0, 1400) || e.message)
      })
    await page.evaluate(() => {
      const a = window.victory,
        b = window.aboard
      if (b) {
        const update = b.game.update.bind(b.game)
        b.game.update = (_dt, ...args) => update(0, ...args)
      } else {
        a.quality(2)
        a.metrics.profile = true
        a.paused = true
      }
    })
    const actual = await page.evaluate(() =>
      window.victory ? document.querySelector('#lens')?.value : 'aboard'
    )
    if (actual !== mode) throw Error('Renderer mismatch ' + actual + ' vs ' + mode)
    await page.locator('#go').click()
    await page.locator('#load').waitFor({ state: 'hidden' })
    await page.evaluate(() => {
      const a = window.victory,
        b = window.aboard
      if (b) {
        b.nav.visit('MGD')
        b.nav.step = () => {}
      } else {
        a.paused = true
        a.go('marine')
        a.fp.perch = true
        a.fp.deck = 'MGD'
      }
      const cam = (a ?? b).camera
      cam.fov = 65
      cam.updateProjectionMatrix()
      document.activeElement.blur()
    })
    if (trial || rake || bench)
      await page.evaluate(
        ([turned, album, offset]) => {
          const a = window.victory
          if (!album)
            Object.defineProperty(a.renderer, 'toneMappingExposure', {
              get: () => 1.88,
              set: () => {},
              configurable: true,
            })
          if (turned) {
            document.querySelector('[data-w=raking]').click()
            if (a.w.sunOffset !== 88 || a.w.time !== 960) throw Error('Raking light preset failed')
          }
          if (album && turned) a.weather({ ...a.w, sunOffset: offset })
        },
        [rake, gallery, azimuth]
      )
    if (skyOnly)
      await page.evaluate(() => {
        // rigSun supplies a color node and bypasses DirectionalLight.intensity.
        window.victory.sun.visible = false
      })
    await page.addStyleTag({
      content:
        'body > :not(canvas):not(:has(canvas)), #ui,#walk,#tip,#b-show,#load {visibility:hidden!important}',
    })
    if (gallery) {
      const views = process.argv.includes('--fixtures')
        ? [
            'trucks',
            'stove',
            'plait',
            'lantern',
            'decanter',
            'taper',
            'firebuckets',
            'messKit',
            'dunnage',
            'canvas',
            'binnacle',
            'channels',
          ]
        : [
            'beam',
            'wave',
            'galleries',
            'helm',
            'waist',
            'poop',
            'battery',
            'galley',
            'lgd',
            'cabin',
            'orlop',
            'hold',
          ]
      // Leave the nine on-board cameras at the same tick for comparison.
      // Only run the sea trials after walking the ship.
      if (underway) views.push(...views.splice(0, 3))
      for (const id of views) {
        if (underway && id === 'beam') {
          await page.evaluate(async () => {
            const a = window.victory
            a.go('beam')
            a.drift = false
            const finish = a.sim.t + 10
            a.paused = false
            for (let i = 0; i < 2400 && a.sim.t < finish; i++) await new Promise(requestAnimationFrame)
            a.paused = true
            if (a.sim.t < finish) throw Error('Ship did not advance')
          })
        }
        const report = await page.evaluate(async (name) => {
          const a = window.victory
          a.go(name)
          // Wait for eye adaptation after jumping between decks. A fixed
          // number of frames favours slower GPUs and underexposes fast ones.
          const start = performance.now()
          let last = a.renderer.toneMappingExposure,
            settled = 0
          for (let i = 0; i < 900; i++) {
            await new Promise((r) => requestAnimationFrame(r))
            const value = a.renderer.toneMappingExposure
            settled = Math.abs(value - last) < 0.00025 ? settled + 1 : 0
            last = value
            if (i >= 20 && settled >= 8 && performance.now() - start > 400) break
          }
          const camera = a.camera
          return {
            id: name,
            mode: document.querySelector('#lens').value,
            grade: document.querySelector('#filter')?.getAttribute('aria-pressed'),
            light: a.S.light.value.toArray(),
            exposure: a.renderer.toneMappingExposure,
            cam: camera.matrixWorld.toArray(),
            fov: camera.fov,
            weather: a.w,
            tick: a.sim.t,
            speedKnots: a.sim.u / 0.514444,
            triangles: a.renderer.info.render.triangles,
            buffer: a.renderer.domElement.width,
          }
        }, id)
        const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
        if (errors.length || frame.length < 6000) throw Error(errors.join('\n') || 'Blank gallery frame')
        report.sha256 = createHash('sha256').update(frame).digest('hex')
        save(id + '.jpg', frame)
        reports.push(report)
      }
      await page.close()
      continue
    }
    for (const view of views) {
      const report = await page.evaluate(
        async ([id, x, y, z, yaw, pitch, longSample, sky]) => {
          const a = window.victory,
            b = window.aboard,
            app = a ?? b,
            c = app.camera
          if (sky) {
            const [time, cloud, wind] = sky
            a.weather({ ...a.w, time, cloud, wind, sunOffset: 88 })
            a.sim.ports = a.sim.portsWant = id === 'lamplight' ? 0 : 1
          }
          if (a?.probeCost) {
            const { mirror, contact } = a.probeCost
            const test = id.slice(0, -1)
            mirror.quality.value = ['trace', 'full'].includes(test) ? 0.92 : 0.46
            mirror.resolutionScale = test === 'full' ? 1 : 0.5
            contact.resolutionScale = test === 'ao' ? 1 : 0.84
            a.metrics.scale = (test === 'super' ? 1.55 : test === 'native' ? 1 : 1.18) / 1.18
            a.size()
          }
          if (a && ['raking', 'opposite', 'closed'].includes(id)) {
            a.weather({ ...a.w, time: 960, sunOffset: id === 'opposite' ? -64 : 88 })
            a.sim.ports = a.sim.portsWant = id === 'closed' ? 0 : 1
          }
          if (id === 'dusk') {
            if (a) a.weather({ ...a.w, time: 1050 })
            else b.game.toggleLight()
          }
          if (a && id === 'lantern') a.weather({ ...a.w, time: 1340 })
          if (a) {
            a.fp.p.set(x, y, z)
            a.fp.y = yaw
            a.fp.x = pitch
          } else {
            // nav.step is frozen for these photographs. Synchronize the deck
            // used for cell culling, even for low close-ups. levelAt includes
            // 59 cm of upward tolerance for the stair landings.
            Object.assign(b.game.walker.p, { x, y: y - 0.59, z })
            b.nav.eye.set(x, y, z)
            b.nav.yaw = yaw
            b.nav.pitch = pitch
            c.position.set(x, y, z)
            c.rotation.set(pitch, yaw - Math.PI / 2, 0, 'YXZ')
          }
          const frame = () => new Promise((r) => requestAnimationFrame(r))
          for (let i = 0; i < 32; i++) await frame()
          const gpu = []
          let sample = a?.metrics.samples
          const times = [],
            start = app.renderer.info.render.calls,
            frames = app.renderer.info.frame
          let last = await frame()
          for (let i = 0; i < (longSample ? 180 : a?.probeCost ? 100 : 36); i++) {
            const now = await frame()
            if (a && a.metrics.samples !== sample) {
              gpu.push(a.metrics.gpu)
              sample = a.metrics.samples
            }
            times.push(now - last)
            last = now
          }
          const mat = c.matrixWorld.clone()
          if (a) mat.premultiply(a.ship.root.matrixWorld.clone().invert())
          const info = app.renderer.info
          return {
            id,
            deck: b?.nav.deck(),
            mat: mat.toArray(),
            projection: c.projectionMatrix.toArray(),
            times,
            gpuTimes: gpu,
            shadowWidth: a?.sun.shadow.camera.right * 2,
            exposure: a?.renderer.toneMappingExposure,
            weather: a?.w,
            ports: a?.sim.ports,
            grade: document.querySelector('#filter')?.getAttribute('aria-pressed'),
            directSun: a?.sun.visible,
            sunColor: a?.S.sunCol.value.toArray().map((v, i) => v * a.sunTint.getComponent(i)),
            sunlight: a?.sun.position
              .clone()
              .sub(a.sun.target.position)
              .transformDirection(a.ship.root.matrixWorld.clone().invert())
              .toArray(),
            triangles: info.render.triangles,
            calls: info.render.drawCalls ?? info.render.calls,
            callDelta: info.render.calls - start,
            frames: info.frame - frames,
            day: a?.S.day.value ?? (id === 'dusk' || id === 'lantern' ? 0.13 : 1),
            tick: (a?.sim ?? b.game.sim).t,
            memory: { textures: info.memory.textures, geometries: info.memory.geometries },
            quality: a?.q ?? b.frameStats.tier,
            buffer: app.renderer.domElement.width,
            gpu: app.renderer.backend?.device?.adapterInfo?.description,
            gun: (a?.ship ?? b?.game.ship).guns?.find((g) => g.name?.includes('MGD_P09'))?.base,
          }
        },
        [...view, process.argv.includes('--steady'), lighting ? skies[view[0]] : null]
      )
      if ((rake || view[0] === 'raking' || view[0] === 'closed') && report.sunlight[2] > -0.8)
        throw Error('Raking sun missed port')
      if (view[0] === 'opposite' && report.sunlight[2] < 0.8) throw Error('Opposite sun missed starboard')
      if (report.mat.slice(12, 15).some((v, i) => Math.abs(v - view[i + 1]) > 0.002))
        throw Error('Incorrect camera')
      const matrix = report.mat
      const [, , , , yaw, pitch] = view
      const expected = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch)]
      if (expected.some((v, i) => Math.abs(v + matrix[8 + i]) > 0.002)) throw Error('Incorrect orientation')
      if (!report.gun || report.triangles < 10000) throw Error('Unpopulated battery')
      const jpg = await page.screenshot({ type: 'jpeg', quality: 94 })
      if (jpg.length < 6000) throw Error('Blank or severely underexposed frame')
      save(mode + '-' + view[0] + '.jpg', jpg)
      reports.push({
        actual,
        ...report,
        mode,
        chunks: [...chunks].sort(),
        sha256: createHash('sha256').update(jpg).digest('hex'),
      })
      console.log(mode, view[0], report.mat.slice(12, 15), report.buffer, report.calls, report.triangles)
      if (errors.length) throw Error(errors.join('\n').slice(0, 800))
    }
    if (study) {
      if (process.argv.includes('--study')) {
        const { snapshot } = await import('./snapshot.mjs')
        const mesh = await page.evaluate(snapshot)
        save('bay.bin', Buffer.from(mesh, 'base64'))
      }
      for (const [i, label] of [
        'albedo',
        'normal',
        'roughness',
        'ao',
        'fill',
        'direct',
        'indirect',
        'specular',
      ].entries()) {
        await page.evaluate(async (index) => {
          window.victory.ship.inspection.value = index
          for (let j = 0; j < 4; j++) await new Promise((r) => requestAnimationFrame(r))
        }, i + 1)
        save(label + '.jpg', await page.screenshot({ type: 'jpeg', quality: 96 }))
      }
      if (errors.length) throw Error(errors.join('\n').slice(0, 800))
    }
    await page.close()
  }
  if (lighting) {
    if (new Set(reports.map((r) => r.sha256)).size !== views.length) throw Error('Repeated light study')
    for (const r of reports) {
      const [time, cloud, wind] = skies[r.id]
      if (r.weather.time !== time || r.weather.wind !== wind || r.weather.cloud !== cloud)
        throw Error('Weather drift ' + r.id)
    }
    save(
      'index.html',
      '<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width"><title>Gun deck light studies</title><style>body{background:#101a21;color:ivory;font:16px system-ui;margin:3%}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(510px,100%),1fr));gap:1em}img{width:100%}article{background:#23313b;padding:1em}</style><h1>Middle battery · Locked camera</h1><main>' +
        reports
          .map((r) => {
            const file = r.mode + '-' + r.id + '.jpg'
            return (
              '<article><a href="' +
              file +
              '"><img alt="' +
              r.id +
              '" src="' +
              file +
              '"></a><h2>' +
              r.id +
              '</h2>' +
              new Date(r.weather.time * 60000).toISOString().slice(11, 16) +
              ' · ' +
              r.weather.wind +
              ' kn · ports ' +
              (r.ports ? 'open' : 'closed') +
              '</article>'
            )
          })
          .join('') +
        '</main>'
    )
  }
  save('report.json', JSON.stringify({ viewport, views, browser: browser.version(), reports }, null, 2))
} finally {
  await browser?.close()
  await server.close()
}
