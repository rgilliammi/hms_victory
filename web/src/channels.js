import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
const V = (...v) => new T.Vector3(...v)

// Each exported station consists of six falls, two 16-segment strops and a two-piece chain.
export function channels(F, node, M, add, stats) {
  const rows = [],
    read = (i) => V().fromArray(F, i)
  for (let i = 0; i + 480 <= F.length; i += 12) {
    if (F[i + 10] !== 4 || F[i + 72 + 10] !== 6 || F[i + 22 * 12 + 10] !== 1 || F[i + 39 * 12 + 10] !== 6)
      continue
    const center = (k) => read(i + k * 12).lerp(read(i + (k + 8) * 12), 0.5)
    const lo = center(6),
      hi = center(22),
      r = lo.distanceTo(read(i + 72)),
      s = r / 0.165
    const dir = hi.clone().sub(lo).normalize()
    rows.push({ i, lo, hi, r, s, dir, dx: 0, anchor: hi.clone().addScaledVector(dir, s * 0.17) })
    i += 39 * 12
  }
  stats.stations = rows.length
  if (!rows.length) return
  // Run-out clearance for the forecastle and quarterdeck batteries. These are
  // paired shifts in metres by original channel X, including the adjoining
  // stations needed to keep the upper strops apart. The bolts stay on the hull.
  const fairlead = new Map([
    [18.68, 0.065],
    [17.88, -0.3],
    [17.36, -0.3],
    [15.94, 0.105],
    [15.48, 0.105],
    [14.67, 0.345],
    [-5.48, 0.358],
    [-7.87, 0.112],
    [-8.07, 0.112],
    [-8.93, 0.29],
    [-19.4, -0.09],
  ])
  for (const a of rows) a.dx = fairlead.get(Math.round(a.lo.x * 100) / 100) ?? 0
  // Spread compressed neighbours along the channel, leaving the chainplate bolts in the hull.
  for (let pass = 0; pass < 6; pass++)
    for (const a of rows)
      for (const b of rows) {
        if (a.lo.z * b.lo.z < 0 || b.lo.x <= a.lo.x || b.lo.x - a.lo.x > 1) continue
        const gap = Math.min(b.lo.x - a.lo.x, b.hi.x - a.hi.x) + b.dx - a.dx
        const missing = a.r + b.r + 0.088 - gap
        if (missing > 0) {
          a.dx -= missing * 0.5
          b.dx += missing * 0.5
        }
      }
  const moved = rows.filter((a) => Math.abs(a.dx) > 0.0001)
  stats.shifted = moved.length
  const shapes = new Map()
  for (const a of rows) {
    const { lo, hi, dir, r, s, dx, i } = a
    const X = V(1, 0, 0).addScaledVector(dir, -dir.x).normalize(),
      N = X.clone().cross(dir)
    const key = s.toFixed(2)
    if (!shapes.has(key)) {
      const outline = new T.Shape()
      outline.absarc(0, 0, 0.143 * s, 0, Math.PI * 2, false)
      for (const t of [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6]) {
        const hole = new T.Path()
        hole.absarc(0.07 * s * Math.cos(t), 0.07 * s * Math.sin(t), 0.034 * s, 0, Math.PI * 2, true)
        outline.holes.push(hole)
      }
      shapes.set(
        key,
        new T.ExtrudeGeometry(outline, {
          depth: 0.1 * s,
          bevelSize: 0.009 * s,
          bevelThickness: 0.014 * s,
          bevelSegments: 2,
          curveSegments: 12,
        }).translate(0, 0, -0.05 * s)
      )
    }
    const rotation = new T.Matrix4().makeBasis(X, dir, N)
    for (const p of [lo, hi]) {
      const at = p.clone().add(V(dx, 0, 0))
      add(
        shapes
          .get(key)
          .clone()
          .applyMatrix4(rotation)
          .translate(...at.toArray()),
        [0.036, 0.023, 0.015],
        'wood'
      )
      for (const side of [-1, 1]) {
        const lip = new T.TorusGeometry(0.126 * s, 0.0045 * s, 6, 36).translate(0, 0, side * 0.064 * s)
        add(lip.applyMatrix4(rotation).translate(...at.toArray()), [0.099, 0.063, 0.033], 'wood')
      }
    }
    for (let j = 0; j < 40; j++) {
      F[i + 12 * j] += dx
      if (j < 39) F[i + 12 * j + 4] += dx
    }
    // Route the six falls through the three bores, turning over the outside faces.
    for (let j = 0; j < 6; j++) {
      const t = Math.PI / 2 + (Math.floor(j / 2) * 2 * Math.PI) / 3
      const off = X.clone()
        .multiplyScalar(0.07 * s * Math.cos(t))
        .addScaledVector(dir, 0.07 * s * Math.sin(t))
      for (const [p, k] of [
        [lo, 0],
        [hi, 4],
      ]) {
        const end = p
          .clone()
          .add(off)
          .addScaledVector(N, (j % 2 ? -0.065 : 0.065) * s)
        end.x += dx
        end.toArray(F, i + j * 12 + k)
      }
    }
    for (let j = 0; j < 3; j++) {
      const id = i + j * 24
      for (const k of [0, 4]) {
        const from = read(id + k),
          to = read(id + k + 12)
        const c = new T.CatmullRomCurve3([
          from,
          from
            .clone()
            .lerp(to, 0.5)
            .addScaledVector(dir, k ? 0.016 : -0.016),
          to,
        ])
        add(new T.TubeGeometry(c, 6, 0.016, 7), [0.27, 0.188, 0.106], 'cloth')
      }
    }
  }
  // Each chain is forged iron: long links from the deadeye strop to the plate on the hull.
  for (const { i } of rows) {
    const a = read(i + 38 * 12),
      b = read(i + 38 * 12 + 4),
      c = read(i + 39 * 12 + 4)
    const path = new T.CurvePath()
    path.add(new T.LineCurve3(a, b))
    path.add(new T.LineCurve3(b, c))
    const total = path.getLength(),
      count = Math.max(2, Math.round(total / 0.36))
    for (let j = 0; j < count; j++) {
      const p = path.getPointAt(j / count),
        q = path.getPointAt((j + 1) / count)
      const run = q.clone().sub(p),
        half = run.length() / 2 + 0.012
      const along = run.normalize()
      const across = (j % 2 ? V(1, 0, 0) : V(0, 0, 1)).addScaledVector(along, -(j % 2 ? along.x : along.z))
      across.normalize()
      const ring = Array.from({ length: 16 }, (_, k) => {
        const t = (k / 16) * Math.PI * 2,
          s = Math.sin(t)
        return p
          .clone()
          .lerp(q, 0.5)
          .addScaledVector(across, 0.036 * Math.cos(t))
          .addScaledVector(along, Math.sign(s) * Math.abs(s) ** 0.45 * half)
      })
      add(
        new T.TubeGeometry(new T.CatmullRomCurve3(ring, true), 30, 0.0135, 6, true),
        [0.03, 0.028, 0.026],
        'metal'
      )
    }
    F[i + 38 * 12 + 3] = F[i + 39 * 12 + 3] = 0
  }
  // Move the shroud ends and the ratlines that cross the affected shrouds.
  const shrouds = []
  for (let i = 0; i < F.length; i += 12) {
    if (F[i + 10] !== 1 || F[i + 5] - F[i + 1] < 10) continue
    const a = read(i),
      b = read(i + 4),
      station = moved.find((o) => o.anchor.distanceTo(a) < 0.01)
    if (station) shrouds.push({ a, b, dx: station.dx })
  }
  stats.shrouds = shrouds.length
  for (let i = 0; i < F.length; i += 12) {
    if (F[i + 10] !== 1) continue
    for (const off of [0, 4]) {
      const p = read(i + off)
      for (const { a, b, dx } of shrouds) {
        const t = (p.y - a.y) / (b.y - a.y)
        if (t < -0.001 || t >= 1) continue
        if (p.distanceTo(a.clone().lerp(b, t)) < 0.029) {
          F[i + off] += dx * (1 - t)
          break
        }
      }
    }
  }
  // Recenter intermediate sag points between the newly spaced shrouds.
  for (let i = 0; i + 24 <= F.length; i += 12) {
    if (F[i + 10] !== 1 || F[i + 22] !== 1 || F[i + 1] < 8 || F[i + 1] > 26 || F[i + 3] > 0.021) continue
    const a = read(i),
      b = read(i + 4),
      c = read(i + 16)
    if (
      b.distanceTo(read(i + 12)) > 0.001 ||
      Math.abs(a.y - c.y) > 0.11 ||
      b.y >= Math.min(a.y, c.y) ||
      Math.abs(a.z - c.z) > 0.25
    )
      continue
    if (
      !shrouds.some(
        (q) =>
          Math.min(
            a.distanceTo(q.a.clone().lerp(q.b, (a.y - q.a.y) / (q.b.y - q.a.y))),
            c.distanceTo(q.a.clone().lerp(q.b, (c.y - q.a.y) / (q.b.y - q.a.y)))
          ) < 0.031
      )
    )
      continue
    F[i + 4] = F[i + 12] = (a.x + c.x) / 2
  }
  for (const o of node.Static_outside.children)
    if (o.material === M.paint) {
      const g = o.geometry
      replaceParts(
        g,
        components(g, (r) => Math.abs(r - 0.1265) < 0.002 || Math.abs(r - 0.0447) < 0.002),
        (b) => {
          const p = V(...b.mid)
          return rows.some((a) => Math.min(a.hi.distanceTo(p), a.lo.distanceTo(p)) < 0.117)
        }
      )
    }
}
