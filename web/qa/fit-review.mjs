// Reproducible close-ups of interfaces where triangle counts cannot verify the fit.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright-core'

const out = process.argv[2]
if (!out) throw Error('Supply a new output directory outside the repository')
await mkdir(out)
// Ship coordinates at eye level. Angles in radians, positive yaw looks to port.
const views = [
  ['Pillar heads', -0.9, 4.7, 1, 0.22, 0.34],
  ['Grate from below', -5, 6.1, 0, Math.PI, 1.15],
  ['Grate from above', -5.2, 9.1, 0, Math.PI, -1.29],
  ['Marine shoulder', -16.24, 5, 0.96, 2, -0.2],
  ['Chair drape', -19.65, 7.1, -0.68, 2.2, -0.43],
  ['Painting', -20.05, 7.48, -2.38, 0, -0.15],
  ['Mizzen clearance', -20.52, 7.6, -1.61, -1.07, -0.51],
  ['Wardroom spyglass', -22.72, 5.72, 0, 0, -1.49],
  ['Dispatches', -26.58, 7.95, -1.4, 0, -1.45],
  ['Shadow near', -6, 4.52, 1.25, 0, -0.06],
  ['Shadow far', -12, 4.8, 1.25, 0, -0.06],
  ['Waterline', -6, 3, 10, 1.55, -0.75],
]
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const viewport = { width: 960, height: 540 }
  const page = await browser.newPage({ viewport })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(120000)
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=standard')
  await page.locator('#go').click()
  await page.locator('#load').waitFor({ state: 'hidden' })
  const day = await page.evaluate(() => {
    window.victory.paused = true
    for (const id of ['ui', 'walk', 'tip', 'b-show']) document.getElementById(id).style.display = 'none'
    document.getElementById('view').blur()
    return window.victory.S.day.value
  })
  let html =
    '<meta charset="utf-8"><title>Victory fit review</title><style>body{background:#14232c;color:#fff;font:16px system-ui;margin:4%}img{width:100%}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:20px}</style><h1>Victory · Fit review</h1><p>Desktop · Headless Chrome · WebGPU · 960 × 540 · daylight ' +
    day +
    '</p><main>'
  for (const [i, view] of views.entries()) {
    await page.evaluate(async ([, x, y, z, yaw, pitch]) => {
      const app = window.victory
      app.go('marine')
      const fp = app.fp
      fp.p.set(x, y, z)
      fp.y = yaw
      fp.x = pitch
      fp.deck = y > 7.9 ? 'QD' : y > 6 ? 'UGD' : y > 3.8 ? 'MGD' : 'LGD'
      for (let n = 0; n < 5; n++) await new Promise((resolve) => requestAnimationFrame(resolve))
    }, view)
    const name = 'fit-' + i + '.jpg'
    await page.screenshot({ path: join(out, name), quality: 93 })
    html +=
      '<section><h2>' +
      view[0] +
      '</h2><a href="' +
      name +
      '"><img src="' +
      name +
      '" alt="' +
      view[0] +
      '"></a><p>Eye position in metres · ' +
      view.slice(1, 4).join(', ') +
      '</p></section>'
  }
  if (errors.length) throw Error(errors.join('\n'))
  await writeFile(join(out, 'index.html'), html + '</main>', { flag: 'wx' })
  await writeFile(join(out, 'cameras.json'), JSON.stringify({ viewport, day, views }, null, 2), {
    flag: 'wx',
  })
} finally {
  await browser?.close()
  await server.close()
}
