import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import { counterLetters } from './counterLetters.js'
const V = (...xyz) => new T.Vector3(...xyz)
const buff = [0.464, 0.252, 0.119],
  shade = [0.166, 0.084, 0.033],
  edge = [0.756, 0.487, 0.264],
  ink = [0.014, 0.012, 0.012]
const brass = [0.52, 0.29, 0.084]
const spindle = [
  [0, 0.043],
  [0.06, 0.043],
  [0.09, 0.036],
  [0.14, 0.035],
  [0.155, 0.027],
  [0.21, 0.024],
  [0.28, 0.03],
  [0.34, 0.037],
  [0.395, 0.038],
  [0.45, 0.034],
  [0.51, 0.023],
  [0.58, 0.018],
  [0.66, 0.016],
  [0.72, 0.018],
  [0.76, 0.026],
  [0.8, 0.027],
  [0.83, 0.022],
  [0.86, 0.027],
  [0.89, 0.04],
  [0.93, 0.041],
  [1, 0.041],
]
// The window cornice has about five times the camber of the taffrail.
// Fit the lower and upper tongues independently into the two rails.
// Coordinates measured from the exported centre, quarter and end sections.
export function counterFascia(t, depth, lift) {
  const z = (t - 0.5) * 9.82,
    q = z * z
  const sill = V(-32.765 + 0.02042 * q, 11.41 - 0.00234 * q, z)
  const cap = V(-32.772 + 0.00417 * q, 11.681 - 0.00331 * q, z)
  return sill.lerp(cap, lift).add(V(-depth, 0, 0))
}

// The outer glazing bars belong to the painted trim. Retain the original
// colour on the inner faces, on the rebates and on deck skylights.
export function outsideBars(geometry) {
  const { position: p, normal: n, color: c } = geometry.attributes
  let painted = 0
  for (let i = 0; i < p.count; i++) {
    if (
      p.getX(i) > -26 ||
      Math.abs(c.getX(i) - 0.7746) > 0.001 ||
      Math.abs(c.getY(i) - 0.728) > 0.001 ||
      Math.abs(c.getZ(i) - 0.6325) > 0.001
    )
      continue
    const z = p.getZ(i)
    const outward = Math.abs(z) > 5.6 ? Math.sign(z) * n.getZ(i) : -n.getX(i)
    if (outward < 0.75) continue
    c.setXYZ(i, 0.708, 0.558, 0.388)
    painted++
  }
  c.needsUpdate = true
  return painted
}

