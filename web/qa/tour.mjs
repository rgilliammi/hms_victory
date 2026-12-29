import { cameraFilter } from './camera-filter.mjs'
// Photograph every saved viewpoint, then plain walking views along each deck.
// Usage: node qa/tour.mjs OUT [saved|walk] [name pattern]. Standard mode, 1600 x 900, controls hidden.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const [out, part = 'saved', only = ''] = process.argv.slice(2)
if (!out || !['saved', 'walk'].includes(part)) throw Error('Usage: tour.mjs OUT [saved|walk]')
const decks = {
  POOP: [-30, -20],
  QD: [-26, 24],
  UGD: [-28, 24],
  MGD: [-28, 24],
  LGD: [-28, 24],
  ORL: [-22, 22],
  HOLD: [-14, 20],
}
const save = captureWriter(out)
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(180000)
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=standard')
  await page.locator('#go').waitFor()
  await page.locator('#go').click()
  await page.locator('#load').waitFor({ state: 'hidden' })
  await page.addStyleTag({
    content:
      'body > :not(canvas):not(:has(canvas)), #ui,#walk,#tip,#b-show,#load {visibility:hidden!important}',
  })
  const names = await page.evaluate(
    ([decks, part]) => {
      const a = window.victory
      a.quality(2)
      a.paused = true
      if (part === 'saved') return Object.keys(a.views)
      const added = []
      for (const [deck, [from, to]] of Object.entries(decks)) {
        for (let x = from, i = 0; x <= to; x += 6, i++) {
          for (const yaw of [15, 90, 195, 270]) {
            const id = ['walk', deck, String(x).replace('-', 'm'), yaw].join('_')
            a.views[id] = { bd: [x, deck, i % 2 ? 2.2 : -2.2], y: yaw, x: -8 }
            added.push(id)
          }
        }
      }
      return added
    },
    [decks, part]
  )
  const report = []
  const chosen = names.filter(cameraFilter(only).test)
  if (!chosen.length) throw Error('No view matches ' + only)
  for (const name of chosen) {
    const row = await page.evaluate(async (name) => {
      const a = window.victory
      a.go(name)
      const start = performance.now()
      let last = a.renderer.toneMappingExposure
      let settled = 0
      for (let i = 0; i < 600; i++) {
        await new Promise((r) => requestAnimationFrame(r))
        const value = a.renderer.toneMappingExposure
        settled = Math.abs(value - last) < 0.0004 ? settled + 1 : 0
        last = value
        if (i >= 15 && settled >= 6 && performance.now() - start > 350) break
      }
      return {
        name,
        title: a.views[name].t,
        exposure: last,
        eye: a.camera.getWorldPosition(a.camera.position.clone()).toArray(),
        fov: a.camera.fov,
      }
    }, name)
    save(name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 92 }))
    report.push(row)
  }
  save('report.json', JSON.stringify({ part, errors, report }, null, 1))
  console.log(part, chosen.length, 'views, page errors', errors.length)
} finally {
  await browser?.close()
  await new Promise((done) => server.httpServer.close(done))
}
