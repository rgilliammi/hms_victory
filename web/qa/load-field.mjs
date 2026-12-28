import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Walker } from '../src/walk.js'
import { PerspectiveCamera, Matrix4, Frustum, Vector3 } from 'three/webgpu'
import { casterVolume } from '../src/clusterStream.js'
export function sites(step = 8) {
  const { guns } = JSON.parse(fs.readFileSync(new URL('./measured.json', import.meta.url)))
  const walker = new Walker(
    gunzipSync(fs.readFileSync(new URL('../dist/ship/passages.vox', import.meta.url)))
  )
  walker.guns = guns.map(([name, k, scale, elements, shift]) => ({
    name,
    k,
    base: { scale },
    live: { elements },
    shift,
  }))
  const result = []
  for (const [deck, l] of Object.entries({
    POOP: 9.45,
    QD: 7.25,
    UGD: 5.1,
    MGD: 2.9,
    LGD: 0.62,
    ORL: -1.75,
    HOLD: -6.15,
  })) {
    const grid = new Float32Array(512 * 128).fill(-99)
    const t = Math.max(0, Math.min(1, (l + 2) / 3.2))
    for (let i = 0; i < grid.length; i++) {
      const x = ((i % 512) - 256) / 8,
        z = ((i >> 9) - 64) / 8
      if ((deck === 'POOP' && x > -16.4) || (deck === 'QD' && x > 0.65 && x < 12.35 && Math.abs(z) < 4.55))
        continue
      const y =
        deck === 'HOLD'
          ? l
          : l +
            t * t * (3 - 2 * t) * (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2) +
            0.16 * (1 - (z / 7.5) ** 2)
      const h = walker.stable(x, y, z, 1.34)
      if (h !== null) grid[i] = h
    }
    let largest = []
    const seen = new Uint8Array(grid.length)
    for (let i = 0; i < grid.length; i++)
      if (grid[i] > -90 && !seen[i]) {
        const q = [i]
        seen[i] = 1
        for (const a of q)
          for (const b of [a - 512, a + 512, a - 1, a + 1]) {
            if ((a % 512 === 0 && b === a - 1) || (a % 512 === 511 && b === a + 1)) continue
            if (!seen[b] && Math.abs(grid[a] - grid[b]) < 0.33) {
              seen[b] = 1
              q.push(b)
            }
          }
        if (q.length > largest.length) largest = q
      }
    // Pick the nearest walkable sample to each cell centre, including narrow alleys.
    const tiles = new Map()
    for (const i of largest) {
      const X = i % 512,
        Z = i >> 9,
        x = Math.floor(X / step),
        z = Math.floor(Z / step)
      const d = ((X % step) - step / 2) ** 2 + ((Z % step) - step / 2) ** 2
      const key = x + ',' + z
      if (!tiles.has(key) || tiles.get(key).d > d)
        tiles.set(key, {
          deck,
          d,
          x,
          z,
          eye: [
            (X - 256) / 8,
            grid[i] + Math.min(1.57, walker.roof((X - 256) / 8, grid[i], (Z - 64) / 8) - 0.135),
            (Z - 64) / 8,
          ],
        })
    }
    result.push(...tiles.values())
  }
  return result
}
export function viewAt([x, y, z], yaw, pitch = -0.12) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = Math.sin(pitch),
    v = Math.cos(pitch)
  return [s, 0, c, 0, -c * u, v, s * u, 0, -c * v, -u, s * v, 0, x, y, z, 1]
}
export function estimator(boxes) {
  const camera = new PerspectiveCamera(65, 16 / 9, 0.025, 1000),
    projection = new Matrix4(),
    view = new Frustum(),
    light = new Frustum()
  const banks = [false, true].map((shadow) =>
    Float32Array.from(boxes.filter((b) => !!b[7] === shadow).flatMap((b) => b.slice(0, 7)))
  )
  function count(data, planes) {
    let n = 0
    outer: for (let i = 0; i < data.length; i += 7) {
      const x = data[i],
        y = data[i + 1],
        z = data[i + 2],
        a = data[i + 3],
        b = data[i + 4],
        c = data[i + 5]
      for (let j = 0; j < planes.length; j++) {
        const p = planes[j],
          v = p.normal
        if (
          p.constant +
            v.x * x +
            v.y * y +
            v.z * z +
            Math.abs(v.x) * a +
            Math.abs(v.y) * b +
            Math.abs(v.z) * c <
          0
        )
          continue outer
      }
      n += data[i + 6]
    }
    return n
  }
  return (local, fov, sun) => {
    camera.fov = fov
    camera.updateProjectionMatrix()
    projection.fromArray(local).invert().premultiply(camera.projectionMatrix)
    view.setFromProjectionMatrix(projection)
    casterVolume(light, view, new Vector3(...sun))
    return [count(banks[0], view.planes), count(banks[1], light.planes)]
  }
}
export function fit(rows) {
  const terms = ['camera', 'sun'].map((key, j) => {
    const x = rows.reduce((n, r) => n + r.raw[j], 0) / rows.length,
      y = rows.reduce((n, r) => n + r[key], 0) / rows.length
    const slope =
      rows.reduce((n, r) => n + (r.raw[j] - x) * (r[key] - y), 0) /
      Math.max(
        1,
        rows.reduce((n, r) => n + (r.raw[j] - x) ** 2, 0)
      )
    return [y - slope * x, slope]
  })
  return (raw) => terms.map(([a, b], i) => Math.round(Math.max(0, a + b * raw[i])))
}
export function validate(rows) {
  for (const r of rows) {
    const train = rows.filter((q) => q.family !== r.family)
    if (!train.length) throw Error('Need independent families')
    const [camera, sun] = fit(train)(r.raw)
    r.predicted = camera + sun
    r.expectedCamera = camera
    r.expectedSun = sun
    r.error = r.camera + r.sun - r.predicted
    r.constant = train.reduce((s, v) => s + v.camera + v.sun, 0) / train.length
  }
  const mean = (f) => rows.reduce((n, r) => n + f(r), 0) / rows.length
  const x = mean((r) => r.predicted),
    y = mean((r) => r.camera + r.sun)
  const correlation =
    mean((r) => (r.predicted - x) * (r.camera + r.sun - y)) /
    Math.sqrt(mean((r) => (r.predicted - x) ** 2) * mean((r) => (r.camera + r.sun - y) ** 2))
  const top = (fn) =>
    rows
      .slice()
      .sort((a, b) => fn(b) - fn(a))
      .slice(0, 10)
  const hottest = top((r) => r.camera + r.sun)
  return {
    mae: mean((r) => Math.abs(r.error)),
    baseline: mean((r) => Math.abs(r.camera + r.sun - r.constant)),
    correlation,
    hits: top((r) => r.predicted).filter((r) => hottest.includes(r)).length,
  }
}
