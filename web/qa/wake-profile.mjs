// Measure the stern wake against the sea beside it on fixed scenes, and save the views it is judged from.
// Run from web with a fresh output folder outside the checkout.
// node qa/wake-profile.mjs <folder> [scene ...]
//
// Scenes: calm-4.5, calm-6.5 and calm-9 hold that speed in knots through a
// light air with almost no sea. sail-19 sails freely in 19 kn of wind. With
// no scene named, all four run.
//
// From a camera 420 m overhead, at stations astern of the sternpost, it reports:
//   width   metres about the centreline at half the band's brightness above the sea, or 0 if under 15% above
//   white   share of the middle beam at least six times as bright as the sea
//   lane    mean brightness of that strip over the sea's
//   peak    brightest point in that strip over the sea's
// and checks them against targets set before the wake was built. They come
// from Reed and Milgram (2002), who put white water within two to three
// lengths of a ship and a smooth lane beyond whose width grows as the fifth
// root of distance, and from aerial film of square riggers under sail. The
// numeric bounds are this project's reading of those, not measurements.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'
const out = process.argv[2]
assert(out && !out.startsWith('--'), 'Provide a new capture folder')
const scenes = process.argv.length > 3 ? process.argv.slice(3) : ['calm-4.5', 'calm-6.5', 'calm-9', 'sail-19']
const LENGTH = 57,
  BEAM = 15.8,
  STERN = -29.5,
  TIME = 90
const views = {
  high: [[-110, 420, 0.05], [-110, 0, 0], 40],
  over: [[-22, 245, 0.05], [-22, 0, 0], 27],
  close: [[-55, 90, 0.05], [-55, 0, 0], 30],
  astern: [[-190, 80, -60], [-10, 0, 0], 35],
  quarter: [[-230, 70, 120], [-30, 0, 0], 35],
  bow: [[35, 60, 55], [0, 0, 0], 35],
  stem: [[50, 45, -18], [5, 0, 4], 40],
  grazing: [[-75, 5, 60], [-75, 0, 0], 50],
}
const save = captureWriter(out)
const server = await createServer({ server: { host: '127.0.0.1', watch: null }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-webgpu', '--disable-background-networking'],
})
const errors = []
// Brightness across the track at each station, read from the page's own canvas.
async function frame(page, name, stations) {
  return page.evaluate(
    async ({ view: [pos, target, fov], stations, STERN }) => {
      const a = window.victory
      a.ctl.maxDistance = 900
      a.ctl.minPolarAngle = 0
      const o = a.ship.root.position.clone()
      o.y = 0
      // The cameras are laid out for a ship heading along +x. Turn them to her course.
      const yaw = a.ship.root.rotation.y
      const turn = ([x, y, z]) => [
        x * Math.cos(yaw) + z * Math.sin(yaw),
        y,
        z * Math.cos(yaw) - x * Math.sin(yaw),
      ]
      a.camera.fov = fov
      a.camera.updateProjectionMatrix()
      a.camera.position.fromArray(turn(pos)).add(o)
      a.ctl.target.fromArray(turn(target)).add(o)
      a.ctl.update()
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
      const gl = a.renderer.domElement
      const image = gl.toDataURL('image/jpeg', 0.93).split(',')[1]
      if (!stations) return { image }
      const canvas = document.createElement('canvas')
      canvas.width = gl.width
      canvas.height = gl.height
      const c = canvas.getContext('2d')
      c.drawImage(gl, 0, 0)
      const px = c.getImageData(0, 0, gl.width, gl.height).data
      const linear = (v) => (v / 255) ** 2.2
      const at = (x, y) => {
        const i = 4 * (Math.round(y) * gl.width + Math.round(x))
        return 0.2126 * linear(px[i]) + 0.7152 * linear(px[i + 1]) + 0.0722 * linear(px[i + 2])
      }
      const p = a.camera.position.clone()
      const rows = stations.map((s) => {
        const row = []
        for (let z = -40; z <= 40; z += 0.5) {
          const cell = []
          for (let dx = -3; dx <= 3; dx += 1) {
            p.fromArray(turn([STERN - s + dx, 0, z])).add(o)
            p.project(a.camera)
            const x = (p.x * 0.5 + 0.5) * gl.width,
              y = (0.5 - p.y * 0.5) * gl.height
            if (x < 0 || y < 0 || x > gl.width - 1 || y > gl.height - 1) continue
            cell.push(at(x, y))
          }
          row.push(cell)
        }
        return row
      })
      const all = []
      for (let i = 0; i < px.length; i += 4 * 7)
        all.push(0.2126 * linear(px[i]) + 0.7152 * linear(px[i + 1]) + 0.0722 * linear(px[i + 2]))
      all.sort((x, y) => x - y)
      return {
        image,
        rows,
        sea: all[all.length >> 1],
        caps: all[Math.floor(all.length * 0.999)],
        knots: a.sim.u / 0.514444,
      }
    },
    { view: views[name], stations, STERN }
  )
}
async function open(scene) {
  const [kind, value] = scene.split('-')
  assert(['calm', 'sail'].includes(kind) && Number(value) > 0, 'Unknown scene ' + scene)
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 400)))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('WGSL')) errors.push(m.text().slice(0, 400))
  })
  page.setDefaultTimeout(180000)
  await page.addInitScript(() => {
    let seed = 7
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?render=standard&qa=capture,pace')
  await page.click('#go')
  await page.evaluate(
    async ({ calm, value, TIME }) => {
      const a = window.victory
      a.weather(
        calm
          ? { wind: 6, dir: 295, swell: 0.15, time: 855, cloud: 0.63 }
          : { wind: value, dir: 295, swell: 0.68, time: 855, cloud: 0.63 }
      )
      if (calm) window.qaPace = value
      a.drift = false
      a.fixed = 0.1
      a.quality(2)
      a.paused = false
      await new Promise((resolve) => {
        function check() {
          if (a.sim.t >= TIME - 1e-6) {
            a.paused = true
            return resolve()
          }
          a.fixed = Math.min(0.1, TIME - a.sim.t)
          requestAnimationFrame(check)
        }
        check()
      })
    },
    { calm: kind === 'calm', value: Number(value), TIME }
  )
  return page
}
const lengths = [0.1, 0.25, 0.5, 1, 2, 3, 3.5]
const stations = lengths.map((l) => l * LENGTH)
const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)
const median = (list) => list.toSorted((a, b) => a - b)[list.length >> 1]
// The run of bright samples that holds the brightest one near the centreline.
const band = (row, sea) => {
  let k = 56
  for (let j = 56; j <= 104; j++) if (row[j] > row[k]) k = j
  if (!(row[k] > sea * 1.15)) return 0
  const level = (row[k] + sea) / 2
  let a = k,
    b = k
  while (row[a - 1] > level) a--
  while (row[b + 1] > level) b++
  return b - a + 1
}
const results = {},
  failed = []
