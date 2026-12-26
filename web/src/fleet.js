import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components } from './components.js'
const V = (...x) => new T.Vector3(...x)
const gold = [0.463, 0.224, 0.054],
  dark = [0.075, 0.019, 0.008],
  rope = [0.352, 0.24, 0.118],
  oak = [0.284, 0.118, 0.034],
  iron = [0.044, 0.038, 0.032]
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
  // Boat seats vary in width and rise. Place the cleats against each inboard face.
  for (const {
    mid: [x, y, z],
    size: [w, h, d],
  } of source(node.Static_outside, 'wood')) {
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
    for (const s of [-1, 1]) {
      const end = z + s * (d / 2 - 0.132)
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
