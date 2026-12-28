// Fixed lighting matrix for the sea. Run from web after a production build.
// node qa/sea-matrix.mjs <new folder outside the checkout> [--mode=standard|cinema]
// Three winds, three sun elevations, looking toward and away from the sun,
// from outside the hull and through the entry port. See docs/sea-plan.md.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const mode = process.argv.find((x) => x.startsWith('--mode='))?.slice(7) ?? 'standard'
if (!['standard', 'temporal', 'reflection', 'cinema'].includes(mode)) throw Error('Unknown desktop mode')
const winds = [4, 14, 29] // knots, about 2, 7 and 15 m/s
const elevations = [3, 15, 40] // degrees. The viewer caps the sun at 41.
// Afternoon time in minutes for a sun elevation, inverting main.js weather().
const timeFor = (el) => (6.35 + 11.2 * (1 - Math.asin((el + 1) / 42) / Math.PI)) * 60
// Ship coordinates in metres, yaw and pitch in radians. Both look to port.
const cameras = {
  outside: { p: [4.7, 6, -16], yaw: Math.PI / 2, pitch: -0.1, deck: 'POOP' },
  port: { p: [4.7, 4.71, -2.81], yaw: Math.PI / 2, pitch: -0.24, deck: 'MGD' },
}
const save = captureWriter(process.argv[2])
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 500))
  })
  page.setDefaultTimeout(180000)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'victory', {
      configurable: true,
      set(app) {
        Object.defineProperty(window, 'victory', { value: app, writable: true, configurable: true })
        app.paused = true
      },
    })
  })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=' + mode)
  await page.locator('#go').waitFor()
  await page.evaluate(() => {
    window.victory.quality(2)
    window.victory.paused = true
  })
  const actual = await page.evaluate(() => document.querySelector('#lens')?.value)
  if (actual !== mode) throw Error('Renderer mismatch ' + actual + ' vs ' + mode)
  await page.locator('#go').click()
  await page.locator('#load').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    const a = window.victory
    a.paused = true
    a.go('marine')
    a.fp.perch = true
    a.camera.fov = 65
    a.camera.updateProjectionMatrix()
    document.activeElement.blur()
  })
  await page.addStyleTag({
    content:
      'body > :not(canvas):not(:has(canvas)), #ui,#walk,#tip,#b-show,#load {visibility:hidden!important}',
  })
  const reports = []
  for (const wind of winds)
    for (const el of elevations)
      for (const facing of ['toward', 'away'])
        for (const [view, cam] of Object.entries(cameras)) {
          const report = await page.evaluate(
            async ([wind, time, facing, cam]) => {
              const a = window.victory
              const frames = async (n) => {
                for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
              }
              // Horizontal sun bearing in ship space, in degrees from +X toward +Z.
              const bearing = () => {
                const d = a.sun.position
                  .clone()
                  .sub(a.sun.target.position)
                  .transformDirection(a.ship.root.matrixWorld.clone().invert())
                return { d: d.toArray(), deg: (Math.atan2(d.z, d.x) * 180) / Math.PI }
              }
              const base = { ...a.w, wind, swell: 0.68, time, cloud: 1, sunOffset: 0 }
              a.weather(base)
              await frames(3)
              // The camera looks along -Z. Put the sun there, or directly behind.
              const want = facing === 'toward' ? -90 : 90
              let best = null
              for (const sign of [1, -1]) {
                const sunOffset = (((sign * (want - bearing().deg) + 540) % 360) - 180) | 0
                a.weather({ ...base, sunOffset })
                await frames(3)
                const z = bearing().d[2]
                if (!best || (facing === 'toward' ? z < best.z : z > best.z)) best = { sunOffset, z }
                a.weather(base)
                await frames(3)
              }
              a.weather({ ...base, sunOffset: best.sunOffset })
              a.sim.ports = a.sim.portsWant = 1
              a.fp.deck = cam.deck
              a.fp.p.set(...cam.p)
              a.fp.y = cam.yaw
              a.fp.x = cam.pitch
              // Wait for the spectrum rebuild and for eye adaptation to settle.
              await frames(40)
              let last = a.renderer.toneMappingExposure,
                settled = 0
              for (let i = 0; i < 900 && settled < 8; i++) {
                await frames(1)
                const value = a.renderer.toneMappingExposure
                settled = Math.abs(value - last) < 0.00025 ? settled + 1 : 0
                last = value
              }
              const mat = a.camera.matrixWorld.clone().premultiply(a.ship.root.matrixWorld.clone().invert())
              return {
                weather: a.w,
                sunElevation: a.sunEl,
                sunlight: bearing().d,
                exposure: a.renderer.toneMappingExposure,
                mat: mat.toArray(),
                tick: a.sim.t,
                quality: a.q,
                buffer: a.renderer.domElement.width,
                gpu: a.renderer.backend?.device?.adapterInfo?.description,
              }
            },
            [wind, timeFor(el), facing, cam]
          )
          const z = report.sunlight[2]
          if (facing === 'toward' ? z > -0.5 : z < 0.5)
            throw Error(`Sun not ${facing} the camera at ${el} degrees`)
          if (Math.abs(report.sunElevation - el) > 0.6) throw Error('Sun elevation drifted')
          if (report.mat.slice(12, 15).some((v, i) => Math.abs(v - cam.p[i]) > 0.01))
            throw Error('Incorrect camera')
          const name = `${view}-${wind}kn-${el}deg-${facing}.jpg`
          const frame = await page.screenshot({ type: 'jpeg', quality: 94 })
          if (errors.length || frame.length < 6000) throw Error(errors.join('\n') || 'Blank frame ' + name)
          save(name, frame)
          reports.push({
            name,
            view,
            wind,
            elevation: el,
            facing,
            mode,
            ...report,
            sha256: createHash('sha256').update(frame).digest('hex'),
          })
          console.log(name, 'exposure', report.exposure.toFixed(2))
        }
  const cell = (r) =>
    `<figure><a href="${r.name}"><img loading=lazy src="${r.name}" alt="${r.name}"></a><figcaption>${r.view} · ${r.wind} kn · ${r.elevation}° · ${r.facing} · exposure ${r.exposure.toFixed(2)}</figcaption></figure>`
  save(
    'index.html',
    '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>Sea lighting matrix</title><style>body{background:#101a21;color:ivory;font:15px system-ui;margin:2%}main{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}figure{margin:0}img{width:100%;display:block}@media(max-width:900px){main{grid-template-columns:repeat(2,1fr)}}</style><h1>Sea lighting matrix · ' +
      mode +
      '</h1><p>Each row is one wind and sun elevation. Columns are toward the sun outside, toward through the port, away outside, away through the port.</p><main>' +
      reports.map(cell).join('') +
      '</main>'
  )
  save(
    'report.json',
    JSON.stringify({ browser: browser.version(), winds, elevations, cameras, reports }, null, 2)
  )
} finally {
  await browser?.close()
  await server.close()
}
