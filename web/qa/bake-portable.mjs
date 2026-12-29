// node qa/bake-portable.mjs NEW_OUTSIDE_DIRECTORY
// node qa/bake-portable.mjs EXISTING_DIRECTORY --review NEW_PROOF_NAME
// Keep the export isolated from the running viewer and the installed bake.
import { checkBow } from './bow-fit.mjs'
import { crossings } from './crossings.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, mkdtempSync, realpathSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, relative, sep, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview, createServer } from 'vite'
import { captureWriter } from '../../scripts/capture-budget.mjs'
import { checkFrame } from './frame.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const web = join(root, 'web')
const host = '127.0.0.1'
const [folder, option, proof = process.env.VICTORY_PROOF || 'review'] = process.argv.slice(2)
assert(folder, 'Supply an unused folder outside the checkout')
assert(!option || option === '--review', 'Unknown bake option')
assert(/^[a-zA-Z0-9_-]+$/.test(proof), 'Supply a plain run name')
const out = option ? realpathSync(folder) : resolve(folder)
const rel = relative(realpathSync(root), option ? out : realpathSync(dirname(out)))
assert(rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel), 'Choose a folder outside the checkout')
const exporter = join(out, 'exporter')
const packed = join(out, 'packed')
const raw = join(out, 'walkship.bin')
const python = process.platform === 'win32' ? 'python' : 'python3'
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit', windowsHide: true })

async function bake() {
  mkdirSync(out)
  mkdirSync(packed)
  run(process.execPath, 'scripts/aboard/build-exporter.mjs', exporter)
  const server = await preview({
    root: web,
    configFile: false,
    build: { outDir: exporter },
    preview: { host, port: 0, open: false },
  })
  let browser
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-background-networking'],
    })
    const page = await browser.newPage({ acceptDownloads: true })
    page.setDefaultTimeout(360000)
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto('http://' + host + ':' + server.httpServer.address().port + '/')
    await page.waitForFunction(
      () =>
        document.querySelector('a[download]') !== null ||
        !document.body.textContent.includes('Preparing walking mesh')
    )
    const link = page.locator('a[download="walkship.bin"]')
    assert(await link.count(), await page.locator('body').innerText())
    console.log(await link.innerText())
    const download = page.waitForEvent('download')
    await link.click()
    await (await download).saveAs(raw)
  } finally {
    await browser?.close()
    await new Promise((done) => server.httpServer.close(done))
  }
  run(
    python,
    '-B',
    'scripts/aboard/atlas.py',
    raw,
    join(packed, 'deckShade.bin'),
    'web/src/materials/probes.bin',
    join(packed, 'field.bin')
  )
  run(python, '-B', 'scripts/aboard/pack.py', raw, join(packed, 'walkship.bin'))
}

