// Same ship-space perspective as Cycles. Use the portable scene, its own
// high-detail budget, built-in daylight and baked lighting on desktop Chrome.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { measureReplay, replays } from './runtime-lenses.mjs'
import { previousViewer } from './previous-viewer.mjs'
const [root, out = 'LiveAboard', revision] = process.argv.slice(2)
const shots = replays(root)
const baseline = revision ? await previousViewer(revision) : null
const save = captureWriter(join(root, out))
const viewport = { width: 1792, height: 1008 }
const server = await preview({
  plugins: baseline ? [baseline.plugin] : [],
  preview: { host: '127.0.0.1', port: 0, open: false },
})
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking'],
  })
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.message.slice(0, 180))
    errors.push(e.message)
  })
  page.on('response', (r) => {
    if (!r.ok() && r.status() >= 400) errors.push(r.url())
  })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=aboard')
  await page.waitForFunction(() => window.aboard?.frameStats.triangles > 0, null, { timeout: 90000 })
  const device = await page.evaluate(() => {
    const { renderer, frameStats } = window.aboard
    document.getElementById('detail').click()
    const gl = renderer.getContext()
    if (frameStats.tier !== 2 || !(gl instanceof WebGL2RenderingContext))
      throw Error('High detail WebGL 2 required')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  })
  console.log(device)
  const results = []
  for (const shot of shots) {
    const { name, pose, fov, source } = shot
    await page.evaluate(({ pose, fov, source }) => {
      const { nav, camera, rig, game } = window.aboard
      // Set the culling deck through the ordinary menu. The camera may
      // be perched closer to a fitting than a walking visitor could stand.
      if (!nav.visit(source.deck) || game.levels[game.levelAt(game.walker.p)] !== source.deck)
        throw Error('Check deck ' + source.deck)
      const [x, y, z, yaw, pitch] = pose
      nav.eye.set(x, y, z)
      nav.yaw = yaw
      nav.pitch = pitch
      camera.position.copy(nav.eye)
      camera.rotation.set(pitch, yaw - Math.PI / 2, 0, 'YXZ')
      camera.fov = fov
      camera.updateProjectionMatrix()
      rig.updateMatrixWorld(true)
      game.update(0, nav.eye, 2, 1, yaw, pitch, false, camera, null)
    }, shot)
    // Scanned pages in the desk are requested on approach.
    await page.waitForFunction(() =>
      window.aboard.scene.children.every(
        (o) => o.name !== 'Printed sheet' || !o.visible || o.material.map?.image?.width
      )
    )
    const row = await page.evaluate(() => {
      const { renderer, scene, camera, game } = window.aboard
      renderer.render(scene, camera)
      const c = renderer.domElement
      return {
        frame: c.toDataURL('image/jpeg', 0.97).split(',')[1],
        buffer: [c.width, c.height],
        triangles: renderer.info.render.triangles,
        elapsed: game.sim.t,
        world: camera.matrixWorld.toArray(),
        weather: { wind: game.sim.windKn, day: 1 },
      }
    })
    const measured = await page.evaluate(measureReplay, { ...shot, portable: true })
    if (
      row.buffer[0] !== viewport.width ||
      row.buffer[1] !== viewport.height ||
      !row.triangles ||
      row.elapsed !== 0
    )
      throw Error('Check buffer or pose')
    if (errors.length) throw Error(errors.join(' ').slice(0, 500))
    const { frame, ...record } = row
    const image = Buffer.from(frame, 'base64')
    save(name + '.jpg', image)
    results.push({
      name,
      pose,
      fov,
      source,
      measured,
      ...record,
      sha256: createHash('sha256').update(image).digest('hex'),
    })
    console.log(name, row.triangles)
  }
  save(
    'report.json',
    JSON.stringify(
      {
        device,
        mode: 'aboard',
        baseline: baseline?.info,
        watch: false,
        viewport,
        chrome: browser.version(),
        results,
      },
      null,
      2
    )
  )
} finally {
  await browser?.close()
  await new Promise((done) => server.httpServer.close(done))
}
