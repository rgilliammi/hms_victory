import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { components, replaceParts } from './components.js'
import file from './materials/chisel.bin?url'

const V = (...p) => new T.Vector3(...p)
const ivory = [0.73, 0.706, 0.608],
  blue = [0.306, 0.385, 0.421],
  ochre = [0.67, 0.416, 0.191],
  gold = [0.8, 0.506, 0.178],
  tar = [0.035, 0.027, 0.021],
  iron = [0.065, 0.052, 0.043],
  oak = [0.229, 0.095, 0.032]
export async function chisel() {
  const buffer = await (await fetch(file)).arrayBuffer()
  let offset = 0
  function read() {
    const count = new DataView(buffer).getUint32(offset, true)
    offset += 4
    const data = new Float32Array(buffer, offset, count * 6)
    offset += count * 24
    const p = [],
      n = []
    for (let i = 0; i < count; i += 3) {
      const point = (j) => V().fromArray(data, (i + j) * 6)
      const normal = V().fromArray(data, i * 6 + 3)
      const flip =
        point(1)
          .sub(point(0))
          .cross(point(2).sub(point(0)))
          .dot(normal) < 0
      for (const j of flip ? [0, 2, 1] : [0, 1, 2]) {
        const k = (i + j) * 6
        p.push(...data.subarray(k, k + 3))
        n.push(...data.subarray(k + 3, k + 6))
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    return g
  }
  const leaf = read(),
    scroll = read(),
    divider = read()
  if (offset !== buffer.byteLength) throw Error('Carving data size')
  return { leaf, scroll, divider }
}
export function finishCarvings(body, node, M, deckY, assets) {
  const { leaf, scroll, divider } = assets,
    stats = { screens: 0, eyes: 0, pendants: 0 }
  const shop = workshop()
  const part = (g, c, t = 'paint', sky = 0.14) =>
    shop.part(t, g, c, t === 'metal' ? 0.307 : 0.454, t === 'metal' ? 0.76 : 0, sky)
  const line = (q, r, c, t = 'cloth', seg = 10) =>
    part(new T.TubeGeometry(new T.CatmullRomCurve3(q), seg, r, 7), c, t)
  function collar(x, y, z, pr, c) {
    part(
      new T.LatheGeometry(
        pr.map(([h, r]) => new T.Vector2(r, h)),
        24
      ).translate(x, y, z),
      c
    )
  }
  // The 1805 paint study shows blue partitions below a white deckhead.
  const paint = node.Static_inside.children.find((o) => o.material === M.paint).geometry
  const { color, position: p } = paint.attributes
  const parts = components(paint)
  const rolls = parts.filter(
    (b) =>
      Math.abs(b.mid[0] + 25.2) < 0.15 &&
      Math.abs(b.mid[2] - 4.05) < 0.15 &&
      b.size[1] > 0.63 &&
      b.faces.length === 36
  )
  // The chart tub was filled with closed hexagonal rods. Roll open sheets and
  // splay just the exposed ends so their lower edges remain inside the tub.
  if (rolls.length === 8) {
    const base = deckY(-25.2, 5.1, 4.05) + 0.003
    const reject = new Set(rolls)
    replaceParts(paint, parts, (b) => reject.has(b))
    stats.charts = rolls.length
    rolls.forEach((b, i) => {
      const angle = (i * Math.PI * 2) / 7,
        r = i === 0 ? 0 : 0.106,
        h = b.hi[1] - base
      const at = (u, t) => {
        const a = angle + u * Math.PI * 4.45,
          d = 0.021 + 0.015 * u
        return V(
          -25.2 + Math.cos(angle) * r * (0.83 + 0.53 * t * t) + d * Math.sin(a),
          base + h * t + 0.005 * t * Math.cos(2 * a + i),
          4.05 + Math.sin(angle) * r * (0.83 + 0.53 * t * t) + d * Math.cos(a)
        )
      }
      const vertices = [],
        indices = []
      for (let j = 0; j <= 8; j++)
        for (let k = 0; k <= 84; k++) {
          vertices.push(...at(k / 84, j / 8))
          const l = j * 85 + k
          if (j < 8 && k < 84) indices.push(l, l + 1, l + 85, l + 85, l + 1, l + 86)
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
      part(g, i % 3 ? [0.74, 0.64, 0.435] : [0.628, 0.516, 0.349], 'cloth', 0.25)
      const edge = (t, start) => Array.from({ length: 34 }, (_, j) => at(start + ((1 - start) * j) / 33, t))
      line(edge(1, 0.05), 0.00088, [0.462, 0.31, 0.134], 'cloth', 64)
      for (const t of [0.959, 0.966]) line(edge(t, 0.58), 0.00074, [0.062, 0.039, 0.019], 'cloth', 32)
      for (const t of [0.681, 0.69, 0.699])
        line(edge(t, 0.553), 0.0033, i % 2 ? [0.225, 0.034, 0.016] : [0.238, 0.144, 0.056], 'cloth', 32)
    })
    for (const [y, r] of [
      [6.491, 0.158],
      [6.539, 0.163],
      [6.854, 0.185],
      [6.897, 0.189],
    ]) {
      part(
        new T.TorusGeometry(r, 0.006, 8, 48).rotateX(Math.PI / 2).translate(-25.2, base + y - 6.492, 4.05),
        [0.37, 0.182, 0.055],
        'metal'
      )
    }
  }
  for (const b of components(paint)) {
    const [x, y, z] = b.mid,
      [w, h, d] = b.size
    if (x < -21 || x > -11.8 || y < -1.52 || y > 0.4) continue
    const wall =
      (Math.abs(Math.abs(z) - 2.6) < 0.08 || Math.abs(x + 20.6) < 0.1 || Math.abs(z) > 2.6) &&
      Math.min(w, d) < 0.151
    const post = h > 2.3 && Math.abs(z) < 1 && w > 0.18 && w < 0.25
    if (!wall && !post) continue
    for (const f of b.faces)
      for (let j = 0; j < 3; j++) {
        const i = paint.index.getX(f + j),
          k = 0.96 + 0.03 * Math.sin(x * 53)
        const rgb = post ? ivory : blue
        color.setXYZ(i, ...rgb.map((v) => Math.sqrt(v * k)))
      }
    if (post) {
      const y = b.lo[1]
      collar(
        x,
        y,
        z,
        [
          [0, 0.143],
          [0.038, 0.143],
          [0.049, 0.131],
          [0.061, 0.131],
          [0.079, 0.12],
          [0.18, 0.12],
          [0.196, 0.128],
          [0.207, 0.128],
          [0.225, 0.108],
        ],
        ivory
      )
      collar(
        x,
        b.hi[1] - 0.47,
        z,
        [
          [0, 0.103],
          [0.016, 0.128],
          [0.041, 0.131],
          [0.052, 0.119],
          [0.067, 0.128],
          [0.12, 0.135],
          [0.165, 0.16],
          [0.184, 0.162],
          [0.192, 0.105],
        ],
        ivory
      )
    }
  }
  color.needsUpdate = true
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = -19.875 + i * 2.1,
        z = s * 2.54,
        y = deckY(x, -1.75, z) + 1.39
      for (let j = -3; j <= 3; j++)
        part(divider.clone().translate(x + j * 0.067, y - 0.214, z - s * 0.058), tar)
      for (const k of [-1, 1])
        shop.box(x + k * 0.266, y, z - s * 0.056, 0.035, 0.45, 0.036, blue, 0.004, 'paint', 0.06)
      stats.screens++
    }
    // Project onto the existing spiral terminals. The nameboard stays clear.
    const fixed = (x, y, z, model, size, face, slope, tint) => {
      const g = model.clone().scale(...size)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i),
          v = p.getY(i),
          h = p.getZ(i)
        p.setXYZ(i, x + face * h + slope * v, y + v, z + u)
      }
      g.computeVertexNormals()
      part(g, tint, 'carved', 0.77)
    }
    fixed(-31.52, 7.966, s * 6.007, scroll, [0.238, 0.238, 0.81], -1, -0.18, gold)
    fixed(-31.566, 8.591, s * 5.768, leaf, [0.322, -0.401, 0.67], -1, -0.208, ochre)
    fixed(-31.723, 8.53, s * 6.077, leaf, [0.381, -0.502, 0.63], -1, -0.231, ochre)
    // Inset spray and central bead on the gilt support below each Tudor rose.
    fixed(33.595, 8.087, s * 0.238, leaf, [0.305, -0.364, 0.55], 1, 0.11, gold)
    part(
      scroll
        .clone()
        .scale(0.24, 0.24, 0.58)
        .rotateY((s * Math.PI) / 2)
        .translate(33.116, 8.539, s * 0.552),
      ochre,
      'carved',
      0.87
    )
  }
  // Fix overhead eyes to actual transverse beams, using their local underside.
  for (const b of components(paint)) {
    const [x, y, z] = b.mid
    if (
      b.size[2] < 9 ||
      Math.abs(z) > 0.1 ||
      Math.abs(b.size[0] - 0.3) > 0.015 ||
      x < -18 ||
      x > 16 ||
      y < 2.52 ||
      y > 7.96
    )
      continue
    for (const s of [-1, 1]) {
      const Z = s * 4.32
      let low = Infinity
      for (const f of b.faces) {
        const ids = [0, 1, 2].map((k) => paint.index.getX(f + k))
        ids.forEach((i, j) => {
          const k = ids[(j + 1) % 3],
            t = (Z - p.getZ(i)) / (p.getZ(k) - p.getZ(i))
          if (t >= 0 && t <= 1) low = Math.min(low, p.getY(i) * (1 - t) + p.getY(k) * t)
        })
      }
      if (!Number.isFinite(low)) continue
      const H = low - 0.057
      shop.box(x, low - 0.006, Z, 0.111, 0.015, 0.157, iron, 0.003, 'metal', 0.19)
      part(new T.TorusGeometry(0.053, 0.011, 7, 20).rotateY(Math.PI / 2).translate(x, H, Z), iron, 'metal')
      stats.eyes++
      if (Math.round((x - 2.922) / 1.729) % 2) continue
      const Y = H - 0.135
      part(new T.SphereGeometry(1, 16, 9).scale(0.047, 0.084, 0.063).translate(x, Y, Z), oak, 'wood')
      part(
        new T.CylinderGeometry(0.018, 0.018, 0.109, 14).rotateZ(Math.PI / 2).translate(x, Y, Z),
        iron,
        'metal'
      )
      for (const side of [-1, 1]) {
        line(
          [
            V(x, H - 0.029, Z),
            V(x, Y + 0.03, Z + side * 0.062),
            V(x, Y - 0.043, Z + side * 0.053),
            V(x, Y - 0.079, Z),
          ],
          0.009,
          tar
        )
      }
      for (let k = 0; k < 3; k++)
        part(
          new T.TorusGeometry(0.024, 0.004, 6, 14)
            .rotateX(Math.PI / 2)
            .translate(x, Y + 0.079 + k * 0.008, Z),
          ochre,
          'cloth'
        )
      stats.pendants++
    }
  }
  for (const [t, g] of shop.finish()) {
    const m = new T.Mesh(g, M[t])
    m.name = 'Chisel ' + t
    m.castShadow = m.receiveShadow = true
    body.add(m)
  }
  return stats
}
