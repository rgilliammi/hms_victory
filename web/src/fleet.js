import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
const V = (...x) => new T.Vector3(...x)
const gold = [0.463, 0.224, 0.054],
  dark = [0.075, 0.019, 0.008],
  rope = [0.352, 0.24, 0.118],
  oak = [0.284, 0.118, 0.034],
  iron = [0.044, 0.038, 0.032]
// Side of the boat at the thwart, following hull.py boat_mesh(t=0.86).
// Extend a short distance into the 50 mm lining without passing through it.
function seatEnd(x, z) {
  const [center, length, beam] = z < -1 ? [7.1, 9.6, 2] : z > 1 ? [6.8, 8.6, 2.1] : [6.6, 10.4, 3.1]
  const u = (2 * (x - center)) / length
  const taper = u > 0 ? 1 - u ** 3.2 : 1 - 0.42 * (-u) ** 2.6
  return (beam / 2) * taper * Math.sin(0.43 * Math.PI) ** 0.75 - 0.047
}
// Recover each of the 34 rectangular stations in the exported curved
// gunwale. Roll its four corners without moving the grip of a lashing.
function gunwale(g, b) {
  const points = new Map()
  for (const j of b.faces)
    for (let k = 0; k < 3; k++) {
      const q = V().fromBufferAttribute(g.attributes.position, g.index.getX(j + k))
      points.set(q.toArray().join(','), q)
    }
  if (points.size !== 136) return
  const sorted = [...points.values()].sort((a, b) => a.x - b.x)
  const vertices = [],
    normals = [],
    indices = []
  for (let i = 0; i < 136; i += 4) {
    const row = sorted.slice(i, i + 4).sort((a, b) => a.y - b.y)
    const [a, b] = row.slice(0, 2).sort((a, b) => a.z - b.z)
    const [c, d] = row.slice(2).sort((a, b) => a.z - b.z)
    const up = c.clone().sub(a),
      across = b.clone().sub(a)
    if (Math.abs(up.length() - 0.09) > 0.002 || Math.abs(across.length() - 0.12) > 0.002) return
    up.normalize()
    across.normalize()
    const center = a.clone().lerp(d, 0.5)
    const start = vertices.length / 3
    for (let j = 0; j < 12; j++) {
      const quadrant = Math.floor(j / 3)
      const t = ((quadrant + (j % 3) * 0.5) * Math.PI) / 2
      const n = V().addScaledVector(up, Math.cos(t)).addScaledVector(across, Math.sin(t))
      const v = center
        .clone()
        .addScaledVector(up, quadrant === 0 || quadrant === 3 ? 0.033 : -0.033)
        .addScaledVector(across, quadrant < 2 ? 0.048 : -0.048)
        .addScaledVector(n, 0.012)
      vertices.push(...v.toArray())
      normals.push(...n.toArray())
      const m = start + j,
        l = start + ((j + 1) % 12)
      if (i) indices.push(m - 12, l - 12, m, l - 12, l, m)
      if (j > 0 && j < 11) {
        if (i === 0) indices.push(start, l, m)
        if (i === 132) indices.push(start, m, l)
      }
    }
  }
  return new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    .setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    .setIndex(indices)
}
export function fittings(body, M, node, deckY) {
  const shop = workshop(),
    stats = { thwarts: 0, beams: 0, rails: 0 }
  let sky = 0.78
  const part = (g, c, type = 'wood') =>
    shop.part(type, g, c, type === 'metal' ? 0.31 : 0.48, type === 'metal' ? 0.67 : 0, sky)
  const pin = (x, y, z, r, c = gold) => part(new T.SphereGeometry(r, 10, 6).translate(x, y, z), c, 'metal')
  const line = (points, r, c, type = 'wood', steps = 16) =>
    part(new T.TubeGeometry(new T.CatmullRomCurve3(points), steps, r, 7), c, type)
  const box = (x, y, z, w, h, d, c) => shop.box(x, y, z, w, h, d, c, 0.003, 'wood', sky)
  const source = (o, type) => components(o.children.find((q) => q.material === M[type]).geometry)
  // Fit both corners independently. The ends of the forward seats used to pierce the bow.
  const seats = node.Static_outside.children.find((q) => q.material === M.wood).geometry
  const outdoor = components(seats)
  stats.gunwales = 0
  const shapeRails = () =>
    replaceParts(seats, outdoor, (b) => {
      const [x, y] = b.mid
      if (b.faces.length !== 268 || x < 6 || x > 8 || y < 8.6 || y > 9.3 || b.size[0] < 8) return false
      const rail = gunwale(seats, b)
      if (!rail) return false
      part(rail, [0.185, 0.063, 0.021])
      stats.gunwales++
      return true
    })
  for (const {
    faces,
    mid: [x, y, z],
    size: [w, h, d],
  } of outdoor) {
    if (
      x < 2 ||
      x > 11 ||
      y < 8.18 ||
      y > 8.75 ||
      Math.abs(w - 0.24) > 0.004 ||
      d < 1.2 ||
      Math.abs(h - 0.045) > 0.004
    )
      continue
    stats.thwarts++
    const positions = seats.attributes.position
    for (const face of faces)
      for (let j = 0; j < 3; j++) {
        const i = seats.index.array[face + j]
        positions.setZ(i, z + Math.sign(positions.getZ(i) - z) * seatEnd(positions.getX(i), z))
      }
    for (const s of [-1, 1]) {
      const end = z + s * (Math.min(seatEnd(x - w / 2, z), seatEnd(x + w / 2, z)) - 0.102)
      box(x, y - 0.048, end, 0.232, 0.053, 0.179, dark)
      for (const q of [-1, 1]) pin(x + 0.071 * q, y + h / 2, end, 0.012, iron)
      line([V(x - 0.117, y + 0.004, end), V(x, y - 0.137, end), V(x + 0.117, y + 0.004, end)], 0.015, oak)
    }
    if (x > 4 && x < 5.5) {
      const n = 5
      line(
        Array.from({ length: 121 }, (_, i) => {
          const t = i / 120,
            a = t * n * Math.PI * 2,
            r = 0.032 + 0.071 * t
          return V(x + r * Math.sin(a), y + h / 2 + 0.007, z + 0.31 + (r + 0.064) * Math.cos(a))
        }),
        0.007,
        rope,
        'cloth',
        148
      )
    }
  }
  shapeRails()
  seats.attributes.position.needsUpdate = true
  // Beads follow the cambered underside of each beam. End bolts are recessed.
  sky = 0.044
  for (const {
    mid: [x, y, z],
    size: [w, h, d],
  } of source(node.Static_inside, 'paint')) {
    if (Math.abs(w - 0.3) > 0.003 || d < 7 || h < 0.16 || h > 0.4 || Math.abs(z) > 0.01) continue
    const k = Math.min(0.16 * (d / 15) ** 2, h - 0.152),
      bottom = y - h / 2 + k
    const soffit = (t) => bottom - k * t * t
    for (const side of [-1, 1]) {
      const X = x + side * (w / 2 - 0.022)
      line(
        Array.from({ length: 17 }, (_, i) => V(X, soffit((i - 8) / 8), (d * (i - 8)) / 16)),
        0.009,
        [0.471, 0.44, 0.358],
        'paint',
        20
      )
      for (const t of [-0.82, 0.82]) pin(X, soffit(t), t * d * 0.5, 0.015, iron)
    }
    stats.beams++
  }
  // Apron mouldings, stringing and corner brackets under the chart and mess tables.
  for (const {
    mid: [x, y, z],
    size: [w, h, d],
  } of source(node.Static_inside, 'wood')) {
    if (x > -18 || Math.abs(h - 0.045) > 0.002 || w < 1.4 || d < 0.75 || y < 4.9 || y > 9.7) continue
    stats.rails++
    for (const s of [-1, 1]) {
      const a = y - h * 0.5
      box(x, a - 0.012, z + s * (d / 2 - 0.016), w - 0.026, 0.024, 0.026, dark)
      box(x + s * (w / 2 - 0.016), a - 0.012, z, 0.026, 0.024, d - 0.057, dark)
      box(x, a - 0.011, z + s * (d / 2 - 0.002), w - 0.024, 0.004, 0.003, oak)
      for (const q of [-1, 1]) pin(x + q * (w / 2 - 0.062), a - 0.012, z + s * (d / 2 - 0.002), 0.006)
    }
  }
  for (const [type, geo] of shop.finish()) {
    const o = new T.Mesh(geo, M[type])
    o.name = 'Joinery ' + type
    o.castShadow = o.receiveShadow = true
    body.add(o)
  }
  return stats
}
