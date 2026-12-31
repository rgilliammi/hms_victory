// Local production smoke test. The browser only visits the ephemeral loopback server.
import { strict as assert } from 'node:assert'
import { crossings } from './crossings.mjs'
import { checkPlanking } from './planking-fit.mjs'
import { checkBow } from './bow-fit.mjs'
import { checkBraces } from './brace-fit.mjs'
import { checkHeads, checkHelm } from './fit-clearance.mjs'
import { inspectBilge } from './inner-envelope.mjs'
import { checkFrame, readTiles } from './frame.mjs'
import { preview } from 'vite'
import { chromium } from 'playwright-core'

// A single shared material program must not also share the first page's
// texture. Observe the actual sampled resources on the drawing path.
// Three's JS material properties alone cannot reveal a stale bind group.
async function checkPrinting(view) {
  const a = window.victory
  const [x, y, z] = a.views[view].bd
  const book = a.ship.desk.props.find((p) => p.turn && p.home.distanceToSquared({ x, y, z }) < 0.6 ** 2)
  if (!book) throw Error('Missing volume in ' + view)
  const leaves = []
  book.group.traverse((o) => {
    if (o.material?.userData.print) leaves.push(o)
  })
  if (leaves.length !== 2) throw Error('Missing book leaves')
  const backend = a.renderer.backend,
    draw = backend.draw
  const seen = new Set()
  backend.draw = function (ro, ...args) {
    const { object, material } = ro
    if (leaves.includes(object) && material === object.material) {
      const { map, userData } = material
      if (map?.image?.width && map.name === 'history/' + userData.print + '.jpg') {
        const samples = ro
          .getBindings()
          .flatMap((g) => g.bindings)
          .filter((b) => b.isSampledTexture)
        if (samples.some((b) => b.texture === map)) seen.add(userData.print)
      }
    }
    return draw.call(this, ro, ...args)
  }
  try {
    a.go(view)
    for (let spread = 0; spread < 3; spread++) {
      const [left, right] = leaves.map((l) => l.material.userData.print)
      if (right !== left + 1 || seen.has(left)) throw Error('Unexpected book spread ' + [left, right])
      const end = performance.now() + 15000
      while (!seen.has(left) || !seen.has(right)) {
        if (performance.now() > end)
          throw Error('Drawing the wrong page for spread ' + [left, right] + ' after ' + [...seen])
        await new Promise(requestAnimationFrame)
      }
      book.turn()
    }
  } finally {
    backend.draw = draw
  }
  return [...seen].sort((a, b) => a - b)
}

// A stop can land safely on open deck yet face away from a fitting that has
// moved. Compare the live camera with the drawn card, not the stop's numbers.
async function checkCompassStop(view) {
  const a = window.victory
  document.activeElement?.blur()
  a.go(view)
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const [x, , z] = a.views[view].bd
  const { p } = a.fp
  const v = p.clone()
  const seen = a.ship.weather.cards.map((card) => {
    card.getWorldPosition(v)
    const distance = v.distanceTo(a.camera.position)
    // Projection alone mirrors a point behind the visitor into the frame.
    const ahead = -v.applyMatrix4(a.camera.matrixWorldInverse).z
    v.applyMatrix4(a.camera.projectionMatrix)
    return { distance, ahead, x: v.x, y: v.y }
  })
  const visible = seen.filter(
    (c) => c.ahead > 0 && Math.abs(c.x) < 0.8 && Math.abs(c.y) < 0.8 && c.distance < 1.4
  )
  if (Math.hypot(p.x - x, p.z - z) > 0.05 || !visible.length)
    throw Error('No compass at ' + view + ' ' + JSON.stringify({ x: p.x, z: p.z, seen }))
}

