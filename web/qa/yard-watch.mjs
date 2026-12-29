import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { encoder } from './movie.mjs'
import { previousViewer } from './previous-viewer.mjs'

const [out, revision] = process.argv.slice(2)
const save = captureWriter(out)
const camera = { p: [22.024, 50.62, -13.29], q: [22.464, 49.11, -5.332] }
const viewport = { width: 1440, height: 810 }
const fps = 30
const frames = 168
const older = revision ? await previousViewer(revision) : null
const report = { camera, viewport, fps, frames, revision: older?.info.commit }
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function record(mode, reference) {
  const server = await preview({
    plugins: reference ? [reference.plugin] : [],
    preview: { host: '127.0.0.1', port: 0, open: false },
  })
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(180000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const video = encoder(fps)
  try {
    await page.addInitScript(() =>
      Object.defineProperty(window, 'victory', {
        configurable: true,
        set(v) {
          Object.defineProperty(window, 'victory', { value: v, configurable: true, writable: true })
          v.paused = true
        },
      })
    )
    await page.goto(server.resolvedUrls.local[0] + '?render=standard')
    await page.locator('#go').waitFor()
    await page.evaluate(() => window.victory.quality(2))
    await page.click('#go')
    await page.locator('#load').waitFor({ state: 'hidden' })
    report[mode] = await page.evaluate(({ p, q }) => {
      const v = window.victory
      v.renderer.setAnimationLoop(null)
      v.renderer.frameAutoUpdate = false
      v.fixed = 1 / 60
      v.drift = false
      v.weather({ ...v.w, time: 840, wind: 21, cloud: 0.16 })
      v.go('marine')
      v.fp.perch = true
      v.fp.deck = 'QD'
      v.fp.p.set(...p)
      const [x, y, z] = p,
        [X, Y, Z] = q
      v.fp.y = Math.atan2(z - Z, X - x)
      v.fp.x = Math.atan2(Y - y, Math.hypot(z - Z, X - x))
      v.sim.auto = false
      v.sim.brace.fore = -0.8
      for (let i = 0; i < 24; i++) {
        v.renderer.updateFrame(0)
        v.frame()
      }
      const can = v.renderer.domElement
      const eye = v.camera.position.clone().applyMatrix4(v.ship.root.matrixWorld.clone().invert())
      if (eye.distanceTo(eye.clone().set(...p)) > 0.02) throw Error('Camera moved')
      return {
        gpu: v.renderer.backend.device.adapterInfo.vendor,
        agent: navigator.userAgent,
        time: v.w.time,
        cloud: v.w.cloud,
        wind: v.w.wind,
        quality: v.q,
        eye: eye.toArray(),
        angle: v.camera.fov,
        buffer: [can.width, can.height],
      }
    }, camera)
    for (let i = 0; i < frames; i++) {
      const img = await page.evaluate(
        (angle) => {
          const v = window.victory
          v.sim.brace.fore = angle
          v.renderer.updateFrame(0)
          v.frame()
          return v.renderer.domElement.toDataURL('image/jpeg', 0.97).split(',')[1]
        },
        -0.8 * Math.cos((Math.PI * i) / (frames - 1))
      )
      const bytes = Buffer.from(img, 'base64')
      await video.write(bytes)
    }
    if (errors.length) throw Error(errors.join('\n'))
    const clip = await video.finish()
    save(mode + '.mp4', clip)
    console.log(mode, report[mode].eye, clip.length)
  } finally {
    video.stop()
    await page.close()
    await server.close()
  }
}
try {
  if (older) await record('before', older)
  await record('after')
  save('motion.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
