import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright-core'

// Runs in a private browser page. Work in ship coordinates, ignoring camera culling.
function inspect({ mode, fixture, mm, min }) {
  const meshes = [],
    hits = []
  let triangles = 0
  function add(name, p, index) {
    meshes.push({ name, p, index })
    triangles += (index?.length ?? p.length / 3) / 3
  }
  if (fixture) {
    add('wall', [0, 0, 0, 1, 0, 0, 0, 1, 0])
    const [x, z] = fixture
    add('rail', [x, 0, z, x + 1, 0, z, x, 1, z])
  } else {
    const app = mode === 'standard' ? window.victory : window.aboard
    app.renderer.setAnimationLoop(null)
    const root = app.ship?.root ?? app.scene
    if (app.ship) {
      // Force near sector indices even when the initial camera is at sea.
      const cam = app.camera.clone()
      cam.fov = 0.001
      cam.updateProjectionMatrix()
      app.ship.passage.visibility(cam, root.position.clone().set(0, 0, 0), true, () => false)
    }
    root.updateWorldMatrix(true, true)
    const inverse = root.matrixWorld.clone().invert(),
      v = root.position.clone()
    const labels = new Map(Object.entries(app.ship?.materials ?? {}).map(([k, m]) => [m, k]))
    const cache = new Map()
    root.traverse((o) => {
      if (
        !o.isMesh ||
        !o.layers.mask ||
        o.userData.drawOnly ||
        o.name === 'Ordnance shadows' ||
        o.parent?.name.includes('studding sail') ||
        o.name.includes('studding sail') ||
        o.material?.transparent ||
        ['Visibility bounds', 'Sun proxy'].includes(o.name)
      )
        return
      const g = o.geometry,
        a = g.attributes.position
      if (!a || g.isInstancedBufferGeometry || o.material?.colorWrite === false) return
      if (mode === 'aboard' && !(a.array instanceof Int16Array)) return // exclude sky and ocean
      const local = inverse.clone().multiply(o.matrixWorld)
      const scale = a.array instanceof Int16Array && mode === 'aboard' ? 1 / 450 : 1
      const name =
        [o.parent?.name, o.name, labels.get(o.material) ?? o.material?.name].filter(Boolean).join('/') ||
        'mesh ' + meshes.length
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        const mat = local.clone()
        if (o.isInstancedMesh) {
          o.getMatrixAt(k, mat)
          mat.premultiply(local)
        }
        let entry = cache.get(a)
        if (!entry || !entry.mat.equals(mat)) {
          const p = new Float32Array(a.count * 3)
          for (let i = 0; i < a.count; i++)
            v.fromBufferAttribute(a, i)
              .multiplyScalar(scale)
              .applyMatrix4(mat)
              .toArray(p, i * 3)
          entry = { mat, p }
          cache.set(a, entry)
        }
        add(name + (o.isInstancedMesh ? ' #' + k : ''), entry.p, g.index?.array)
      }
    })
  }

  // Index by dominant normal, winding and 1 m cells. Compare the actual
  // planes before clipping triangles. Meeting at an edge is not an overlap.
  if (!fixture) console.log('Depth scan', triangles, meshes.length)
  const cells = new Map(),
    eps = mm / 1000
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  let candidates = 0
  for (const [id, { p, index }] of meshes.entries()) {
    for (let j = 0; j < (index?.length ?? p.length / 3); j += 3) {
      const a = 3 * (index ? index[j] : j),
        b = 3 * (index ? index[j + 1] : j + 1),
        c = 3 * (index ? index[j + 2] : j + 2)
      const x = p[b] - p[a],
        y = p[b + 1] - p[a + 1],
        z = p[b + 2] - p[a + 2],
        u = p[c] - p[a],
        v = p[c + 1] - p[a + 1],
        w = p[c + 2] - p[a + 2]
      const i = y * w - z * v,
        k = z * u - x * w,
        l = x * v - y * u,
        len = Math.sqrt(i * i + k * k + l * l)
      if (!(len >= 2 * min && len < 10000)) continue
      candidates++
      const axis =
        Math.abs(i) > Math.abs(k) ? (Math.abs(i) > Math.abs(l) ? 0 : 2) : Math.abs(k) > Math.abs(l) ? 1 : 2
      const n = [i / len, k / len, l / len],
        A = (axis + 1) % 3,
        B = (axis + 2) % 3
      const sign = Math.sign(n[axis])
      const points = [a, b, c].map((t) => [p[t], p[t + 1], p[t + 2]])
      const plane = dot(n, points[0])
      const lo = [0, 1, 2].map((q) => Math.min(p[a + q], p[b + q], p[c + q]))
      const hi = [0, 1, 2].map((q) => Math.max(p[a + q], p[b + q], p[c + q]))
      if (lo.some((x) => x < -100) || hi.some((x) => x > 100)) continue
      const t = { lo, hi, n, plane, points, id, j }
      const seen = new Set()
      for (let m = Math.floor(lo[0] - eps); m <= hi[0] + eps; m++)
        for (let o = Math.floor(lo[1] - eps); o <= hi[1] + eps; o++)
          for (let r = Math.floor(lo[2] - eps); r <= hi[2] + eps; r++) {
            const key = ((m * 256 + o) * 256 + r) * 8 + axis * 2 + (sign > 0)
            if (!cells.has(key)) cells.set(key, [])
            const list = cells.get(key)
            for (const f of list) {
              if (
                lo[A] >= f.hi[A] ||
                hi[A] <= f.lo[A] ||
                lo[B] >= f.hi[B] ||
                hi[B] <= f.lo[B] ||
                lo[axis] > f.hi[axis] + eps ||
                hi[axis] < f.lo[axis] - eps ||
                dot(n, f.n) < 0.999999 ||
                seen.has(f)
              )
                continue
              seen.add(f)
              let gap = 0
              for (let h = 0; h < 3; h++)
                gap = Math.max(
                  gap,
                  Math.abs(dot(n, f.points[h]) - plane),
                  Math.abs(dot(f.n, points[h]) - f.plane)
                )
              if (gap > eps) continue
              let poly = points
              for (let edge = 0; edge < 3 && poly.length; edge++) {
                const d = f.points[edge],
                  e = f.points[(edge + 1) % 3]
                const side = (q) => sign * ((e[A] - d[A]) * (q[B] - d[B]) - (e[B] - d[B]) * (q[A] - d[A]))
                const out = []
                for (const [h, q] of poly.entries()) {
                  const next = poly[(h + 1) % poly.length],
                    s = side(q),
                    r = side(next)
                  if (s >= 0) out.push(q)
                  if (s >= 0 !== r >= 0) out.push(q.map((val, g) => val + ((next[g] - val) * s) / (s - r)))
                }
                poly = out
              }
              let area = 0
              for (const [h, q] of poly.entries()) {
                const next = poly[(h + 1) % poly.length]
                area += q[A] * next[B] - q[B] * next[A]
              }
              area = Math.abs(area / n[axis]) / 2
              if (area < min) continue
              const centre = n.map((_, q) => poly.reduce((acc, p) => acc + p[q], 0) / poly.length)
              hits.push({
                m2: +area.toFixed(7),
                gapMM: +(gap * 1000).toFixed(5),
                centre: centre.map((x) => +x.toFixed(4)),
                normal: n.map((x) => +x.toFixed(3)),
                parts: [f, t].map((h) => ({
                  mesh: meshes[h.id].name,
                  id: h.id,
                  triangle: h.j / 3,
                  lo: h.lo.map((x) => +x.toFixed(4)),
                  hi: h.hi.map((x) => +x.toFixed(4)),
                })),
              })
            }
            list.push(t)
          }
    }
  }
  if (!fixture) {
    console.log('Depth hits', hits.length)
    window.depthReport = {
      stats: { triangles, candidates, meshes: meshes.length, mm, min, pairs: hits.length },
      hits: hits.sort((a, b) => b.m2 - a.m2),
    }
    return
  }
  return { triangles, candidates, meshes: meshes.length, mm, min, hits: hits.sort((a, b) => b.m2 - a.m2) }
}
const test = { mm: 0.1, min: 0.0001 }
for (const [x, z, count] of [
  [0, 0, 1],
  [0.5, 0.00005, 1],
  [1, 0, 0],
  [0.4, 0.001, 0],
]) {
  const { hits } = inspect({ ...test, fixture: [x, z] })
  assert.equal(hits.length, count)
  if (count) assert.equal(hits[0].m2, (1 - x) ** 2 / 2)
}
const [, , mode = 'test', out, mm = '.1', min = '.001'] = process.argv
if (mode === 'test') console.log('Depth fixtures passed')
else {
  assert(
    ['standard', 'aboard'].includes(mode) && out && +mm > 0 && +mm < 10 && +min > 0,
    'Usage: node qa/depth.mjs standard|aboard NEW.json [max_gap_mm] [min_overlap_m2]'
  )
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  let browser
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--disable-background-networking'],
    })
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
    page.on('console', (msg) => {
      if (msg.text().startsWith('Depth ')) console.log(msg.text())
    })
    page.on('pageerror', (e) => console.error(e.message.slice(0, 200)))
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?render=' + mode)
    await page.locator('#go').waitFor({ timeout: 150000 })

    await page.evaluate(inspect, { mode, mm: +mm, min: +min })
    const result = await page.evaluate(() => window.depthReport.stats)
    result.hits = []
    for (let i = 0; i < result.pairs; i += 1000)
      result.hits.push(...(await page.evaluate((i) => window.depthReport.hits.slice(i, i + 1000), i)))
    assert(result.triangles > 10000)
    await writeFile(out, JSON.stringify(result), { flag: 'wx' })
    console.log(
      mode,
      result.triangles,
      'triangles',
      result.hits.length,
      'coplanar triangle pairs (including occluded faces)'
    )
  } finally {
    await browser?.close()
    await server.close()
  }
}