// At maximum slosh, sample the actual liquid rings against the descending
// (inside) part of each turned glass profile. Reserve 1.1% for hand-worked
// glass displacement and the gap between facets.
function checkVessels() {
  const { body, lightwork } = window.victory.ship
  const vessels = lightwork.vesselProfiles.filter((v) => v.type === 'decanter' || v.type === 'goblet')
  const checked = new Set()
  let glass = 0
  const v = body.position.clone()
  body.traverse((o) => {
    const { vat, position: p } = o.geometry?.attributes ?? {}
    // A whole batch may cover both positions of a moved lantern yet
    // its own window can still vanish or miss its refraction copy.
    const region = o.userData.opticalBounds
    if (region) {
      const ids = o.geometry.index?.array
      const { panes, ends } = region
      if (o.name === 'Fixed glass') glass += panes.length
      if (ends.length !== panes.length || ends.at(-1) !== (ids?.length ?? p.count))
        throw Error('Incomplete optics')
      for (let i = 0, j = 0; i < panes.length; i++) {
        if (ends[i] % 3 || ends[i] <= j) throw Error('Split optical triangle')
        for (; j < ends[i]; j++) {
          v.fromBufferAttribute(p, ids ? ids[j] : j)
          if (!panes[i].containsPoint(v) || !region.box.containsPoint(v))
            throw Error(o.name + ' has stale bounds at ' + v.toArray())
        }
      }
    }
    if (!vat) return
    for (let i = 0; i < p.count; i++) {
      const x = vat.getX(i),
        y = vat.getY(i),
        z = vat.getZ(i),
        r = vat.getW(i)
      const v = vessels.find((t) => Math.abs(t.x - x) + Math.abs(t.z - z) < 0.001 && y > t.y && y < t.y + t.h)
      if (!v) continue
      const dr = Math.hypot(p.getX(i) - x, p.getZ(i) - z)
      const a = Math.max(0, Math.min(1, 1 + (p.getY(i) - y) / (0.34 * r)))
      const rise = 0.12 * r * a * a * (3 - 2 * a)
      for (const dir of [-1, 0, 1]) {
        const h = (p.getY(i) - v.y + dir * rise) / v.h
        const profile = v.profile
        let inside = false
        for (let j = 1; j < profile.length; j++) {
          const [r0, y0] = profile[j - 1],
            [r1, y1] = profile[j]
          if (y0 <= h || y1 > h) continue
          const wall = (r0 + ((r1 - r0) * (h - y0)) / (y1 - y0)) * v.r
          if (dr > wall * 0.989) throw Error(v.type + ' liquid intersects glass at height ' + h)
          inside = true
          break
        }
        if (!inside) throw Error(v.type + ' has no inner wall at height ' + h)
        checked.add(v)
      }
    }
  })
  if (glass < 52) throw Error('Missing static glass bounds')
  if (!vessels.length || checked.size !== vessels.length) throw Error('Missing drink geometry')
  return checked.size
}