const expect = (scene, ok, text) => {
  console.log(`  ${ok ? 'pass' : 'FAIL'}  ${text}`)
  if (!ok) failed.push(`${scene}: ${text}`)
}
try {
  for (const scene of scenes) {
    const page = await open(scene)
    const lit = await frame(page, 'high', stations)
    save(`${scene}-high.jpg`, Buffer.from(lit.image, 'base64'))
    for (const name of Object.keys(views).slice(1))
      save(`${scene}-${name}.jpg`, Buffer.from((await frame(page, name)).image, 'base64'))
    await page.close()
    assert.deepEqual(errors, [])
    const report = lengths.map((l, i) => {
      const cells = lit.rows[i]
      const off = (k) => Math.abs(k * 0.5 - 40)
      // Sea on both sides of the track at the same station, clear of the wake.
      const sea = median(cells.filter((_, k) => off(k) > 22).flat())
      const row = cells.map(mean)
      const smooth = row.map((_, k) => mean(row.slice(Math.max(0, k - 4), k + 5)))
      const strip = cells.filter((_, k) => off(k) <= BEAM / 2).flat()
      return {
        lengths: l,
        width: +(band(smooth, sea) * 0.5).toFixed(1),
        white: +(strip.filter((v) => v > sea * 6).length / strip.length).toFixed(2),
        lane: +(mean(strip) / sea).toFixed(2),
        peak: +(Math.max(...strip) / sea).toFixed(1),
      }
    })
    const at = (l) => report[lengths.indexOf(l)]
    results[scene] = {
      knots: +lit.knots.toFixed(2),
      whitecaps: +(lit.caps / lit.sea).toFixed(1),
      stations: report,
    }
    console.log(
      `${scene}: ${lit.knots.toFixed(2)} kn, brightest 0.1% of the frame ${results[scene].whitecaps}x the sea`
    )
    console.table(report)
    if (scene.startsWith('calm')) {
      expect(scene, at(3).white <= 0.02 && at(3.5).white <= 0.02, 'no white water at 3 lengths and beyond')
      expect(scene, at(1).lane >= 1.15 && at(1).lane <= 2.5, 'lane at 1 length is 1.15 to 2.5 times the sea')
      expect(scene, at(1).lane >= at(3).lane - 0.05, 'lane fades with distance')
      const w = at(0.5).width
      expect(scene, w >= BEAM * 0.5 && w <= BEAM * 1.6, 'band at half a length is 0.5 to 1.6 beams wide')
      if (at(2).width)
        expect(
          scene,
          at(2).width / w >= 1 && at(2).width / w <= 1.8,
          'band at 2 lengths is 1 to 1.8 times as wide'
        )
    } else
      expect(
        scene,
        Math.max(...report.slice(2).map((r) => r.peak)) <= results[scene].whitecaps * 1.1,
        'wake foam past half a length is no brighter than the whitecaps'
      )
  }
  const stern = (scene) => results[scene] && mean(results[scene].stations.slice(0, 2).map((r) => r.lane))
  if (stern('calm-4.5') && stern('calm-6.5') && stern('calm-9'))
    expect(
      'calm',
      stern('calm-4.5') < stern('calm-6.5') && stern('calm-6.5') < stern('calm-9'),
      'white water at the stern grows with speed'
    )
  save(
    'profile.json',
    JSON.stringify({ time: TIME, viewport: [1280, 720], camera: views.high, results, failed }, null, 2)
  )
  console.log(failed.length ? `${failed.length} target(s) missed` : 'all targets met')
} finally {
  await browser.close()
  await server.close()
}
