import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
const V = (...v) => new T.Vector3(...v)
const ink = [0.011, 0.011, 0.013],
  tar = [0.025, 0.022, 0.018],
  gilt = [0.68, 0.355, 0.088],
  light = [0.86, 0.534, 0.177],
  buff = [0.63, 0.348, 0.147],
  iron = [0.059, 0.048, 0.038]
// Bucket shell triangles by station. Evaluate the lining and skin independently,
// preserving the actual cutouts at ports instead of fitting to a beam ellipse.
function shell(geo) {
  const p = geo.attributes.position,
    idx = geo.index.array,
    bins = new Map()
  for (let j = 0; j < idx.length; j += 3) {
    const a = idx[j],
      b = idx[j + 1],
      c = idx[j + 2],
      x = p.getX(a),
      y = p.getY(a),
      z = p.getZ(a)
    if (y < -0.5 || y > 11 || Math.abs(z) < 1.3) continue
    const u = p.getX(b) - x,
      v = p.getY(b) - y,
      r = p.getX(c) - x,
      s = p.getY(c) - y,
      d = u * s - v * r
    if (Math.abs(d) < 1e-8) continue
    const tri = [x, y, z, s / d, -r / d, -v / d, u / d, p.getZ(b) - z, p.getZ(c) - z]
    for (let k = Math.floor(x + Math.min(0, u, r)); k <= Math.floor(x + Math.max(0, u, r)); k++) {
      if (!bins.has(k)) bins.set(k, [])
      bins.get(k).push(tri)
    }
  }
  return (x, y, side) => {
    let best = 0
    for (const t of bins.get(Math.floor(x)) || []) {
      if (side * t[2] < 0) continue
      const a = x - t[0],
        b = y - t[1],
        u = t[3] * a + t[4] * b,
        v = t[5] * a + t[6] * b
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
        best = Math.max(best, (t[2] + u * t[7] + v * t[8]) * side)
    }
    return best
  }
}
export function lining(node, M) {
  const paint = node.Static_outside.children.find((o) => o.material === M.paint).geometry
  return shellSubset(paint)
}
function shellSubset(geo) {
  const ids = components(geo)
    .filter((b) => b.size[0] > 55 && b.size[1] > 16)
    .flatMap((b) => b.faces.flatMap((j) => [0, 1, 2].map((k) => geo.index.getX(j + k))))
  return shell({ attributes: geo.attributes, index: { array: ids } })
}
export function broadside(J, node, M, kit, stats, F, deckY) {
  const { add, rod, ball, line, hoop } = kit
  const paint = node.Static_outside.children.find((o) => o.material === M.paint).geometry
  const outer = shell(node.Static_outside.children.find((o) => o.material === M.hull).geometry)
  // Carry the keel shoe past the bottom of the forward hull plank.
  const shoe = node.Static_outside.children.find((o) => o.material === M.copper)?.geometry.attributes.position
  if (shoe)
    for (let i = 0; i < shoe.count; i++) {
      if (Math.abs(shoe.getY(i) + 7.93) < 0.001 && Math.abs(shoe.getZ(i)) < 0.24) shoe.setY(i, -7.94)
    }
  const B = (stats.broadside = { heads: 0, portFrames: 0, canopies: 0 })
  const box = (p, w, h, d, c) =>
    add(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.009, h * 0.22)).translate(...p.toArray()), c)
  const bead = (pts, r, c, n = 40) => line(pts, r, c, 'paint', n)
  // Station 08. Arched, projecting entry canopy with moulded cornice and scroll knees.
  for (const s of [-1, 1]) {
    const P = (u, y, z) => V(3 + u, y, s * z)
    const arch = (u) => 5.145 + 0.184 * Math.sqrt(Math.max(0, 1 - (u / 0.72) ** 2))
    const path = Array.from({ length: 41 }, (_, j) => 0.72 * Math.sin(Math.PI * (j / 40 - 0.5)))
    const shape = new T.Shape()
    path.forEach((u, i) => shape[i ? 'lineTo' : 'moveTo'](u, arch(u)))
    for (const u of [...path].reverse()) shape.lineTo(u, arch(u) + 0.123)
    shape.closePath()
    add(
      new T.ExtrudeGeometry(shape, {
        depth: 0.854,
        bevelThickness: 0.008,
        bevelSize: 0.007,
        bevelSegments: 3,
      }).translate(3, 0, s > 0 ? 7.35 : -8.204),
      ink
    )
    box(P(0, 5.171, 7.78), 1.4, 0.313, 0.838, ink)
    for (const [h, r, c] of [
      [0.008, 0.021, gilt],
      [0.048, 0.019, tar],
      [0.102, 0.017, light],
      [0.13, 0.023, tar],
    ]) {
      bead(
        path.map((u) => P(u, arch(u) + h, 8.214)),
        r,
        c,
        64
      )
      for (const k of [-1, 1]) {
        rod(P(k * 0.72, 5.145 + h, 8.214), P(k * 0.94, 5.145 + h, 8.214), r, c, 'paint')
        rod(P(k * 0.94, 5.145 + h, 8.214), P(k * 0.94, 5.145 + h, 7.46), r, c, 'paint')
      }
    }
    for (let j = -17; j <= 17; j++) {
      const u = j * 0.04
      ball(P(u, arch(u) + 0.061, 8.23), 0.018, gilt)
    }
    for (const k of [-1, 1]) {
      box(P(0.812 * k, 5.2, 7.83), 0.256, 0.151, 0.76, ink)
      box(P(0.659 * k, 4.014, 7.664), 0.288, 2.09, 0.296, ink)
      for (const h of [3.02, 3.13, 4.881, 4.973, 5.043]) {
        box(P(0.659 * k, h, 7.704), 0.327, 0.068, 0.38, tar)
        box(P(0.659 * k, h + 0.028, 7.707), 0.336, 0.018, 0.39, gilt)
      }
      for (const z of [7.822]) {
        for (const u of [0.537, 0.78]) rod(P(k * u, 3.13, 7.813), P(k * u, 4.88, 7.813), 0.013, gilt, 'paint')
        bead(
          Array.from({ length: 58 }, (_, j) => {
            const t = j / 57,
              a = t * 10,
              r = 0.01 + 0.119 * t
            return P(k * (0.66 + r * Math.cos(a)), 4.695 + r * Math.sin(a), z)
          }),
          0.016,
          gilt
        )
      }
      for (let i = 0; i < 6; i++) {
        const y = 3.16 + i * 0.212
        for (const d of [-1, 1]) {
          const leaf = (u, h) => P(k * (0.66 + u * d), y + h, 7.822)
          bead(
            [leaf(0, 0), leaf(0.028, 0.084), leaf(0.095, 0.145), leaf(0.085, 0.211), leaf(0.05, 0.182)],
            0.012,
            gilt,
            18
          )
          bead([leaf(0.006, 0.036), leaf(0.06, 0.062), leaf(0.103, 0.097)], 0.008, light, 12)
        }
        rod(P(k * 0.66, y, 7.818), P(k * 0.66, y + 0.22, 7.818), 0.009, gilt, 'paint')
      }
      for (const u of [0.576, 0.66, 0.744]) {
        const pts = [
          P(k * u, 4.45, 7.74),
          P(k * u, 4.68, 7.88),
          P(k * u, 4.89, 8.085),
          P(k * u, 5.085, 8.126),
        ]
        bead(pts, 0.071, ink)
        bead(
          pts.map((v) => v.add(V(0, -0.023, 0.066 * s))),
          0.012,
          gilt
        )
      }
    }
    box(P(0, 4.953, 7.558), 1.08, 0.153, 0.255, tar)
    for (const k of [-1, 1])
      for (let j = 0; j < 6; j++) {
        const u = 0.071 * j
        bead(
          [P(k * u, 4.923, 7.692), P(k * (u + 0.071), 4.966, 7.699), P(k * (u + 0.12), 4.952, 7.692)],
          0.009,
          gilt,
          12
        )
      }
    for (const k of [-1, 0, 1])
      bead([P(k * 0.077, 4.922, 7.7), P(k * 0.11, 4.991, 7.709), P(0, 5.019, 7.701)], 0.013, light, 14)
    rod(P(-0.095, 4.926, 7.707), P(0.095, 4.926, 7.707), 0.019, gilt)
    B.canopies++
  }
  // Cut the five existing curved timbers at common stations. Space 09 shows
  // dark upright webs picked out with a fine ochre arris.
  const p = paint.attributes.position
  const rails = components(paint).filter(
    (b) => b.mid[0] > 27 && b.mid[1] < 10 && b.size[0] > 5 && b.size[0] < 8 && Math.abs(b.mid[2]) > 1.5
  )
  function slice(b, x) {
    let y0 = Infinity,
      y1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity
    for (const j of b.faces)
      for (let k = 0; k < 3; k++) {
        const a = paint.index.getX(j + k),
          d = paint.index.getX(j + ((k + 1) % 3))
        const u = p.getX(a),
          v = p.getX(d)
        if ((x - u) * (x - v) > 0 || u === v) continue
        const t = (x - u) / (v - u),
          y = p.getY(a) * (1 - t) + p.getY(d) * t,
          z = p.getZ(a) * (1 - t) + p.getZ(d) * t
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
        z0 = Math.min(z0, z)
        z1 = Math.max(z1, z)
      }
    return V(x, (y0 + y1) / 2, (z0 + z1) / 2)
  }
  for (const s of [-1, 1]) {
    const beams = rails.filter((b) => b.mid[2] * s > 0).sort((a, b) => a.mid[1] - b.mid[1])
    if (beams.length !== 5) continue
    for (const x of [26.56, 27.55, 28.63, 29.79, 30.89]) {
      const pts = beams.slice(1).map((b) => slice(b, x))
      if (pts.some((v) => !Number.isFinite(v.y))) continue
      bead(pts, 0.088, tar, 32)
      bead(
        pts.map((v) => v.clone().add(V(0.043, 0, s * 0.071))),
        0.014,
        buff,
        32
      )
      for (const v of pts) ball(v.clone().add(V(0.051, 0, s * 0.077)), 0.027, iron)
      B.heads++
    }
    for (const b of beams) {
      const arr = Array.from({ length: 41 }, (_, k) =>
        slice(b, b.lo[0] + 0.149 + ((b.size[0] - 0.298) * k) / 40)
      )
      for (const v of arr) v.z += s * (b.mid[1] < 6 ? 0.134 : 0.083)
      bead(arr, 0.021, b.mid[1] < 6 ? buff : light, 80)
    }
  }
  // Scribed port surrounds follow the actual topsides including tumblehome.
  for (const l of J.lids) {
    const [x, y, z] = l.h,
      s = Math.sign(z),
      [tx, , tz] = l.a
    const at = (u, v) => {
      const X = x + tx * u,
        Y = y - v
      for (const du of [0, 0.018, 0.036, 0.061, 0.095]) {
        const xu = X + Math.sign(u) * tx * du,
          d = outer(xu, Y, s)
        if (d > 2 && Math.abs(s * d - z - tz * u) < 0.62) return V(xu, Y, s * (d + 0.008))
      }
      return null
    }
    const toe = at(0, l.hh + 0.064)
    const lean = toe ? (toe.z - z) * l.n[2] : 0.125
    l.shut = Math.max(0.035, Math.min(0.36, Math.atan2(lean, l.hh + 0.064)))
    let count = 0
    for (const k of [-1, 1]) {
      const path = Array.from({ length: 9 }, (_, j) =>
        at(k * (l.w / 2 + 0.056), 0.035 + ((l.hh + 0.017) * j) / 8)
      )
      if (!path[8] && path[7] && path[6]) path[8] = path[7].clone().lerp(path[6], -0.42)
      if (path.every(Boolean)) {
        bead(path, 0.023, ink, 12)
        for (const i of [1, 7]) ball(path[i].clone().add(V(0, 0, 0.014 * s)), 0.018, iron)
        count++
      }
    }
    const sill = Array.from({ length: 11 }, (_, j) => at((j / 10 - 0.5) * (l.w + 0.116), l.hh + 0.057))
    if (sill.every(Boolean)) bead(sill, 0.029, tar, 14)
    if (count === 2) B.portFrames++
  }
  // Replace faceted round shot and give each ball a drilled wooden garland.
  const metal = node.Static_outside.children.find((o) => o.material === M.metal).geometry
  const balls = components(metal).filter(
    (b) => Math.abs(b.r - 0.1732) < 0.001 && b.faces.length === 96 && Math.abs(b.size[0] - 0.14) < 0.002
  )
  // Preserve clearance around buckets, tubs and loose gear at the ship's side.
  const clutter = node.Static_inside.children.flatMap((o) =>
    components(o.geometry).filter(
      (b) => Math.abs(b.mid[2]) > 5 && b.size[0] < 1.5 && b.size[2] < 1.5 && b.mid[1] > 4.98 && b.mid[1] < 8.4
    )
  )
  B.shot = 0
  replaceParts(metal, balls, () => true)
  for (const b of balls) {
    const [x, y, z] = b.mid,
      level = y > 7 ? 7.25 : 5.1
    const zz = z - Math.sign(z) * (level === 5.1 ? 0.236 : 0.154)
    // Keep garlands out of the swept path of trucks as guns are run in.
    if (
      J.guns.some(
        ({ m, n }) =>
          n.startsWith(level === 5.1 ? 'UGD' : 'QD') &&
          m[14] * zz > 0 &&
          Math.abs((x - m[12]) * m[2] - (zz - m[14]) * m[0]) < 0.7 * Math.hypot(m[0], m[2])
      )
    )
      continue
    if (
      clutter.some(
        (b) =>
          x + 0.089 > b.lo[0] &&
          x - 0.089 < b.hi[0] &&
          zz + 0.1 > b.lo[2] &&
          zz - 0.1 < b.hi[2] &&
          y + 0.073 > b.lo[1] &&
          y - 0.158 < b.hi[1]
      )
    )
      continue
    B.shot++
    const base = deckY(x, level, zz) + (level === 7.25 ? 0.226 : 0)
    const dx = (deckY(x + 0.1, level, zz) - deckY(x - 0.1, level, zz)) * 5
    add(
      new T.BoxGeometry(0.171, 0.072, level === 7.25 ? 0.37 : 0.182)
        .rotateZ(Math.atan(dx))
        .translate(x, base + 0.031, zz + (level === 7.25 ? Math.sign(z) * 0.092 : 0)),
      [0.17, 0.074, 0.028],
      'wood'
    )
    add(new T.TorusGeometry(0.054, 0.007, 6, 18).rotateX(Math.PI / 2).translate(x, base + 0.067, zz), tar)
    add(new T.SphereGeometry(0.07, 18, 12).translate(x, base + 0.115, zz), [0.029, 0.026, 0.022], 'metal')
  }
  // Replace the ribbon approximation on the two large anchor cables with a laid rope.
  B.cables = 0
  for (const s of [-1, 1]) {
    const pts = []
    for (let j = 0; j < F.length; j += 12)
      if (anchorSegment(F, j) && F[j + 2] * s > 0) {
        if (!pts.length) pts.push(V(F[j], F[j + 1], F[j + 2]))
        pts.push(V(F[j + 4], F[j + 5], F[j + 6]))
      }
    if (pts.length < 10) continue
    const path = new T.CatmullRomCurve3(pts),
      N = 420,
      axis = path.computeFrenetFrames(N, false)
    for (let j = 0; j < 3; j++) {
      const strand = []
      for (let k = 0; k <= N; k++) {
        const t = k / N,
          a = t * path.getLength() * 11.4 + (2 * Math.PI * j) / 3
        strand.push(
          path
            .getPointAt(t)
            .addScaledVector(axis.normals[k], 0.053 * Math.cos(a))
            .addScaledVector(axis.binormals[k], 0.053 * Math.sin(a))
        )
      }
      line(
        strand,
        0.055,
        [
          [0.51, 0.37, 0.195],
          [0.44, 0.296, 0.144],
          [0.57, 0.419, 0.241],
        ][j],
        'cloth',
        N
      )
    }
    B.cables++
  }
}
export function anchorSegment(F, i) {
  return Math.abs(F[i + 3] - 0.105) < 0.0001 && F[i] > 19 && F[i + 1] < 10
}