// Chrome accepts these all-literal calls, but Firefox can reject their abstract
// float results even outside compute (e.g. breaker vertices). Check emitted WGSL since
// Three can inline even a TSL float() node. Run only in the smoke browser.
function checkShaderLiterals() {
  const create = GPUDevice.prototype.createShaderModule
  GPUDevice.prototype.createShaderModule = function (descriptor) {
    const code = descriptor.code
    const stage = code.match(/@(compute|vertex|fragment)\b/)?.[1]
    if (stage) {
      for (const [call, args] of code.matchAll(/\bsmoothstep\(([^()]{1,120})\)/g)) {
        const values = args.split(',')
        if (values.length === 3 && values.every((value) => Number.isFinite(Number(value)))) {
          console.error('Check WGSL abstract floats in ' + stage + ' shader', call)
        }
      }
      if (/\bsmoothstep\(\s*26\.0,\s*29\.0,\s*abs\(\s*-24\.0\s*\)/.test(code)) {
        console.error('Untyped stern station in wake shader')
      }
    }
    return create.call(this, descriptor)
  }
}

const modes = process.argv.slice(2)
if (!modes.length) modes.push('aboard', 'model')
const base = '/hms_victory/'
const server = await preview({ base, preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      ...(process.env.CI &&
      process.platform === 'win32' &&
      modes.every((m) => m === 'aboard' || m === 'model')
        ? ['--use-angle=swiftshader']
        : []),
      '--enable-unsafe-swiftshader',
      '--enable-unsafe-webgpu',
      '--disable-background-networking',
    ],
  })
  // A browser can expose WebGPU without an adapter. The desktop
  // preloader must respect that result, including a rejected probe.
  if (modes.includes('standard')) {
    const noGpu = await browser.newPage()
    try {
      let attempts = 0
      noGpu.on('request', (r) => {
        if (r.url() === origin + base + 'ship/ship.glb') attempts++
      })
      await noGpu.addInitScript(() => {
        Object.defineProperty(navigator, 'gpu', {
          value: {
            requestAdapter: async () => {
              throw Error('Adapter unavailable')
            },
          },
        })
      })
      await noGpu.goto(origin + base + '?render=standard')
      await noGpu.locator('.walkFallback').waitFor()
      assert.equal(
        await noGpu.locator('.walkFallback').getAttribute('href'),
        origin + base + '?render=aboard'
      )
      assert.equal(attempts, 0, 'Unavailable GPU requested the desktop hull')
    } finally {
      await noGpu.close()
    }
  }
  for (const mode of modes) {
    assert(['model', 'aboard', 'standard', 'squall', 'cinema', 'temporal', 'reflection'].includes(mode))
    const portable = mode === 'aboard'
    const page = await browser.newPage({
      viewport: portable ? { width: 390, height: 844 } : { width: 1280, height: 720 },
      hasTouch: portable,
    })
    const errors = []
    let hulls = 0
    if (!portable && mode !== 'model') await page.addInitScript(checkShaderLiterals)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.url() === origin + base + 'ship/ship.glb') hulls++
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 250))
    })
    page.setDefaultTimeout(120000)
    try {
      await page.goto(origin + base + '?render=' + mode)
      if (mode === 'model') {
        await page.locator('#astern').click()
        await page.locator('#broad').click()
      } else {
        await page.locator('#go').click()
        await page.waitForFunction(
          () => {
            const s = window.aboard?.sound ?? window.victory?.snd
            return (
              s?.ctx?.state === 'running' && s.L.wind.g.gain.value > 0.01 && s.report && s.L.hull && s.L.spray
            )
          },
          undefined,
          // Software rendering can keep the first few animation frames busy
          // while Chrome decodes the audio buffers on hosted Windows runners.
          { polling: 500, timeout: process.env.CI ? 180000 : 30000 }
        )
        const audioReading = await page.evaluate(async () => {
          const sound = window.aboard?.sound ?? window.victory.snd
          const meter = sound.ctx.createAnalyser()
          meter.fftSize = 4096
          sound.bus.wind.connect(meter)
          const rms = async () => {
            await new Promise((resolve) => setTimeout(resolve, 650))
            const x = new Float32Array(meter.fftSize)
            meter.getFloatTimeDomainData(x)
            return Math.sqrt(x.reduce((sum, q) => sum + q * q, 0) / x.length)
          }
          const before = await rms()
          sound.level('wind', 0)
          const quiet = await rms()
          sound.level('wind', 1)
          const after = await rms()
          sound.bus.wind.disconnect(meter)
          const captions = document.querySelector('.soundCaption')
          const toggle = document.querySelector('#mixCaption')
          toggle.click()
          sound.bell(1)
          const text = captions.textContent
          toggle.click()
          return { before, quiet, after, text }
        })
        assert(
          audioReading.before > 0.0001 && audioReading.after > 0.0001 && audioReading.quiet < 0.00001,
          JSON.stringify(audioReading)
        )
        assert.match(audioReading.text, /bell/)
        console.log('Wind bus RMS and caption', audioReading)
        if (portable) {
          await page.waitForFunction(() => window.aboard?.frameStats.triangles > 0)
          assert.equal(
            await page.evaluate(
              () => window.aboard.scene.children.filter((o) => o.name === 'Compass card').length
            ),
            3
          )
          for (const place of ['QD', 'gangway', 'cabin', 'MGD']) {
            await page.locator('#where').click()
            await page.locator('[data-stop="' + place + '"]').click()
            await page.waitForFunction((place) => window.aboard.nav.stop === place, place)
            // Read the actual draw buffer. DOM screenshots may only see the splash or HUD.
            await page.evaluate(
              () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            )
            const tiles = await page.evaluate(readTiles)
            console.log(place, JSON.stringify(tiles))
            try {
              checkFrame(place, tiles)
            } catch (error) {
              if (process.env.CI) await page.screenshot({ path: 'regression-' + place + '.png' })
              throw error
            }
          }
          // Same middle-deck gun as the desktop firing capture. Use the
          // actual trigger after settling the walker's eye at the breech.
          const fired = await page.evaluate(async () => {
            const { game, nav, scene } = window.aboard
            if (game.powder) throw Error('Portable smoke allocated before firing')
            if (!game.walker.put(0.88, game.walker.p.y, 3.55)) throw Error('Middle battery blocked')
            nav.yaw = -Math.PI / 2 + 0.084
            nav.pitch = -0.111
            await new Promise(requestAnimationFrame)
            document.querySelector('#salvo').click()
            await new Promise(requestAnimationFrame)
            const cloud = game.powder
            return {
              gun: game.ship.guns.find((g) => g.rec > 0)?.name,
              draws: scene.children.filter((o) => o.name === 'Gun smoke' && o.visible).length,
              lit: cloud?.geometry.instanceCount > 0 && !!cloud.geometry.isInstancedBufferGeometry,
            }
          })
          assert.deepEqual(fired, { gun: 'MGD_S08', draws: 1, lit: true })
          await page.locator('#systems').click()
        } else {
          const { colorAttachments, halfFloat } = await page.evaluate(() => {
            const { colorAttachments, halfFloat } = window.victory.metrics
            return { colorAttachments, halfFloat }
          })
          assert(halfFloat)
          assert.equal(colorAttachments, mode === 'standard' ? 1 : 3, 'unexpected scene colour targets')
          const hide = await page.locator('#b-hide').boundingBox()
          await page.locator('#b-hide').click()
          assert.deepEqual(await page.locator('#b-show').boundingBox(), hide)
          await page.locator('#b-show').click()
          assert.equal(await page.locator('#board button').count(), 14)
          if (mode === 'standard') {
            assert(await page.locator('#rescue').isHidden())
            const fittings = await page.evaluate(() => {
              const { yard, lightwork } = window.victory.ship
              return {
                shield: yard.stats.beakhead.shield,
                lamps: lightwork.horn.length,
                bundles: lightwork.moving.length,
              }
            })
            assert(
              fittings.shield > 4500 && fittings.lamps === 27 && fittings.bundles === 6,
              JSON.stringify(fittings)
            )
            // Colour and early depth must both skip the backs of the hull skins.
            // Otherwise the wall fills with planking no visitor can see.
            const skins = await page.evaluate(() => {
              const a = window.victory,
                { hull, lining } = a.ship.materials
              const look = () => {
                const found = { hull: 0, lining: 0, sides: new Set() }
                a.ship.root.traverse((o) => {
                  if (!o.isMesh || !o.layers.isEnabled(0) || ![hull, lining].includes(o.material)) return
                  found[o.material === hull ? 'hull' : 'lining'] += o.geometry.index.count / 3
                  found.sides.add(o.material.side)
                  for (const c of o.children) if (c.name.startsWith('Depth')) found.sides.add(c.material.side)
                })
                return { ...found, sides: [...found.sides] }
              }
              const whole = look()
              a.cut(1, 0, 7)
              const cut = [hull.side, lining?.side]
              a.cut(0, 0, 7)
              // The wall is solid black to a camera inside it, and to no visitor.
              const core = a.ship.body.getObjectByName('Wall core')
              const eye = a.camera.position.clone()
              const covered = (x, y, z) => {
                a.ship.root.updateMatrixWorld(true)
                a.camera.position.set(x, y, z).applyMatrix4(a.ship.body.matrixWorld)
                a.camera.updateMatrixWorld()
                a.ship.passage.step(a.camera, false)
                return core.visible
              }
              const walls = [
                [25.6, 5, 4.1],
                [13, 4, 7.25],
                [-12, 1.5, -7.45],
                [28, 3.5, 0.8],
              ].map((p) => covered(...p))
              const open = [
                [13, 4, 6],
                [13, 4, 14],
                [0, 5, 0],
                [25, 5, 2],
              ].map((p) => covered(...p))
              a.camera.position.copy(eye)
              const blocked = []
              for (const name of Object.keys(a.views)) {
                a.go(name)
                a.camera.updateMatrixWorld()
                a.ship.passage.step(a.camera, a.cutOn)
                if (core.visible) blocked.push(name)
              }
              a.go('quarter')
              return { whole, cut, after: look().sides, walls, open, blocked }
            })
            assert(skins.walls.every(Boolean) && !skins.open.some(Boolean), JSON.stringify(skins))
            assert.deepEqual(skins.blocked, [], 'The wall hides a view')
            assert(skins.whole.hull > 50000 && skins.whole.lining > 50000, JSON.stringify(skins))
            assert.deepEqual([skins.whole.sides, skins.cut, skins.after], [[0], [2, 2], [0]])
            const { centres, resized } = await page.evaluate(() => {
              const watch = new MutationObserver(() => {})
              watch.observe(window.victory.renderer.domElement, {
                attributes: true,
                attributeFilter: ['width', 'height'],
              })
              document.querySelector('#b-hide').click()
              document.querySelector('#b-show').click()
              window.victory.size()
              const centre = () => window.victory.camera.projectionMatrix.elements[8]
              const samples = [centre()]
              for (const tab of document.querySelectorAll('#tabs [aria-controls]')) {
                tab.click()
                samples.push(centre())
                tab.click()
                samples.push(centre())
              }
              document.querySelector('#tabs [aria-expanded=true]')?.click()
              const resized = watch.takeRecords().length
              watch.disconnect()
              return { centres: samples, resized }
            })
            assert.equal(resized, 0, 'An overlay reset the display buffer')
            assert(centres.length > 3 && centres.every((x) => x === 0), 'Panel shifted the camera')
            await page.locator('[aria-controls="p-sails"]').click()
            await page.locator('#studding').check()
            await page.waitForFunction(
              () =>
                window.victory.ship.rig.children.filter((o) => o.visible && o.name.includes('studding sail'))
                  .length === 4
            )
            await page.locator('#studding').uncheck()
            await page.locator('[aria-controls="p-ship"]').click()
            await page.locator('#atlas').click()
            for (const [index, count] of [8, 6, 6, 6].entries()) {
              await page.locator('#plate nav button').nth(index).click()
              await page.waitForFunction(
                (n) => document.querySelectorAll('#plate circle').length === n,
                count
              )
              assert.equal(await page.locator('#plate section button').count(), count)
            }
            await page.locator('#plate section button').first().click()
            await page.waitForFunction(() => document.querySelectorAll('#plate circle').length === 1)
            await page.keyboard.press('Escape')
            await page.waitForFunction(() => !window.victory.cutOn && !window.victory.paused)
            const report = await page.evaluate(async () => {
              const a = window.victory,
                original = a.w
              const step = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
              a.weather({ ...original, time: 300 })
              await step()
              const night = a.S.disc.value === 0 && a.S.day.value === 0
              a.weather({ ...original, wind: 24, dir: 50 })
              await step()
              const day = a.S.disc.value === 1 && Number.isFinite(a.renderer.toneMappingExposure)
              a.weather(original)
              const cards = [a.ship.card, ...a.ship.weather.cards]
              const aligned = cards.every(
                (c) => Math.abs(Math.sin(c.rotation.y + a.sim.yaw + (13 * Math.PI) / 180)) < 0.02
              )
              a.go('beam')
              await step()
              if (a.fx.powder) throw Error('Smoke allocated at idle')
              const g = a.ship.guns.find((g) => g.side === 1 && g.deck === 'MGD')
              a.fire(g)
              const sparks = a.fx.P.some((q) => q.k === 2 && q.g > 0),
                flash = a.fx.P.some((q) => q.heat > 0 && q.k === 0)
              await step()
              const cloud = a.fx.powder,
                n = cloud?.geometry.instanceCount
              if (!cloud?.visible || !n || n > 8) throw Error('Missing or duplicate powder volumes')
              return { night, day, aligned, sparks, flash }
            })
            assert.deepEqual(report, { night: true, day: true, aligned: true, sparks: true, flash: true })
            await page.evaluate(checkCompassStop, 'steercompass')
            // Use the default station and real pick ray. The grip can be
            // correctly drawn yet unselectable under a relocated beam.
            const start = await page.evaluate(async () => {
              const a = window.victory
              document.activeElement?.blur()
              a.go('helm')
              await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
              return { x: a.fp.p.x, z: a.fp.p.z }
            })
            assert(Math.abs(start.x + 17.05) < 0.02 && Math.abs(start.z - 1.33) < 0.02)
            await page.keyboard.press('e')
            assert(await page.evaluate(() => window.victory.fp.helm), 'No wheel pick from the helm station')
            const dir = await page.evaluate(() => (window.victory.sim.wheel > 0.25 ? -1 : 1))
            const key = dir > 0 ? 'd' : 'a'
            const before = await page.evaluate(() => window.victory.ship.parts.wheel.rotation.x)
            await page.keyboard.down(key)
            try {
              await page.waitForFunction(
                ([a, d]) => d * (window.victory.ship.parts.wheel.rotation.x - a) > 0.12,
                [before, dir]
              )
            } finally {
              await page.keyboard.up(key)
            }
            await page.keyboard.press('e')
            assert(!(await page.evaluate(() => window.victory.fp.helm)), 'Cannot release helm')
            assert.deepEqual(await page.evaluate(checkPrinting, 'book'), [19, 20, 59, 60, 89, 90])
            assert.deepEqual(await page.evaluate(checkPrinting, 'voyage'), [51, 52, 53, 54, 55, 56])
          }

          assert.equal(await page.locator('#lens').inputValue(), mode)
          for (const place of ['beam', 'gangway', 'cabin', 'mgd']) {
            await page.evaluate((k) => {
              window.victory.go(k)
            }, place)
            await page.evaluate(
              () =>
                new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
            )
            assert.equal(await page.evaluate(() => window.victory.fp.on), place !== 'beam')
          }
        }
        // Check the assembled model after procedural replacements and before photo capture.
        // Count all pieces of each assembly so a moved seal, lens or backing cannot silently disappear.
        if (!portable) {
          assert.equal(await page.evaluate(checkVessels), 52)
          const cables = await page.evaluate(() =>
            window.victory.ship.body.children
              .filter((o) => o.userData.cableGrid)
              .map((o) => {
                const { n, k } = o.userData.cableGrid
                const count = o.geometry.index.count
                const bounds = o.geometry.boundingBox
                return {
                  joined: bounds.max.x > 25 && bounds.min.y < -1.4,
                  closed:
                    count === 6 * (n * k + k - 2) || count === 3 * Math.ceil(n / 2) * k + 6 * (k / 2 - 2),
                }
              })
          )
          assert.equal(cables.length, 4)
          assert.equal(cables.filter((c) => c.joined).length, 2)
          assert(cables.every((c) => c.closed))
          assert.deepEqual(
            await page.evaluate(() => {
              const { curls, oldBars, coppers } = window.victory.ship.passage.stats
              return { curls, oldBars, coppers }
            }),
            { curls: 37, oldBars: 6, coppers: 6 }
          )
          // Include the port and doorway knees shortened for clearance.
          assert.equal(await page.evaluate(() => window.victory.ship.yard.stats.knees), 196)
          const { faces, batches } = await page.evaluate(() => window.victory.ship.yard.stats.shadowPaths)
          // Nine height bands may each end in one short batch. Prevent
          // both a missing projection and quadratic growth of a single path.
          assert(
            faces >= 45000 && batches >= Math.ceil(faces / 64) && batches <= Math.ceil(faces / 64) + 8,
            'Project the cabin furniture in bounded groups of complete triangles'
          )
          assert.deepEqual(
            await page.evaluate(() => {
              const { canopies, headers, entryCuts } = window.victory.ship.measured.exterior.broadside
              return [canopies, headers, entryCuts]
            }),
            [2, 4, [16, 16]],
            'Both entry ports clear the original headers and hull moulding'
          )
          const fit = await page.evaluate(() => {
            const { pillars, openGrilles, coats, buttons, grates, coamingsRemoved, cabinFit } =
              window.victory.ship.measured
            return { pillars, openGrilles, coats, buttons, grates: grates.length, coamingsRemoved, cabinFit }
          })
          assert.deepEqual(fit, {
            pillars: 48,
            openGrilles: 8,
            coats: 19,
            buttons: 342 - 2 * (await page.evaluate(() => window.victory.ship.measured.marineCoats)),
            grates: 7,
            coamingsRemoved: 7,
            cabinFit: { frame: 3, telescope: 6, letters: 4, table: 3, cutlery: 50 },
          })
        }
        const routes = await page.evaluate(crossings, portable)
        await checkBraces(page)
        await checkBow(page)
        if (!portable) {
          await checkHeads(page, routes.roundhouses)
          await checkHelm(page)
          await checkPlanking(page)
          await page.evaluate(inspectBilge)
        }
        // Exercise a complete round trip on each renderer's own loaded
        // collision data, independently of the menu's camera teleports.
        const traversed = await page.evaluate(() => {
          const { stairs, walker } = window.aboard?.game ?? window.victory
          const link = stairs.links.find((l) => l.a.deck === 'LGD' && l.b.deck === 'MGD')
          if (!link) return false
          const start = { ...walker.p },
            eye = walker.eye
          try {
            for (const down of [false, true]) {
              const from = down ? link.b : link.a,
                to = down ? link.a : link.b
              Object.assign(walker.p, from)
              const trip = stairs.begin(walker.p, { link, down, to })
              if (!trip) return false
              for (let i = 0; i < 240 && !stairs.step(trip, 1 / 60, 0); i++) {}
              if (Math.hypot(walker.p.x - to.x, walker.p.y - to.y, walker.p.z - to.z) > 0.001) return false
            }
            return true
          } finally {
            Object.assign(walker.p, start)
            walker.eye = eye
          }
        })
        assert(traversed, 'Gun deck stair return')
        const stayed = await page.evaluate(async () => {
          const w = (window.aboard?.game ?? window.victory).walker
          const start = { ...w.p }
          w.p.z = 30
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const valid = w.outside() && w.p.z === 30
          Object.assign(w.p, start)
          return valid
        })
        assert(stayed, 'Unexpected automatic teleport')
        const toggle = portable ? '#mobileFilter' : '#filter'
        if (portable && !(await page.locator(toggle).isVisible())) await page.locator('#systems').click()
        await page.locator(toggle).click()
        assert.equal(await page.locator(toggle).getAttribute('aria-pressed'), 'false')
        await page.locator(toggle).click()
        const rescue = portable ? '#mobileRescue' : '#rescue'
        const before = await page.evaluate(() => {
          const w = (window.aboard?.game ?? window.victory).walker
          return { ...w.p }
        })
        await page.locator(rescue).click()
        const safe = await page.evaluate((start) => {
          const w = (window.aboard?.game ?? window.victory).walker
          const { x, y, z } = w.p
          return (
            w.free(x, y, z, 1.34) &&
            Math.hypot(x - start.x, z - start.z) > 0.05 &&
            Math.abs(y - start.y) < 0.5
          )
        }, before)
        assert(safe, 'Rescue did not move to nearby walkable ground')
        if (portable) {
          await page.locator('#systems').click()
          await page.locator('#photoOpen').click()
        } else await page.keyboard.press('k')
        const panel = page.locator('#photo')
        await panel.waitFor()
        assert.equal(await panel.locator('[name=samples] option').count(), 2)
        await panel.locator('[name=edge]').selectOption(portable ? '1024' : '1920')
        const frozen = await page.evaluate(() => window.aboard?.game.sim.t ?? window.victory.sim.t)
        await page.locator('#exportPhoto').click()
        // Multi-sample PNG export on software GPUs can exceed the normal UI timeout.
        await page.locator('#photoDownload').waitFor({ timeout: process.env.CI ? 480000 : 120000 })
        const result = await page.evaluate(async () => {
          const blob = await (await fetch(document.querySelector('#photoDownload').href)).blob()
          const bitmap = await createImageBitmap(blob)
          const edge = Math.max(bitmap.width, bitmap.height)
          bitmap.close()
          return [blob.type, edge, window.aboard?.game.sim.t ?? window.victory.sim.t]
        })
        assert.deepEqual(result, ['image/png', portable ? 1024 : 1920, frozen])
        await page.locator('#leavePhoto').click()
        await page.waitForFunction((t) => (window.aboard?.game.sim.t ?? window.victory.sim.t) > t, frozen)
      }
      assert.equal(hulls, portable || mode === 'model' ? 0 : 1, 'Unexpected desktop hull transfers')
      assert.deepEqual(errors, [])
      console.log('Browser passed', mode)
    } catch (e) {
      const startup = await page
        .evaluate(() => {
          const s = window.aboard?.sound ?? window.victory?.snd
          return {
            audio: s?.ctx?.state,
            wind: s?.L?.wind?.g?.gain?.value,
            report: Boolean(s?.report),
            hull: Boolean(s?.L?.hull),
            triangles: window.aboard?.frameStats?.triangles,
            photo: document.querySelector('#photo [role=status]')?.textContent,
          }
        })
        .catch(() => null)
      console.error(
        mode,
        startup,
        errors,
        await page
          .locator('#loadmsg')
          .textContent()
          .catch(() => null)
      )
      throw e
    } finally {
      await page.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
