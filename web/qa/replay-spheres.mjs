// Capture the normal opening view from the local 360° readers. Never crop
// a flat rectangle from the equirectangular image.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { replays } from './runtime-lenses.mjs'
const [root, out = 'SphereFronts'] = process.argv.slice(2)
const save = captureWriter(join(root, out))
const viewport = { width: 3840, height: 2160 }
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const results = []
function checkReader(path, source) {
  const file = readFileSync(path)
  const prefix = Buffer.from("img.src='data:image/png;base64,")
  const at = file.indexOf(prefix)
  const end = file.indexOf(39, at + prefix.length)
  if (at < 0 || end <= at + prefix.length) throw Error('Missing panorama data')
  const png = Buffer.from(file.toString('ascii', at + prefix.length, end), 'base64')
  if (createHash('sha256').update(png).digest('hex') !== source.sha256)
    throw Error('Reader shows a different projection')
}
try {
  for (const { name, pose, fov, source } of replays(root)) {
    if (source.pitch === null) continue
    const page = await browser.newPage({ viewport })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const path = join(root, 'Turn', source.key + '.html')
    checkReader(path, source)
    await page.goto(pathToFileURL(path).href, { timeout: 90000 })
    await page.getByText('Drag or use the arrow keys').waitFor({ timeout: 90000 })
    const buffer = await page.evaluate(({ pitch, width }) => {
      const c = document.querySelector('canvas')
      const gl = c.getContext('webgl2')
      if (gl.isContextLost() || gl.getError() || gl.getParameter(gl.MAX_TEXTURE_SIZE) < width)
        throw Error('Check panorama dimensions')
      const u = gl.getParameter(gl.CURRENT_PROGRAM)
      const v = gl.getUniform(u, gl.getUniformLocation(u, 'view'))
      if (v.some((x, i) => Math.abs(x - [0.97, (0.97 * 9) / 16, 0, pitch][i]) > 1e-6))
        throw Error('Unexpected projection')
      return [c.width, c.height]
    }, source)
    if (errors.length || buffer[0] !== viewport.width || buffer[1] !== viewport.height)
      throw Error('Reader failed ' + errors)
    await page.addStyleTag({ content: 'header,footer{display:none!important}' })
    const frame = await page.screenshot({ type: 'jpeg', quality: 97 })
    save(name + '.jpg', frame)
    results.push({
      name,
      pose,
      fov,
      source,
      buffer,
      sha256: createHash('sha256').update(frame).digest('hex'),
    })
    console.log(name, frame.length)
    await page.close()
  }
  save(
    'report.json',
    JSON.stringify({ chrome: browser.version(), mode: 'panorama', viewport, results }, null, 2)
  )
} finally {
  await browser.close()
}
