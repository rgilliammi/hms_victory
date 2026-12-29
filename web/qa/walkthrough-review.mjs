// Production WebGPU. Keep simulation time independent of screenshot and disk speed.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { deckY } from '../src/deckLevel.js'
const isolate = process.argv.includes('--isolate')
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
  const device = await page.evaluate(async (isolate) => {
    const a = window.victory
    a.drift = false
    a.paused = true
    await a.renderer.setAnimationLoop(null)
    a.fixed = 1 / 24
    a.weather({ ...a.w, time: 840, cloud: 0.16, wind: 13 })
    const c = document.createElement('canvas')
    c.width = 960
    c.height = 540
    const ctx = c.getContext('2d')
    const sea = a.scene.getObjectByName('Sea')
    if (!sea) throw Error('Missing sea')
    const ropes = a.scene.getObjectByName('Ropes')
    if (!ropes) throw Error('Missing ropes')
    const trophy = a.ship?.yard?.stats?.trophies
    if (isolate && (trophy?.shot !== 6 || trophy.plumes !== 3 || trophy.scallops !== 46))
      throw Error('Loose stern shot')
    window.grab = (name) => {
      const control = name === 'dry' || (isolate && name === 'water')
      const bare = isolate && name === 'rigging'
      if (bare) ropes.layers.set(29)
      if (control) sea.traverse((o) => o.layers.set(29))
      a.frame()
      if (control) sea.traverse((o) => o.layers.set(0))
      if (bare) ropes.layers.set(0)
      ctx.drawImage(a.renderer.domElement, 0, 0, 960, 540)
      return c.toDataURL('image/jpeg', 0.96).split(',')[1]
    }
    return [
      a.renderer.backend.device.adapterInfo?.vendor,
      a.renderer.domElement.width,
      a.renderer.domElement.height,
      a.w.time,
    ]
  }, isolate)
  console.log(device)
  const views = {
    bread: [-22.6, -0.28, 0, -23.2, 0.36, 3.35, 'ORL'],
    bread2: [-22.6, -0.28, 0, -23.2, 0.36, -3.35, 'ORL'],
    stern: [-36.65, 13.62, 0.56, -33.21, 13.08, 0, 'POOP'],
    quarter: [-39, 11, -5, -33.1, 12.3, 0, 'POOP'],
    cable: [21.86, 2.07, 0.7, 23.4, 1.5, 1.32, 'LGD'],
    manger: [21.99, 2.47, -0.04, 23.4, 1.51, 0, 'LGD'],
    magazine: [14.74, -4.72, 0.35, 16.12, -5.24, -1.44, 'HOLD'],
    rack: [15.62, -4.54, -0.11, 16.28, -5.18, 1.58, 'HOLD'],
    mess: [0.96, 2.04, 4.36, 1.45, 1.52, 5.64, 'LGD'],
  }
  for (const [deck, h] of Object.entries({ ORL: -1.75, LGD: 0.62, MGD: 2.9, UGD: 5.1, QD: 7.25 }))
    for (const s of [-1, 1]) {
      if (s < 0 && deck === 'QD') continue
      const x = s < 0 ? 12.9 : -7.2,
        y = deckY(x, h)
      views[deck + (s < 0 ? 'Fore' : 'Aft')] = [x - s * 0.69, y + 0.89, 0.24, x, y - 0.09, 0, deck]
    }
  const poses = {}
  for (const [name, pose] of Object.entries({
    ...views,
    rigging: null,
    dry: [1.65, 1.82, 3.4, 1.15, 1.6, 7, 'LGD'],
    water: [1.65, 1.82, 3.4, 1.15, 1.6, 7, 'LGD'],
  })) {
    const count = ['rigging', 'dry', 'water'].includes(name) ? 96 : 1
    poses[name] = []
    await page.evaluate(
      ({ name, pose }) => {
        const a = window.victory
        a.paused = true
        a.fixed = 0.08
        a.camera.zoom = 1
        if (pose) {
          a.go('marine')
          const [x, y, z, u, v, w, d] = pose
          a.fp.perch = true
          a.fp.deck = d
          a.fp.p.set(x, y, z)
          a.fp.y = Math.atan2(z - w, u - x)
          a.fp.x = Math.atan2(v - y, Math.hypot(z - w, u - x))
        } else a.go('beam')
        a.camera.updateProjectionMatrix()
        for (let i = 0; i < 25; i++) a.frame()
        a.fixed = 1 / 24
        if (name === 'water') a.paused = false
      },
      { name, pose }
    )
    for (let i = 0; i < count; i++) {
      const [jpg, camera] = await page.evaluate(
        ({ name, t }) => {
          const a = window.victory
          if (name === 'rigging') {
            const angle = -0.19 + t * 0.38,
              r = 164 - 61 * t
            a.views.track = { p: [r * Math.sin(angle), 21, r * Math.cos(angle)], q: [0, 20, 0], f: 36 }
            a.go('track')
          }
          if (name === 'water' || name === 'dry') a.fp.y = -1.5 - 0.53 * t
          const pixels = window.grab(name)
          return [
            pixels,
            [
              ...a.camera.position.toArray(),
              ...a.camera.quaternion.toArray(),
              a.camera.fov,
              a.renderer.toneMappingExposure,
            ],
          ]
        },
        { name, t: i / (count - 1 || 1) }
      )
      if (!jpg) throw Error('missing frame')
      save(name + (count > 1 ? String(i).padStart(3, '0') : '') + '.jpg', Buffer.from(jpg, 'base64'))
      poses[name].push(camera)
    }
    console.log(name)
  }
  save('poses.json', JSON.stringify({ device, poses, views, isolate }))
  if (errors.length) throw Error(errors.slice(0, 3).join(' '))
} finally {
  await browser?.close()
  await server.close()
}
