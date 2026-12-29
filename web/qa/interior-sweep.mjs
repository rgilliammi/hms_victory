// Production WebGPU. Keep simulation time independent of screenshot and disk speed.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { deckY } from '../src/deckLevel.js'

const save = captureWriter(process.argv[2])
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.setDefaultTimeout(300000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 240))
  })
  await page.addInitScript(() =>
    Object.defineProperty(window, 'victory', {
      configurable: true,
      set(a) {
        Object.defineProperty(window, 'victory', { value: a, writable: true, configurable: true })
        a.paused = true
      },
    })
  )
  await page.goto(server.resolvedUrls.local[0] + '?render=standard')
  await page.locator('#go').waitFor()
  await page.evaluate(() => window.victory.quality(2))
  await page.click('#go')
  await page.locator('#load').waitFor({ state: 'hidden' })
  const hidden = process.argv.includes('--hide-sea')
  const device = await page.evaluate(async (hidden) => {
    const a = window.victory
    a.drift = false
    a.paused = true
    await a.renderer.setAnimationLoop(null)
    a.fixed = 1 / 24
    a.weather({ ...a.w, time: 840, cloud: 0.16, wind: 21 })
    const c = document.createElement('canvas')
    c.width = 960
    c.height = 540
    const ctx = c.getContext('2d', { willReadFrequently: true })
    const sea = a.scene.getObjectByName('Sea')
    if (!sea) throw Error('Missing sea')

    if (hidden) sea.traverse((o) => o.layers.disableAll())
    window.record = ({ deck, x, y, z, yaw, pitch, start }) => {
      if (start) {
        a.paused = true
        a.go('marine')
        a.fp.perch = true
        a.fp.deck = deck
      }
      a.fp.p.set(x, y, z)
      a.fp.y = yaw
      a.fp.x = pitch
      if (start) for (let i = 0; i < 22; i++) a.frame()
      a.paused = false
      a.frame()
      ctx.drawImage(a.renderer.domElement, 0, 0, 960, 540)
      return {
        image: c.toDataURL('image/jpeg', 0.93).split(',')[1],
        visible: sea.visible && sea.layers.test(a.camera.layers),
        camera: [
          ...a.camera.position.toArray(),
          ...a.camera.quaternion.toArray(),
          a.camera.fov,
          a.renderer.toneMappingExposure,
        ],
      }
    }
    return [
      a.renderer.backend.device.adapterInfo?.vendor,
      a.renderer.domElement.width,
      a.renderer.domElement.height,
    ]
  }, hidden)
  const records = []
  // Each track is a continuous camera probe in ship coordinates, independent of collisions.
  for (const side of [-1, 1])
    for (const [name, deck, lo, hi, z, h, pitch, angle] of [
      ['forward', 'ORL', 16, 22, 1.38, 1.13, 0, 0.8],
      ['bow', 'ORL', 20.6, 22.3, 0.88, 1.08, 0.1, 1.54],
      ['bread', 'ORL', -21.1, -24.7, 0.3, 0.96, -0.1, 1.48],
      ['hold', 'HOLD', 14, 18.8, 0.1, 1.38, -0.2, 0.88],
      ['forepeak', 'LGD', 18, 23, 0.82, 1.01, -0.25, 1.14],
      ['lower', 'LGD', -14, 13, 2.54, 1.18, -0.26, 1.47],
      ['seams', 'LGD', -10, 15, 3.16, 0.92, -0.54, 1.53],
      ['middle', 'MGD', -9, 13, 2.64, 1.17, -0.24, 1.53],
      ['upper', 'UGD', -10, 14, 2.32, 1.18, -0.31, 1.38],
      ['cabin', 'UGD', -21, -26, 1.01, 1.12, -0.22, 2.28],
    ]) {
      const key = name + (side < 0 ? 'L' : 'R')
      for (let i = 0; i < 48; i++) {
        const t = i / 47,
          x = lo + (hi - lo) * t
        const pose = {
          deck,
          x,
          y: deckY(x, { ORL: -1.75, HOLD: -6.15, LGD: 0.62, MGD: 2.9, UGD: 5.1 }[deck], z) + h,
          z: side * z,
          yaw: -side * (angle + 0.45 * (t - 0.5)),
          pitch: pitch + 0.09 * Math.sin(6.28 * t),
          start: i === 0,
        }
        const { image, ...metrics } = await page.evaluate((p) => window.record(p), pose)
        const id = key + String(i).padStart(2, '0')
        save(id + '.jpg', Buffer.from(image, 'base64'))
        records.push({ id, ...pose, ...metrics })
      }
      console.log(key)
    }
  save('report.json', JSON.stringify({ device, records, errors, hidden }))
  if (errors.length) throw Error(errors.slice(0, 3).join(' '))
} finally {
  await browser?.close()
  await server.close()
}