// Serve the current sources on loopback with the candidate binaries in
// place of the installed ones. No file under src or dist is overwritten.
async function review() {
  assert(lstatSync(packed).isDirectory(), 'Expected an ordinary packed directory')
  const assets = new Map(
    ['walkship', 'deckShade', 'field'].map((name) => {
      const file = join(packed, name + '.bin')
      assert(lstatSync(file).isFile(), 'Expected a regular binary asset')
      return ['/src/materials/' + name + '.bin', readFileSync(file)]
    })
  )
  // A candidate archive and the disposable comparison have separate lifetimes.
  const save = captureWriter(join(process.env.VICTORY_REVIEW_ROOT || out, proof))
  const used = new Set()
  const server = await createServer({
    root: web,
    configFile: false,
    cacheDir: mkdtempSync(join(out, 'vite-cache-')),
    server: { host, port: 0, open: false, hmr: false, watch: null },
    plugins: [
      {
        name: 'candidate-binaries',
        configureServer(vite) {
          vite.middlewares.use((req, res, next) => {
            const url = new URL(req.url, 'http://' + host)
            const bin = assets.get(url.pathname)
            if (!bin || url.searchParams.has('url') || url.searchParams.has('import')) return next()
            used.add(url.pathname)
            res.writeHead(200, {
              'Content-Type': 'application/octet-stream',
              'Content-Length': bin.byteLength,
            })
            res.end(bin)
          })
        },
      },
    ],
  })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-background-networking'],
    })
    const viewport = { width: 390, height: 844 }
    const page = await browser.newPage({ viewport, hasTouch: true, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 250))
    })
    page.setDefaultTimeout(120000)
    await page.goto('http://' + host + ':' + server.httpServer.address().port + '/?render=aboard')
    await page.locator('#go').click()
    await page.waitForFunction(() => window.aboard?.frameStats.triangles > 0)
    assert.deepEqual(used, new Set(assets.keys()))
    const report = {
      browser: browser.version(),
      viewport,
      lighting: 'default daylight',
      assets: [...used],
      errors,
      views: [],
    }
    for (const tier of [2, 0]) {
      await page.locator('#systems').click()
      for (let j = 0; j < (tier === 2 ? 1 : 2); j++) await page.locator('#detail').click()
      await page.locator('#systems').click()
      await page.waitForFunction((t) => window.aboard.frameStats.tier === t, tier)
      for (const place of ['QD', 'fore', 'gangway', 'cabin', 'MGD', 'galley', 'LGD', 'ORL', 'HOLD']) {
        await page.locator('#where').click()
        await page.locator('[data-stop="' + place + '"]').click()
        await page.waitForFunction((stop) => window.aboard.nav.stop === stop, place)
        // Cabin prints stream on approach. Avoid recording a black sheet
        // on the first visit while its image is still being decoded.
        if (place === 'cabin') {
          await page.waitForFunction(
            () => {
              const pages = window.aboard.scene.children.filter(
                (m) => m.visible && m.name === 'Printed sheet'
              )
              return pages.length > 0 && pages.every((m) => m.material.map?.image?.width)
            },
            null,
            { timeout: 15000 }
          )
        }
        const { image, ...row } = await page.evaluate(async () => {
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
          const { renderer, scene, camera, frameStats, game } = window.aboard
          renderer.render(scene, camera)
          const c = document.createElement('canvas')
          c.width = 3
          c.height = 4
          const ctx = c.getContext('2d')
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(renderer.domElement, 0, 0, 3, 4)
          const data = ctx.getImageData(0, 0, 3, 4).data
          const tiles = Array.from({ length: 12 }, (_, i) =>
            Math.round((data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4)
          )
          const gl = renderer.getContext(),
            debug = gl.getExtension('WEBGL_debug_renderer_info')
          return {
            ...frameStats,
            tiles,
            feet: game.walker.p,
            position: camera.position.toArray(),
            quaternion: camera.quaternion.toArray(),
            fov: camera.fov,
            device: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
            image: renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1],
          }
        })
        save((tier === 2 ? 'high-' : 'low-') + place + '.jpg', Buffer.from(image, 'base64'))
        if (['QD', 'gangway', 'cabin', 'MGD'].includes(place)) {
          try {
            checkFrame(place, row.tiles)
          } catch (error) {
            errors.push(error.message)
          }
        }
        report.views.push({ place, ...row })
      }
    }
    // Simulate a forward walk from the lower deck aft ladder to the middle deck.
    report.ladder = await page.evaluate(() => {
      const {
        nav,
        game: { walker: w },
      } = window.aboard
      nav.visit('LGD')
      nav.yaw = 0
      if (!w.put(-9.69, 1.02, 0)) throw Error('Ladder entry blocked')
      const start = { ...w.p }
      let climbing = false
      for (let i = 0; i < 200; i++) {
        nav.step(1 / 60, null, { forward: 1, side: 0, yaw: 0, pitch: 0 })
        if (nav.trip) climbing = true
        else if (climbing) break
      }
      return { start, end: { ...w.p }, climbing, deck: nav.deck() }
    })
    report.crossings = await page.evaluate(crossings, true)
    report.bow = await checkBow(page)
    report.bowDistant = await checkBow(page, true)
    report.helm = await page.evaluate(() => {
      const { ship, sim } = window.aboard.game
      const wheel = ship.parts.wheel
      const p = wheel.children[0].geometry.attributes.position
      const center = wheel.position
      let radius = 0
      for (let i = 0; i < p.count; i++)
        radius = Math.max(radius, Math.hypot(p.getY(i) / 450 - center.y, p.getZ(i) / 450 - center.z))
      const before = sim.wheel
      sim.wheel = 0.31
      sim.pose(0)
      const angle = wheel.rotation.x
      sim.wheel = before
      sim.pose(0)
      return { center: center.toArray(), angle, radius }
    })
    assert(
      Math.abs(report.helm.center[0] + 18.12) < 0.003 &&
        Math.abs(report.helm.radius - 0.883) < 0.024 &&
        Math.abs(report.helm.angle - 0.31 * Math.PI * 2.2) < 0.01,
      JSON.stringify(report.helm)
    )
    console.log(report.ladder, report.crossings, errors)
    save('report.json', JSON.stringify(report, null, 2))
    assert(report.ladder.climbing && report.ladder.end.y - report.ladder.start.y > 2)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server.close()
  }
}
if (!option) await bake()
await review()
