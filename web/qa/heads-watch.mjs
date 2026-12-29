// Record a fixed-step keyboard visit using the actual viewer controllers.
// The only spawn is on the upper gun deck beside the foremast. Movement,
// looking, stance, collision and the return are all driven by the controls.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { encoder } from './movie.mjs'

const [out, ...modes] = process.argv.slice(2)
const save = captureWriter(out)
const viewport = { width: 1280, height: 720 },
  fps = 30

async function begin(browser, base, mode, errors) {
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(240000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 280))
  })
  await page.goto(base + '?render=' + mode)
  await page.locator('#go').waitFor()
  await page.evaluate(() => {
    if (window.aboard) {
      // Keep WebGL's own callback, but supply timestamps explicitly.
      const { renderer } = window.aboard
      const original = renderer.setAnimationLoop
      renderer.setAnimationLoop = (fn) => {
        renderer.setAnimationLoop = original
        window.walkFrame = fn
      }
    } else window.victory.quality(2)
  })
  await page.click('#go')
  await page.locator('#load').waitFor({ state: 'hidden' })
  const device = await page.evaluate((fps) => {
    document.activeElement?.blur()
    const a = window.aboard || window.victory
    const { renderer } = a
    const portable = !!window.aboard
    if (!portable) {
      renderer.setAnimationLoop(null)
      renderer.frameAutoUpdate = false
      a.fixed = 1 / fps
      a.drift = false
      a.weather({ ...a.w, time: 840, wind: 21, cloud: 0.16 })
    }
    const w = portable ? a.game.walker : a.walker
    const c = document.createElement('canvas')
    c.width = innerWidth
    c.height = innerHeight
    const ctx = c.getContext('2d', { alpha: false })
    let now = performance.now()
    const draw = () => {
      if (portable) window.walkFrame((now += 1000 / fps))
      else {
        renderer.updateFrame(1 / fps)
        a.frame()
      }
    }
    window.beginWalk = (side) => {
      if (portable) {
        a.nav.visit('UGD')
        a.nav.yaw = 0
        a.nav.pitch = -0.2
      } else {
        a.go('marine')
        a.fp.perch = false
        a.fp.y = 0
        a.fp.x = -0.2
      }
      if (!w.put(21.5, 5.813, side * 1.25) || Math.abs(w.p.x - 21.5) > 0.005)
        throw Error('Foremast start unavailable')
      for (let i = 0; i < 30; i++) draw()
    }
    window.advanceWalk = () => {
      draw()
      const { x, y, z } = w.p,
        nav = portable ? a.nav : a.fp
      if (w.outside() || w.crouch || nav.perch || nav.trip || w.air || w.at(x, y + w.eye, z))
        throw Error('Invalid route ' + JSON.stringify({ x, y, z, eye: w.eye }))
      ctx.drawImage(renderer.domElement, 0, 0, c.width, c.height)
      return { x, y, z, eye: y + w.eye, jpg: c.toDataURL('image/jpeg', 0.956).split(',')[1] }
    }
    return {
      agent: navigator.userAgent,
      device: renderer.backend?.device.adapterInfo.vendor || renderer.getContext().getParameter(7937),
      light: portable ? 'Day' : a.w,
      buffer: [renderer.domElement.width, renderer.domElement.height],
    }
  }, fps)
  return { page, device }
}

async function visit(page, mode, side) {
  const movie = encoder(fps)
  const path = []
  const key = async (k, n) => {
    if (k) await page.keyboard.down(k)
    try {
      for (let j = 0; j < n; j++) {
        const { jpg, ...pose } = await page.evaluate(() => window.advanceWalk())
        if (path.length) {
          const prev = path.at(-1)
          assert(Math.hypot(prev.x - pose.x, prev.z - pose.z) < 0.081, 'Discontinuous movement')
        }
        path.push({ key: k, ...pose })
        await movie.write(Buffer.from(jpg, 'base64'))
      }
    } finally {
      if (k) await page.keyboard.up(k)
    }
  }
  try {
    await page.evaluate((side) => window.beginWalk(side), side)
    await key('w', 32)
    await key('', 9)
    await key(side > 0 ? 'd' : 'a', 24)
    await key('', 8)
    await key('w', 27)
    await key('', 10)
    const station = path.at(-1)
    console.log(mode, side, station)
    assert(station.x > 25.69 && station.x < 25.83 && Math.abs(station.z - side * 3.15) < 0.11)
    assert(Math.abs(station.eye - 8.375) < 0.056)
    const down = mode === 'aboard' ? 'ArrowDown' : 'PageDown'
    const up = mode === 'aboard' ? 'ArrowUp' : 'PageUp'
    await key(down, 22)
    await key('', 10)
    await key(up, 26)
    const turn = side > 0 ? 'ArrowRight' : 'ArrowLeft',
      back = side > 0 ? 'ArrowLeft' : 'ArrowRight'
    await key(turn, 10)
    await key('', 12)
    await key(back, 20)
    await key('', 12)
    await key(turn, 10)
    await key(down, 4)
    await key('s', 23)
    await key('', 10)
    await key(side > 0 ? 'a' : 'd', 24)
    await key('', 10)
    await key('s', 32)
    await key('', 10)
    const end = path.at(-1)
    assert(Math.hypot(end.x - 21.5, end.z - side * 1.25) < 0.13, JSON.stringify(end))
    const file = mode + (side < 0 ? '-port' : '-starboard') + '.mp4'
    save(file, await movie.finish())
    return { mode, side, file, station, end, path }
  } finally {
    movie.stop()
  }
}
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const errors = [],
    records = []
  for (const mode of modes.length ? modes : ['standard', 'aboard']) {
    assert(['standard', 'aboard'].includes(mode))
    const { page, device } = await begin(browser, server.resolvedUrls.local[0], mode, errors)
    for (const side of [-1, 1]) records.push({ device, ...(await visit(page, mode, side)) })
    await page.close()
  }
  save('walk.json', JSON.stringify({ fps, viewport, errors, records }))
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser?.close()
  await server.close()
}