// The production hull is the datum. The survey supplied proportions and spacing only.
export function transom(node, M, kit, stats) {
  const { add, line, rod, turn, ball } = kit
  const outside = node.Static_outside.children
  const paint = outside.find((o) => o.material === M.paint).geometry
  outsideBars(paint)
  const { position: p, color: c } = paint.attributes
  const details = components(paint, (r) => Math.abs(r - 0.7211) < 0.001)
  for (let i = 0; i < p.count; i++)
    if (p.getX(i) < -26 && Math.abs(c.getX(i) - 0.7211) < 0.001 && Math.abs(c.getY(i) - 0.5477) < 0.001)
      c.setXYZ(i, 0.77, 0.599, 0.421)
  c.needsUpdate = true
  const px = (i) => V().fromBufferAttribute(p, i)

  const remove = new Set()
  stats.gallery = { windows: 0, letters: 0, rearTurns: 0, sideTurns: 0 }
  const A = stats.gallery
  // Sweep a closed section around an arc. Use end faces even at the quarter returns.
  function sweep(sample, profile, tint, n = 64) {
    const coords = [],
      faces = [],
      m = profile.length
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < m; j++) {
        coords.push(...sample(i / n, ...profile[j]).toArray())
        if (i === n) continue
        const a = i * m + j,
          b = i * m + ((j + 1) % m)
        faces.push(a, a + m, b, b, a + m, b + m)
      }
    for (let j = 1; j < m - 1; j++) faces.push(0, j + 1, j, n * m, n * m + j, n * m + j + 1)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((coords.length / 3) * 2), 2))
    g.setIndex(faces)
    const flat = g.toNonIndexed()
    flat.computeVertexNormals()
    add(flat, tint)
  }
  const rect = (y0, y1, front, rear) => [
    [front, y0],
    [front, y1],
    [rear, y1],
    [rear, y0],
  ]
  const profile = (fn, lo, hi, front, rest, color) => sweep(fn, rect(lo, hi, front, rest), color)
  const curve = (fn, x, y, r, color, n = 64) =>
    line(
      Array.from({ length: 17 }, (_, k) => fn(k / 16, x, y)),
      r,
      color,
      'paint',
      n
    )
  profile(counterFascia, 0, 1, 0, -0.165, ink)
  curve(counterFascia, 0.009, 0.62, 0.014, shade)
  // The stock transom had forty-six faceted posts on each tier. The two
  // balustrades in the reference photograph each read as about nine turns per light.
  for (const y of [7.55, 9.68]) {
    const guides = details
      .filter((b) => b.faces.length === 44 && b.mid[0] < -31 && Math.abs(b.mid[1] - y) < 0.09)
      .sort((a, b) => a.mid[2] - b.mid[2])
    if (guides.length !== 46) continue
    guides.forEach((b) => remove.add(b))
    const at = (t, x, h) => {
      const u = t * 45,
        i = Math.min(44, Math.floor(u))
      return V(...guides[i].mid)
        .lerp(V(...guides[i + 1].mid), u - i)
        .add(V(-x - 0.21 * h, h, 0))
    }
    for (let k = 0; k < 81; k++) {
      const t = k / 80
      turn(at(t, 0.013, -0.148), at(t, 0.013, 0.148), spindle, k % 9 === 4 ? edge : buff, 'paint', 12)
      A.rearTurns++
    }
    for (const h of [-0.139, 0.139]) {
      profile(at, h - 0.013, h + 0.013, 0.065, -0.035, shade)
      curve(at, 0.067, h, 0.009, edge)
    }
  }
  // Follow the actual triangular mesh at each side, including the rake of the upper sill.
  const rails = details.filter(
    (b) => b.mid[0] < -29 && Math.abs(b.mid[2]) > 5.7 && b.size[0] > 3.6 && b.size[0] < 4.2
  )
  for (const b of rails)
    if ([7.106, 9.23].some((y) => Math.abs(y - b.mid[1]) < 0.04)) {
      const q = rails.find((a) => a.mid[2] * b.mid[2] > 0 && Math.abs(a.mid[1] - b.mid[1] - 0.36) < 0.04)
      if (!q) continue
      const side = Math.sign(b.mid[2])
      function path(part, t) {
        const start = Math.max(b.lo[0], q.lo[0]) + 0.21,
          end = Math.min(b.lo[0] + b.size[0], q.lo[0] + q.size[0]) - 0.34
        const x = start + (end - start) * t
        let z = 0,
          y = 0
        for (const face of part.faces)
          for (let j = 0; j < 3; j++) {
            const a = px(paint.index.getX(face + j)),
              b = px(paint.index.getX(face + ((j + 1) % 3)))
            if ((a.x - x) * (b.x - x) > 0 || a.x === b.x) continue
            const pt = a.lerp(b, (x - a.x) / (b.x - a.x))
            if (pt.z * side > z) {
              z = pt.z * side
              y = pt.y
            }
          }
        if (z < 5) throw Error('Side rail missing')
        return V(x, part.mid[1] - 0.104 * (x - part.mid[0]), side * (z - 0.043))
      }
      for (let j = 0; j < 26; j++) {
        const a = path(b, j / 25),
          d = path(q, j / 25)
        turn(a, d, spindle, buff, 'paint', 12)
        A.sideTurns++
      }
      for (const part of [b, q]) {
        const pts = Array.from({ length: 26 }, (_, j) => path(part, j / 25))
        line(pts, 0.036, buff, 'paint', 50)
        line(
          pts.map((v) => v.add(V(0, 0, side * 0.034))),
          0.012,
          edge,
          'paint',
          50
        )
      }
    }
  replaceParts(paint, details, (b) => remove.has(b))
  stats.balusters = A.sideTurns + A.rearTurns
  // Bed the sash beads on the outer faces of the 45 individual panes.
  // Deriving the four corners also works for the raked, splayed side lights.
  for (const o of outside)
    if (o.material === M.glass) {
      const g = o.geometry,
        attr = g.attributes.position
      for (const b of components(g)) {
        if (b.mid[0] > -27 || b.mid[1] < 5.9 || b.mid[1] > 11 || b.size[1] < 0.8) continue
        const side = Math.abs(b.mid[2]) > 5.6,
          sign = Math.sign(b.mid[2])
        const pts = Array.from(
          new Set(b.faces.flatMap((j) => [0, 1, 2].map((k) => g.index.getX(j + k))))
        ).map((i) => V().fromBufferAttribute(attr, i))
        const W = side ? V(sign, 0, 0) : V(0, 0, 1),
          N = side ? V(0, 0, sign) : V(-1, 0, 0)
        const corner = (x, y) => {
          const max = pts.filter(
            (v) =>
              Math.sign(v.y - b.mid[1]) === y &&
              Math.sign(
                v
                  .clone()
                  .sub(V(...b.mid))
                  .dot(W)
              ) === x
          )
          return max.sort((a, b) => b.dot(N) - a.dot(N))[0]
        }
        const sw = corner(-1, -1),
          se = corner(1, -1),
          nw = corner(-1, 1),
          ne = corner(1, 1)
        if (!sw || !se || !nw || !ne) continue
        const dir = se.clone().sub(sw).cross(nw.clone().sub(sw)).normalize()
        if (dir.dot(N) < 0) dir.negate()
        const pos = (x, y, z) =>
          sw.clone().lerp(se, x).lerp(nw.clone().lerp(ne, x), y).addScaledVector(dir, z)
        if (side)
          for (const s of [-1, 1]) {
            const bank = (t, d, h) => pos(-0.078 + 1.156 * t, (s > 0 ? 1 : 0) + h * s, d)
            sweep(bank, rect(0.014, 0.131, 0.026, -0.075), buff, 8)
            curve(bank, 0.031, 0.099, 0.012, edge, 16)
            curve(bank, 0.028, 0.063, 0.007, shade, 16)
          }
        for (const k of [0, 1]) {
          for (const off of [0, 0.033]) {
            const a = k ? 1 + off : -off
            rod(
              pos(a, -0.018, 0.024),
              pos(a, 1.018, 0.024),
              off ? 0.012 : 0.015,
              off ? shade : edge,
              'paint',
              10
            )
          }
          rod(pos(-0.04, k, 0.027), pos(1.04, k, 0.027), 0.016, edge, 'paint')
          for (const t of [0.15, 0.85]) ball(pos(t, k, 0.042), 0.012, brass)
        }
        // Meeting rail with a lip, a keeper and a pair of small screws.
        rod(pos(0, 0.5, 0.016), pos(1, 0.5, 0.016), 0.016, buff, 'paint')
        rod(pos(0.449, 0.51, 0.035), pos(0.551, 0.51, 0.035), 0.013, brass)
        for (const x of [0.46, 0.54]) ball(pos(x, 0.51, 0.046), 0.007, shade)
        A.windows++
      }
    }
  // Moulded architraves continue past the sashes, leaving dark inset piers.
  // Aftermost datum, centre height, half-span, curvature, rake, half light height.
  for (const [x0, y0, span, k, rake, h] of [
    [-31.52, 6.424, 5.37, 0.0163, 0.31, 0.54],
    [-31.955, 8.569, 5.3, 0.0173, 0.19, 0.545],
    [-32.413, 10.601, 4.94, 0.0197, 0.226, 0.49],
  ]) {
    const at = (z, x, y) => V(x0 + k * z * z - rake * y - x, y0 + y - k * z * z * 0.111, z)
    const follow = (t, x, y) => at(span * (2 * t - 1), x, y)
    for (const side of [-1, 1]) {
      const base = side * (h + 0.079)
      profile(follow, base - 0.057, base + 0.057, 0.119, -0.044, buff)
      // A projecting bead catches the sky above a recessed, shaded return.
      curve(follow, 0.12, base - 0.039, 0.017, shade)
      curve(follow, 0.13, base + 0.021, 0.023, edge)
      curve(follow, 0.106, base + side * 0.066, 0.012, buff)
      // Recessed blocks and a fine return along the long rails.
      profile(follow, side * (h + 0.225) - 0.026, side * (h + 0.225) + 0.026, 0.093, -0.095, shade)
    }
    const spacing = (span - 0.51) / 4
    for (let i = -4; i <= 4; i++) {
      const z = i * spacing
      for (const side of [-1, 1]) {
        const zz = z + side * (spacing * 0.5 - 0.091)
        const fillet = (t, x, y) => at(zz + side * (2 * t - 1) * 0.039, x, y)
        profile(fillet, -h - 0.038, h + 0.038, 0.078, -0.041, buff)
        rod(at(zz, 0.079, -h - 0.021), at(zz, 0.079, h + 0.021), 0.011, edge, 'paint')
      }
      const y = h + 0.083
      rod(at(z, 0.115, y), at(z, 0.145, y), 0.044, shade, 'paint', 18)
      rod(at(z, 0.145, y), at(z, 0.16, y), 0.033, edge, 'paint', 18)
      ball(at(z, 0.158, y), 0.021, brass)
      // Relief petals around the rail bosses. The foot of each enters the fascia.
      for (let j = 0; j < 8; j++) {
        const theta = (j * Math.PI) / 4
        const petal = (r, d, t) =>
          at(z + r * Math.cos(theta) - t * Math.sin(theta), d, y + r * Math.sin(theta) + t * Math.cos(theta))
        line(
          [
            petal(0.019, 0.148, 0),
            petal(0.045, 0.15, 0.007),
            petal(0.061, 0.125, 0),
            petal(0.046, 0.143, -0.007),
            petal(0.019, 0.148, 0),
          ],
          0.006,
          edge,
          'paint',
          12
        )
      }
    }
  }
  // Fielded nameboard. The old letters were tucked below the projecting sill.
  const board = (z, y, x = 0) => V(-31.038 - 0.34 * y + 0.0143 * z * z - x, 4.9 + y - 0.00152 * z * z, z)
  const bent = (t, x, h) => board((t - 0.5) * 10.98, h, x)
  sweep(
    bent,
    [
      [0, -0.491],
      [0, 0.49],
      [-0.35, 0.49],
      [-1.12, -0.46],
      [-0.46, -0.57],
    ],
    ink
  )
  for (const h of [-0.493, 0.487]) {
    profile(bent, h - 0.034, h + 0.034, 0.06, -0.13, buff)
    curve(bent, 0.058, h + 0.028, 0.018, edge)
    curve(bent, 0.06, h - 0.032, 0.012, shade)
  }
  sweep(
    bent,
    [
      [0.012, -0.525],
      [-0.24, -0.64],
      [-1.64, -0.79],
      [-1.76, -0.39],
      [-0.2, -0.405],
    ],
    ink
  )
  for (const o of outside)
    if (o.material === M.gold) {
      const g = o.geometry
      const letters = components(g).filter(
        (b) => Math.abs(b.mid[1] - 4.61) < 0.03 && b.mid[0] < -29.8 && Math.abs(b.mid[2]) < 2
      )
      if (letters.length !== 7) continue
      replaceParts(g, letters, () => true)
      for (const glyph of counterLetters(board)) {
        add(glyph, [0.798, 0.723, 0.568], 'paint')
        A.letters++
      }
      g.computeBoundingSphere()
    }
}
