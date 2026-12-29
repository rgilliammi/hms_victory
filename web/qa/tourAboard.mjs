// Photograph the portable walkthrough at its menu stops.
// Usage: node qa/tourAboard.mjs OUT [stop,...]. 1600 x 900, controls hidden.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const [out, stops = 'QD,gangway,cabin,MGD'] = process.argv.slice(2)
if (!out) throw Error('Usage: tourAboard.mjs OUT [stop,...]')
const save = captureWriter(out)
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=aboard')
  await page.waitForFunction(() => window.aboard?.frameStats.triangles > 0, null, { timeout: 90000 })
  if (
    await page
      .locator('#go')
      .isVisible()
      .catch(() => false)
  )
    await page.locator('#go').click()
  for (const stop of stops.split(',')) {
    await page.locator('#where').click()
    await page.locator('[data-stop="' + stop + '"]').click()
    await page.waitForFunction((stop) => window.aboard.nav.stop === stop, stop)
    await page.waitForTimeout(1200)
    const image = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const { renderer, scene, camera } = window.aboard
      renderer.render(scene, camera)
      return renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1]
    })
    save(stop + '.jpg', Buffer.from(image, 'base64'))
  }
  console.log(stops, 'page errors', errors.length)
} finally {
  await browser?.close()
  await new Promise((done) => server.httpServer.close(done))
}
