import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
async function sightlines(mode) {
  const app = window.victory ?? window.aboard,
    root = app.ship?.root ?? app.scene
  app.renderer.setAnimationLoop(null)
  if (app.ship) {
    const cam = app.camera.clone()
    cam.fov = 0.001
    cam.updateProjectionMatrix()
    app.ship.passage.visibility(cam, root.position.clone().set(0, 0, 0), true, () => false)
  }
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert(),
    v = () => root.position.clone().set(0, 0, 0)
  const tests = []
  for (const name of app.ship ? ['Gallery lights', 'Cabin lights'] : ['Walk lights']) {
    const o = root.getObjectByName(name)
    if (!o?.visible || !o.material.transparent || o.material.depthWrite)
      throw Error('Missing transparent ' + name)
    const p = o.geometry.attributes.position
    for (let i = 0; i < p.count; i += 6) {
      const [a, b, c, d] = [0, 1, 2, 5].map((k) => v().fromBufferAttribute(p, i + k))
      const pos = a.clone().lerp(c, 0.5),
        { x, y, z } = pos
      // The portable bake folds the galley screen into Walk lights.
      const area =
        Math.abs(x - 15.78) < 0.03 && Math.abs(y - 5.092) < 0.03 && Math.abs(z) < 0.03
          ? 'galley'
          : x < -27
            ? Math.abs(z) > 5.6
              ? 'return'
              : 'stern'
            : x > 25
              ? 'bow'
              : x > -18 || (Math.abs(x + 20.22) < 0.02 && Math.abs(z) < 1 && y > 9)
                ? 'helm'
                : y > 11
                  ? 'skylight'
                  : 'partition'
      const axis = area === 'return' ? 2 : area === 'skylight' ? 1 : 0
      const sign = area === 'return' ? -Math.sign(z) : area === 'stern' ? 1 : -1
      const depth = {
        galley: 0.195,
        helm: 0.195,
        bow: 0.2,
        skylight: 1.12,
        stern: 0.32,
        return: 0.36,
        partition: 0.055,
      }[area]
      const grid = (n) => Array.from({ length: n }, (_, k) => (k + 0.5) / n)
      const samples = []
      for (const u of grid(area === 'partition' ? 4 : 3))
        for (const j of grid(
          area === 'galley' ||
            area === 'helm' ||
            area === 'bow' ||
            area === 'skylight' ||
            (area === 'partition' && Math.abs(z) > 4.7)
            ? 3
            : 4
        )) {
          const point = a.clone().lerp(b, j).lerp(d.clone().lerp(c, j), u)
          if (area === 'skylight') point.x += 0.154
          samples.push(point.toArray())
        }
      // An overzealous shell cut can pass all the clear sightlines by
      // removing the glazing bars too. Probe each bar away from its joints.
      if (area === 'return') {
        for (const [u, j] of [
          [1 / 3, 0.375],
          [2 / 3, 0.625],
          [0.5, 0.25],
          [0.5, 0.5],
          [0.5, 0.75],
        ]) {
          samples.push(a.clone().lerp(b, j).lerp(d.clone().lerp(c, j), u).toArray())
        }
      }
      // Check past the glazing bead. The outboard panes meet another
      // curved lining up to 680 mm inboard of the outer face.
      const corner = area === 'stern' && Math.abs(z) > 4.2 && y > 8
      tests.push({ area, axis, sign, depth: corner ? 0.86 : depth, center: pos.toArray(), samples, hits: [] })
    }
  }
  // These open grilles have no glass mesh to discover. Probe each gap
  // through the full thickness of both the frame and the cubicle wall.
  for (const sign of [-1, 1])
    for (let bay = 0; bay < 4; bay++) {
      const x = -19.875 + bay * 2.1
      const z = sign * 2.54
      const y = -1.75 + 0.16 * (1 - (z / 7.5) ** 2) + 1.39
      const samples = []
      for (let gap = -2.5; gap <= 2.5; gap++)
        for (const offset of [-0.112, 0.112]) samples.push([x + gap * 0.067, y + offset, z - sign * 0.065])
      samples.push([x, y, z - sign * 0.065]) // solid centre bar
      tests.push({ area: 'cockpit', axis: 2, sign, depth: 0.205, center: [x, y, z], samples, hits: [] })
    }
  // An open entry port needs headroom through the whole hull. Include
  // the height of the long external moulding as well as eye level.
  for (const sign of [-1, 1]) {
    const z = sign * 6.65
    const samples = []
    for (const y of [3.25, 3.86, 4.44, 4.57])
      for (const x of [2.58, 2.79, 3, 3.21, 3.42]) samples.push([x, y, z])
    // Both jambs must be detected in the next spatial cell.
    samples.push([2.34, 4.43, z], [3.66, 4.43, z])
    tests.push({ area: 'entry', axis: 2, sign, depth: 1.53, center: [3, 4, z], samples, hits: [] })
    // Above the interior beam the reveal continues out to the carved arch.
    const high = [2.58, 2.79, 3, 3.21, 3.42].map((x) => [x, 4.71, sign * 6.85])
    tests.push({
      area: 'reveal',
      axis: 2,
      sign,
      depth: 1.33,
      center: [3, 4.71, sign * 6.85],
      samples: high,
      hits: [],
    })
  }
  const labels = new Map(Object.entries(app.ship?.materials ?? {}).map(([k, m]) => [m, k]))
  // Bound the broad phase with the actual probe cells. Hard-coded
  // upper-deck limits would skip the lower grilles and entrances.
  const byX = new Map()
  const bins = new Map()
  const id = (x, y, z) => x * 10000 + y * 100 + z
  for (const test of tests)
    for (const [i, p] of test.samples.entries()) {
      const { axis: k, sign, depth } = test,
        u = (k + 1) % 3,
        w = (k + 2) % 3
      // Roundhouse panes face radially. Shear into that ray's frame.
      const slope =
        test.area === 'bow'
          ? (test.center[2] - Math.sign(test.center[2]) * 3.15) / (test.center[0] - 25.75)
          : 0
      const end = p[k] + depth * sign,
        start = p[k] - 0.05 * sign
      const lo = Math.min(start, end),
        hi = Math.max(start, end)
      for (let j = Math.floor(lo); j <= hi; j++) {
        const cell = p.map(Math.floor)
        cell[k] = j

        for (
          let r = Math.floor(Math.min(p[2] + slope * (start - p[k]), p[2] + slope * (end - p[k])));
          r <= Math.floor(Math.max(p[2] + slope * (start - p[k]), p[2] + slope * (end - p[k])));
          r++
        ) {
          // Only the bow probes shear the transverse coordinate. Preserve
          // each traversed Z cell when the ray itself runs athwartships.
          if (slope) cell[2] = r
          const range = byX.get(cell[0]) ?? [Infinity, -Infinity]
          range[0] = Math.min(range[0], cell[1])
          range[1] = Math.max(range[1], cell[1])
          byX.set(cell[0], range)
          const key = id(...cell)
          if (!bins.has(key)) bins.set(key, [])
          bins.get(key).push({ p, i, k, u, w, lo, hi, test, slope })
        }
      }
    }
  // A segment crossing is independent of winding and viewing direction.
  // Reconstruct positions in metres before testing packed mobile geometry.
  const cache = new Map()
  root.traverse((o) => {
    if (
      !o.isMesh ||
      !o.layers.mask ||
      o.userData.drawOnly ||
      ['Visibility bounds', 'Sun proxy'].includes(o.name) ||
      o.material?.transparent ||
      o.material?.colorWrite === false ||
      o.geometry.isInstancedBufferGeometry ||
      o.isInstancedMesh ||
      labels.get(o.material) === 'pane'
    )
      return
    const g = o.geometry,
      p = g.attributes.position
    if (!p || (mode === 'aboard' && !(p.array instanceof Int16Array))) return
    const mat = inv.clone().multiply(o.matrixWorld)
    if (mode === 'aboard') mat.scale(v().setScalar(1 / 450))
    let entry = cache.get(p)
    if (!entry || !entry.mat.equals(mat)) {
      const coord = new Float32Array(p.count * 3),
        vv = v()
      for (let j = 0; j < p.count; j++)
        vv.fromBufferAttribute(p, j)
          .applyMatrix4(mat)
          .toArray(coord, j * 3)
      entry = { coord, mat }
      cache.set(p, entry)
    }
    const q = entry.coord,
      idx = g.index?.array
    const name = (o.name || o.parent.name || 'batch') + '/' + (labels.get(o.material) ?? '')
    for (let j = 0; j < (idx?.length ?? p.count); j += 3) {
      const a = 3 * (idx ? idx[j] : j),
        b = 3 * (idx ? idx[j + 1] : j + 1),
        c = 3 * (idx ? idx[j + 2] : j + 2)
      const x0 = Math.floor(Math.min(q[a], q[b], q[c])),
        x1 = Math.floor(Math.max(q[a], q[b], q[c]))
      const range = x0 === x1 ? byX.get(x0) : null
      if (x0 === x1 && !range) continue
      const y0 = Math.floor(Math.min(q[a + 1], q[b + 1], q[c + 1])),
        y1 = Math.floor(Math.max(q[a + 1], q[b + 1], q[c + 1]))
      if (range && (y1 < range[0] || y0 > range[1])) continue
      const z0 = Math.floor(Math.min(q[a + 2], q[b + 2], q[c + 2])),
        z1 = Math.floor(Math.max(q[a + 2], q[b + 2], q[c + 2]))
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++)
          for (let z = z0; z <= z1; z++) {
            const bin = bins.get(id(x, y, z))
            if (!bin) continue
            for (const { p: point, k, u, w, lo, hi, test, i, slope } of bin) {
              const U = q[b + u] - q[a + u],
                W = q[b + w] - q[a + w] - slope * (q[b + k] - q[a + k]),
                R = q[c + u] - q[a + u],
                S = q[c + w] - q[a + w] - slope * (q[c + k] - q[a + k])
              const det = U * S - W * R
              if (Math.abs(det) < 1e-10) continue
              const m = point[u] - q[a + u],
                n = point[w] - q[a + w] - slope * (point[k] - q[a + k]),
                s = (m * S - n * R) / det,
                t = (n * U - m * W) / det
              if (s < 0 || t < 0 || s + t > 1) continue
              const val = q[a + k] * (1 - s - t) + s * q[b + k] + t * q[c + k]
              if (slope && Math.floor(point[w] + slope * (val - point[k])) !== z) continue
              if (val >= lo && val <= hi && Math.floor(val) === [x, y, z][k])
                test.hits.push([i, name, +(val - point[k]).toFixed(4)])
            }
          }
    }
  })
  for (const test of tests) {
    if (test.area === 'cockpit' || test.area === 'entry') {
      const door = test.area === 'entry'
      const clear = door ? 20 : 12
      const found = new Set(
        test.hits
          .filter(([i, , depth]) => i >= clear && (door ? Math.abs(depth) > 0.65 : Math.abs(depth) < 0.04))
          .map(([i]) => i)
      )
      test.hits = test.hits.filter(([i]) => i < clear)
      for (let i = clear; i < test.samples.length; i++)
        if (!found.has(i)) test.hits.push([i, door ? 'missing jamb' : 'missing grille bar'])
      continue
    }
    if (test.area !== 'return') continue
    if (test.samples.length !== 17) throw Error('Expected 12 clear lights and five bar samples')
    const found = new Set(
      test.hits.filter(([i, , depth]) => i >= 12 && Math.abs(depth) < 0.065).map(([i]) => i)
    )
    test.hits = test.hits.filter(([i]) => i < 12)
    for (let i = 12; i < 17; i++) if (!found.has(i)) test.hits.push([i, 'missing glazing bar'])
  }
  return tests
}

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--disable-background-networking'],
  })
  const page = await browser.newPage({ viewport: { width: 720, height: 405 } })
  page.setDefaultTimeout(120000)
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  // Observe the last stage before the device, after gain and compression.
  await page.addInitScript(() => {
    const original = AudioContext.prototype.createDynamicsCompressor
    AudioContext.prototype.createDynamicsCompressor = function () {
      const c = original.call(this)
      window.meter = this.createAnalyser()
      window.meter.fftSize = 8192
      c.connect(window.meter)
      return c
    }
  })
  for (const mode of ['aboard', 'standard']) {
    await page.goto(url + '?render=' + mode)
    await page.locator('#go').click()
    await page.waitForFunction(() => window.meter?.context.currentTime > 3)
    const readings = {}
    for (const key of ['gangway', 'port', 'qd', 'cabin']) {
      readings[key] = await page.evaluate(async (key) => {
        const app = window.victory ?? window.aboard
        if (key === 'port') {
          const w = (app.game ?? app).walker
          w.put(3, w.p.y, -11.4)
        } else if (app.nav) app.nav.visit(key === 'qd' ? 'QD' : key)
        else app.go(key)
        const s = app.snd ?? app.sound
        const wait = (n) => new Promise((r) => setTimeout(r, n))
        await wait(2600)
        const levels = [],
          x = new Float32Array(8192)
        for (let i = 0; i < 18; i++) {
          await wait(125)
          window.meter.getFloatTimeDomainData(x)
          levels.push(Math.round(10 * Math.log10(1e-12 + x.reduce((v, q) => v + q * q, 0) / x.length)))
        }
        levels.sort((a, b) => a - b)
        const z = (app.game ?? app).walker.p.z
        return {
          median: levels[9],
          quiet: levels[1],
          wind: s.L.wind.g.gain.value,
          wash: s.L.wash.g.gain.value,
          z,
        }
      }, key)
    }
    console.table(readings)
    for (const key of ['gangway', 'port']) {
      const r = readings[key]
      assert(r.z * (key === 'port' ? -1 : 1) > 10, 'Listener off gangway')
      assert(
        r.quiet > -42 &&
          r.median > readings.cabin.median + 5 &&
          r.wind > readings.cabin.wind * 3 &&
          r.wash > readings.cabin.wash,
        mode + ' sheltered ' + key
      )
    }
    assert(readings.qd.median > -43, 'Quarterdeck too quiet')
    // The spawn camera otherwise exercises only one index stream per cell.
    for (const tier of mode === 'aboard' ? ['full', 'low'] : ['desktop']) {
      if (mode === 'aboard')
        await page.evaluate((key) => {
          const app = window.aboard
          app.renderer.setAnimationLoop(null)
          for (const cell of app.game.cells) if (cell.type === 'cell') cell.mesh.geometry.index = cell[key]
        }, tier)
      const results = await page.evaluate(sightlines, mode)
      for (const [area, count] of Object.entries({
        stern: 27,
        return: 18,
        helm: 10,
        galley: mode === 'aboard' ? 1 : 0,
        bow: 6,
        skylight: 2,
        partition: 12,
        cockpit: 8,
        entry: 2,
        reveal: 2,
      }))
        assert.equal(results.filter((t) => t.area === area).length, count, area)
      const failures = results.filter((t) => t.hits.length)
      console.log(
        mode,
        tier,
        results.length,
        'lights',
        results.reduce((n, t) => n + t.samples.length, 0),
        'segments',
        failures.length,
        'blocked'
      )
      assert.deepEqual(failures, [])
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
