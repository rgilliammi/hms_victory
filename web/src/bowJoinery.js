import * as T from 'three/webgpu'
import { doors } from './thresholds.js'

// The armorial field in scripts/carve.py is an ellipsoid assembled from
// separate quadrilaterals. Keep the relief and the bevels off the field.
export function fairShield(g) {
  const { position: p, normal: n, uv } = g.attributes
  const s = Math.sin(0.1),
    c = Math.cos(0.1)
  const reverse = new Set()
  let count = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - 33.44
    if (x < 0 || x > 0.4) continue
    const y = p.getY(i) - 9.62,
      z = p.getZ(i),
      u = y * c - x * s,
      r2 = (u / 0.84) ** 2 + (z / 0.6) ** 2
    if (r2 > 1.001) continue
    const d = 0.3 * Math.sqrt(1 - 0.86 * r2)
    if (Math.abs(x * c + y * s - d) > 0.002) continue
    const h = (0.0774 * u) / (0.84 ** 2 * d),
      b = (0.0774 * z) / (0.6 ** 2 * d)
    const normal = new T.Vector3(c - s * h, s + c * h, b).normalize()
    const alignment = normal.x * n.getX(i) + normal.y * n.getY(i) + normal.z * n.getZ(i)
    if (Math.abs(alignment) < 0.966) continue
    if (alignment < 0) reverse.add(i)
    n.setXYZ(i, ...normal)
    uv.setX(i, Math.sqrt(0.44 + 0.22 * normal.y + 0.12 * normal.x))
    count++
  }
  // Loose faces were exported with inconsistent winding. Flip only complete field faces.
  const indices = g.index.array
  for (let i = 0; i < indices.length; i += 3) {
    if (reverse.has(indices[i]) && reverse.has(indices[i + 1]) && reverse.has(indices[i + 2])) {
      const tmp = indices[i + 1]
      indices[i + 1] = indices[i + 2]
      indices[i + 2] = tmp
    }
  }
  g.index.needsUpdate = true
  n.needsUpdate = uv.needsUpdate = true
  return count
}

// Section widths sampled from the two exported grating panels. The common
// sill bridges their overlap. Split both sets of battens at the companionways.
const widths = [4.1, 3.91, 3.7, 3.47, 3.22, 2.93, 2.6, 2.21, 1.72, 1.9]
export function grateBars(emit) {
  function width(x) {
    if (x >= 28.35) return Math.max(0.25, 1.9 * (1 - (x - 28.2) / 4.6) ** 0.8)
    const t = Math.max(0, ((x - 25.6) * 9) / 2.75),
      i = Math.min(8, Math.floor(t))
    return widths[i] + (widths[i + 1] - widths[i]) * (t - i)
  }
  const height = (x) => (x <= 28.35 ? 6.12 + 0.95 * ((x - 3) / 25) ** 2 : 7.097 + 0.02 * (x - 28.35) ** 2)
  const point = (x, z) => new T.Vector3(x, height(x), z)
  for (let i = 0; i <= 45; i++) {
    const x = 25.64 + i * 0.1495,
      w = width(x)
    const spans =
      x < 26.88
        ? [
            [-w, -1.92],
            [-1.04, 1.04],
            [1.92, w],
          ]
        : [[-w, w]]
    // The roundhouse sole is slightly below the head gratings. End both
    // sets of bars against its framing, including the seat trunk.
    for (const [a, b] of spans) {
      if (x > 26.32 || (a >= -2 && b <= 2)) emit(point(x, a), point(x, b), 0.064, 0.102)
      else {
        const side = Math.sign(a)
        emit(point(x, side * 1.92), point(x, side * 2.77), 0.064, 0.102)
        if (w > 3.54) emit(point(x, side * 3.53), point(x, side * w), 0.064, 0.102)
      }
    }
    if (!i) continue
    const prev = x - 0.1495
    for (let j = -27; j <= 27; j++) {
      const z = j * 0.15
      if (Math.abs(z) > width(prev) - 0.04) continue
      const start = doors.some((d) => Math.abs(z - d) < 0.48)
        ? 26.88
        : Math.abs(Math.abs(z) - 3.15) < 0.415
          ? 26.32
          : prev
      const from = Math.max(prev, start)
      if (from >= x) continue
      const to =
        Math.abs(z) <= w - 0.025
          ? x
          : prev + ((x - prev) * (width(prev) - Math.abs(z) - 0.025)) / (width(prev) - w)
      if (to > from) emit(point(from, z), point(to, z), 0.063, 0.082)
    }
    for (const side of [-1, 1]) emit(point(prev, width(prev) * side), point(x, w * side), 0.083, 0.138)
  }
}

export function headTimber({ part, box }) {
  const oak = [0.22, 0.124, 0.061],
    black = [0.037, 0.026, 0.019]
  grateBars((a, b, w, h) => {
    const axis = b.clone().sub(a),
      mid = a.lerp(b, 0.5)
    const g = new T.BoxGeometry(axis.length() + 0.003, h, w)
      .rotateY(-Math.atan2(axis.z, axis.x))
      .rotateZ(Math.asin(axis.y / axis.length()))
    part('wood', g.translate(mid.x, mid.y - h / 2, mid.z), oak, 0.61, 0, 0.52)
  })
  // House the heel in a timber bed between paired cheeks, with an aft stop.
  // The spar is independent of the foremast.
  box(22.11, 6.06, 0, 0.28, 0.6, 1.21, oak, 0.024)
  for (const side of [-1, 1]) {
    box(22.85, 6.1, side * 0.5, 1.62, 0.57, 0.16, oak, 0.018)
    for (const x of [22.29, 22.99, 23.45])
      part(
        'metal',
        new T.CylinderGeometry(0.045, 0.045, 0.042, 12).rotateX(Math.PI / 2).translate(x, 6.14, side * 0.59),
        black,
        0.55,
        0.36,
        0.16
      )
  }
  for (const x of [22.86, 23.47]) {
    const y = 8.9 + (x - 27.5) / Math.sqrt(3)
    part(
      'metal',
      new T.CylinderGeometry(0.467, 0.467, 0.102, 40, 1, true).rotateZ(-Math.PI / 3).translate(x, y, 0),
      black,
      0.55,
      0.32,
      0.21
    )
  }
}
