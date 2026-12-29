import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three/webgpu'
import { leadIntoHawse } from './hawse.js'
import { components, replaceParts } from './components.js'
const V = (...v) => new T.Vector3(...v)
const ink = [0.011, 0.011, 0.013],
  tar = [0.025, 0.022, 0.018],
  gilt = [0.68, 0.355, 0.088],
  light = [0.86, 0.534, 0.177],
  buff = [0.63, 0.348, 0.147],
  iron = [0.059, 0.048, 0.038]
// Bucket shell triangles by station and height. Evaluate the lining and skin independently,
// preserving the actual cutouts at ports instead of fitting to a beam ellipse.
export function shell(geo, bottom = -0.5) {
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
    const minBeam = bottom < -1 && x < -23 && y < 0.5 ? 0.45 : 1.3
    if (y < bottom || y > 11 || Math.abs(z) < minBeam) continue
    const u = p.getX(b) - x,
      v = p.getY(b) - y,
      r = p.getX(c) - x,
      s = p.getY(c) - y,
      d = u * s - v * r
    if (Math.abs(d) < 1e-8) continue
    const tri = [x, y, z, s / d, -r / d, -v / d, u / d, p.getZ(b) - z, p.getZ(c) - z]
    // Match the barycentric tolerance at a shared edge even if that edge is
    // exactly on the boundary between rows.
    const epsilon = (Math.abs(v) + Math.abs(s)) * 2e-6 + 1e-7
    const row0 = Math.floor(2 * (y + Math.min(0, v, s) - epsilon))
    const row1 = Math.floor(2 * (y + Math.max(0, v, s) + epsilon))
    for (let k = Math.floor(x + Math.min(0, u, r)); k <= Math.floor(x + Math.max(0, u, r)); k++) {
      for (let row = row0; row <= row1; row++) {
        const key = k * 128 + row
        if (!bins.has(key)) bins.set(key, [])
        bins.get(key).push(tri)
      }
    }
  }
  return (x, y, side) => {
    let best = 0
    for (const t of bins.get(Math.floor(x) * 128 + Math.floor(y * 2)) || []) {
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
  return shell({ attributes: geo.attributes, index: { array: ids } }, -2.45)
}
// rail() exports a rectangular section at each station. Match the
// two vertical edges across the timber width, ignoring split normals.
export function outerCorners(paint, b, height, width = 0.17) {
  const p = paint.attributes.position
  const side = Math.sign(b.mid[2])
  const pairs = []
  const read = (i) => V().fromBufferAttribute(p, paint.index.getX(i))
  for (const j of b.faces)
    for (let k = 0; k < 3; k++) {
      const a = read(j + k),
        d = read(j + ((k + 1) % 3))
      if (d.y - a.y < height * 0.59 || Math.abs(a.distanceTo(d) - height) > 0.0025) continue
      pairs.push({ a, d, mid: a.clone().lerp(d, 0.5) })
    }
  return pairs
    .filter(({ mid }) =>
      pairs.some(
        ({ mid: v }) =>
          Math.abs(v.y - mid.y) < 0.0025 &&
          (mid.z - v.z) * side > 0.055 &&
          Math.abs(v.distanceTo(mid) - width) < 0.003
      )
    )
    .sort((a, b) => a.mid.x - b.mid.x)
}

// The master stops the course sheets and main tacks 34–89 mm off the
// planking. Keep the moving clew untouched. Seat the fixed end in a
// rounded lead on the actual hull, leaving the two boomkin blocks alone.
export function courseLeads(f, outer, place) {
  for (let i = 0; i < f.length; i += 12) {
    if ((f[i + 8] !== 33 && f[i + 8] !== 37) || f[i + 9] || f[i + 3] < 0.029 || f[i + 4] > 25) continue
    const x = f[i + 4],
      y = f[i + 5],
      s = Math.sign(f[i + 6])
    const z = outer(x, y, s)
    if (!z || Math.abs(s * f[i + 6] - z) > 0.14) continue
    f[i + 6] = s * (z + 0.079)
    place(V(x, y, s * z), s)
  }
}

// These fixed shrouds and guys run in both directions in the master.
export function headEyes(f, outer, place) {
  for (let i = 0; i < f.length; i += 12) {
    if (f[i + 10] !== 1 || f[i + 8] || f[i + 9]) continue
    const j = f[i] > f[i + 4] ? i + 4 : i
    const x = f[j],
      y = f[j + 1],
      s = Math.sign(f[j + 2])
    if (Math.max(f[i], f[i + 4]) < 28.5 || x < 24.5 || x > 26.8 || y < 5.8 || y > 6.25) continue
    const z = outer(x, y, s)
    if (!z || Math.abs(s * f[j + 2] - z) > 0.16) continue
    place(V(x, y, s * z), s)
    f[j + 2] = s * (z + 0.151)
  }
}

// The diagonal cathead in scripts/hull.py carries a gilt cap. The hooped
// timber below it is the anchor stock. Keep the falls clear of the fillets.
export function catheads(kit) {
  const ochre = [0.57, 0.39, 0.18]
  const recess = [0.019, 0.029, 0.048]
  for (const s of [-1, 1]) {
    const run = V(0.62, 0.2, 0.78 * s).normalize()
    const across = V(0.78 * s, 0, -0.62).normalize()
    const up = run.clone().cross(across)
    const frame = new T.Matrix4().makeBasis(across, up, run).setPosition(24, 9.75, 3.2 * s)
    const fit = (x, y, z, w, h, length, tint, type = 'paint') => {
      const edge = Math.min(w, h, length, 0.022) * 0.39
      kit.add(
        new RoundedBoxGeometry(w, h, length, 1, edge).translate(x, y, z).applyMatrix4(frame),
        tint,
        type
      )
    }
    // Two dark fields on the exposed faces, with a raised inner bead.
    for (const side of [-1, 1]) {
      const x = side * 0.21
      fit(x, 0, 3.16, 0.02, 0.431, 2.62, ochre)
      for (const [start, end] of [
        [1.98, 3.12],
        [3.28, 4.38],
      ]) {
        const z = (start + end) / 2
        fit(side * 0.22, 0, z, 0.009, 0.208, end - start, recess)
        for (const k of [-1, 1]) {
          fit(side * 0.223, k * 0.112, z, 0.02, 0.019, end - start + 0.035, buff)
          fit(side * 0.223, 0, z + k * ((end - start) / 2 + 0.008), 0.02, 0.213, 0.019, buff)
        }
      }
      fit(x, 0, 3.2, 0.054, 0.464, 0.082, iron, 'metal')
      for (const y of [-0.145, 0.145]) {
        const p = V(side * 0.234, y, 3.2).applyMatrix4(frame)
        kit.rod(p, p.clone().addScaledVector(across, side * 0.014), 0.022, ink, 'metal', 8)
      }
      fit(0, side * 0.22, 3.16, 0.422, 0.018, 2.62, ochre)
      fit(0, side * 0.226, 3.2, 0.453, 0.022, 0.082, iron, 'metal')
    }
    for (const x of [-0.12, -0.04, 0.04, 0.12]) fit(x, -0.23, 4.25, 0.059, 0.009, 0.31, ink)
    // The four falls in scripts/rig.py used to stop in the air. The
    // travelling block straddles their ends, with the hook through the
    // after arc of the anchor ring and the cable on the other side.
    const bottom = run
      .clone()
      .multiplyScalar(4.3)
      .add(V(24, 8.95, s * 3.2))
    const at = (x, y, z) => bottom.clone().add(V(x, y, s * z))
    const oak = [0.152, 0.075, 0.027]
    for (const z of [-0.084, 0, 0.084]) {
      const mid = at(0, 0.016, z)
      kit.add(new RoundedBoxGeometry(0.253, 0.284, 0.038, 3, 0.018).translate(...mid.toArray()), oak, 'wood')
    }
    for (const z of [-0.042, 0.042])
      kit.rod(at(0, 0.016, z - 0.021), at(0, 0.016, z + 0.021), 0.09, tar, 'wood')
    kit.rod(at(0, 0.016, -0.119), at(0, 0.016, 0.119), 0.022, iron)
    for (const z of [-1, 1]) {
      kit.line(
        [
          at(0, 0.135, z * 0.095),
          at(0, 0.074, z * 0.113),
          at(0, -0.088, z * 0.111),
          at(0, -0.14, z * 0.065),
          at(0, -0.15, 0),
        ],
        0.014,
        iron,
        'metal'
      )
    }
    kit.line(
      [
        at(0, -0.15, 0),
        at(-0.026, -0.225, 0.072),
        at(-0.118, -0.36, 0.167),
        at(-0.116, -0.505, 0.178),
        at(-0.067, -0.586, 0.18),
        at(0.027, -0.603, 0.176),
        at(0.123, -0.571, 0.158),
        at(0.149, -0.456, 0.14),
      ],
      0.027,
      iron,
      'metal',
      36
    )
  }
}

// Close the starboard door in the photographic interpretation. Follow
// both actual cut edges, including the jumps at the wales, so the hull
// shader can carry the same seams and colour bands across the opening.
export function entrySkin(g) {
  const p = g.attributes.position
  const edges = [new Map(), new Map()]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    if (Math.abs(Math.abs(x - 3) - 0.475) > 0.002) continue
    const y = p.getY(i),
      z = p.getZ(i)
    if (y < 2.998 || y > 4.902 || z < 7) continue
    edges[+(x > 3)].set(y + '/' + z, V(x, y, z + 0.003))
  }
  const [aft, fore] = edges.map((e) => [...e.values()].sort((a, b) => a.y - b.y || b.z - a.z))
  if ([aft, fore].some((row) => row.length !== 18)) throw Error('Check entry cut edges')
  const pts = []
  let a = 0,
    b = 0
  while (a + 1 < aft.length || b + 1 < fore.length) {
    pts.push(aft[a], fore[b])
    if (b + 1 === fore.length || (a + 1 < aft.length && aft[a + 1].y <= fore[b + 1].y)) pts.push(aft[++a])
    else pts.push(fore[++b])
  }
  const skin = new T.BufferGeometry().setFromPoints(pts)
  skin.computeVertexNormals()
  return skin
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
  catheads(kit)
  for (const cable of anchorCables(F)) seizeCable(cable.curve, kit)
  const box = (p, w, h, d, c) =>
    add(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.009, h * 0.22)).translate(...p.toArray()), c)
  const bead = (pts, r, c, n = 40) => line(pts, r, c, 'paint', n)
  courseLeads(F, outer, (pivot, s) => {
    const at = (u, v, d) => pivot.clone().add(V(u, v, d * s))
    box(at(0, 0, 0.006), 0.305, 0.217, 0.112, ink)
    rod(at(0, 0, 0.046), at(0, 0, 0.086), 0.088, tar, 'wood', 20)
    hoop(at(0, 0, 0.084), V(0, 0, s), 0.067, 0.016, iron)
    rod(at(0, 0, 0.085), at(0, 0, 0.09), 0.054, ink, 'paint', 16)
    for (const k of [-1, 1]) ball(at(k * 0.117, 0, 0.061), 0.016, iron)
  })
  headEyes(F, outer, (p, s) => {
    const at = (d) => p.clone().add(V(0, 0, d * s))
    rod(at(-0.039), at(0.069), 0.035, iron)
    rod(at(-0.025), at(0.029), 0.076, ink, 'paint', 18)
    hoop(at(0.101), V(-0.54, 0.83, 0), 0.06, 0.018, iron)
  })
  // Station 08. Arched, projecting entry canopy with moulded cornice and scroll knees.
  const sailing = new URLSearchParams(globalThis.location?.search).has('dayWatch')
  if (sailing)
    add(entrySkin(node.Static_outside.children.find((o) => o.material === M.hull).geometry), ink, 'hull')
  for (const s of [-1, 1]) {
    if (sailing && s > 0) continue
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
    // The arched soffit runs back to the recessed transom.
    const back = new T.Shape()
    back.moveTo(-0.72, 4.876)
    for (const u of path) back.lineTo(u, arch(u) + 0.022)
    back.lineTo(0.72, 4.876)
    back.closePath()
    add(
      new T.ExtrudeGeometry(back, { depth: 0.351, bevelEnabled: false }).translate(
        3,
        0,
        s > 0 ? 7.335 : -7.686
      ),
      ink
    )
    const boss = (x, y, z, w, h, d, angle, c) =>
      add(
        new T.SphereGeometry(1, 12, 8)
          .scale(w, h, d)
          .rotateZ(angle)
          .translate(3 + x, y, s * z),
        c
      )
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
      for (let j = 0; j < 6; j++) ball(P(k * (0.72 + 0.04 * j), 5.206, 8.23), 0.018, gilt)
      // Fit the capital against the curved soffit, including the narrow
      // shoulder where it turns into the level cornice.
      const seat = new T.Shape()
      seat.moveTo(k * 0.532, 5.094)
      for (let j = 0; j <= 12; j++) {
        const u = 0.532 + 0.188 * Math.sin((j * Math.PI) / 24)
        seat.lineTo(k * u, arch(u) + 0.006)
      }
      seat.lineTo(k * 0.845, 5.14)
      seat.lineTo(k * 0.845, 5.094)
      seat.closePath()
      add(
        new T.ExtrudeGeometry(seat, { depth: 0.54, bevelEnabled: false }).translate(
          3,
          0,
          s > 0 ? 7.632 : -8.172
        ),
        ink
      )
      box(P(k * 0.686, 5.085, 8.018), 0.291, 0.099, 0.256, tar)
      // Scroll bracket and fluted capital.
      boss(k * 0.68, 4.905, 8.035, 0.158, 0.194, 0.17, 0, ink)
      for (let j = -3; j <= 3; j++) {
        const x = k * (0.688 + j * 0.041)
        bead([P(x, 5.144, 8.134), P(x, 5.096, 8.161), P(x, 5.044, 8.126)], 0.024, tar, 8)
        bead([P(x, 5.144, 8.155), P(x, 5.096, 8.182), P(x, 5.044, 8.147)], 0.006, gilt, 8)
      }
      const curl = Array.from({ length: 43 }, (_, j) => {
        const t = j / 42,
          a = 11.8 * t - 1.8,
          r = 0.012 + t * 0.122
        return P(k * (0.68 + r * Math.cos(a)), 4.899 + r * Math.sin(a) * 1.08, 8.2 - 0.088 * t * t)
      })
      boss(k * 0.68, 4.899, 8.196, 0.022, 0.022, 0.018, 0, tar)
      bead(curl, 0.019, tar, 42)
      bead(
        curl.map((q) => q.clone().add(V(0, 0, s * 0.016))),
        0.007,
        gilt,
        42
      )
      box(P(0.659 * k, 4.014, 7.664), 0.288, 2.09, 0.296, ink)
      for (const h of [3.02, 3.13, 4.881, 4.973, 5.043]) {
        box(P(0.659 * k, h, 7.704), 0.327, 0.068, 0.38, tar)
        box(P(0.659 * k, h + 0.028, 7.707), 0.336, 0.018, 0.39, gilt)
      }
      for (const u of [0.537, 0.78]) rod(P(k * u, 3.13, 7.813), P(k * u, 4.88, 7.813), 0.013, gilt, 'paint')
      for (let i = 0; i < 6; i++) {
        const y = 3.16 + i * 0.212
        for (const d of [-1, 1]) {
          const leaf = (u, h) => P(k * (0.66 + u * d), y + h, 7.817)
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
      // Leaf lobes wrap around the sides of the volute. Anchor each
      // raised edge on the same rounded body as the front spiral.
      for (const d of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const a = 0.42 + i * 0.47
          const point = (t) => {
            const phi = a + t * 0.58,
              theta = 0.26 + 0.78 * t
            return P(
              k * (0.68 + d * 0.159 * Math.cos(theta)),
              4.905 + 0.195 * Math.sin(theta) * Math.cos(phi),
              8.035 + 0.171 * Math.sin(theta) * Math.sin(phi)
            )
          }
          const leaf = [0, 0.33, 0.66, 1].map(point)
          bead(leaf, 0.014, tar, 8)
          bead(
            leaf.map((v) => v.add(V(k * d * 0.009, 0, s * 0.005))),
            0.005,
            gilt,
            8
          )
        }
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
    // The rounded returns stop against the door lining. Keep the clear
    // span below the lintel and cover the ends of the hull moulding.
    for (const k of [-1, 1]) {
      box(P(k * 0.633, 4.685, 7.329), 0.225, 0.414, 0.513, ink)
      bead(
        [
          P(k * 0.532, 4.51, 7.608),
          P(k * 0.531, 4.741, 7.608),
          P(k * 0.501, 4.819, 7.608),
          P(k * 0.43, 4.856, 7.608),
          P(k * 0.3, 4.856, 7.608),
        ],
        0.036,
        tar,
        18
      )
    }
    rod(P(-0.302, 4.856, 7.608), P(0.302, 4.856, 7.608), 0.036, tar, 'paint', 16)
    // Paired raised sprays below the gilded crown.
    for (const k of [-1, 1]) {
      bead(
        [P(0, 4.91, 7.69), P(k * 0.155, 4.981, 7.691), P(k * 0.38, 5.07, 7.69), P(k * 0.49, 5.064, 7.69)],
        0.009,
        gilt,
        21
      )
      for (let j = 0; j < 6; j++) {
        const u = 0.069 + j * 0.066
        const y = 4.9 + 0.39 * u
        for (const d of [-1, 1]) {
          const angle = k * (0.35 + d * 0.64)
          const x = k * (u + 0.037),
            h = y + 0.017 + d * 0.031
          boss(x, h, 7.691, 0.063, 0.021, 0.019, angle, gilt)
          boss(x, h, 7.701, 0.055, 0.014, 0.014, angle, tar)
        }
      }
    }
    for (const k of [-1, 0, 1]) {
      boss(0.079 * k, 5.083, 7.732, 0.064, 0.072, 0.064, -k * 0.52, [0.313, 0.016, 0.011])
      bead(
        [
          P(k * 0.081, 5.009, 7.792),
          P(k * 0.142, 5.092, 7.774),
          P(k * 0.105, 5.15, 7.771),
          P(0, 5.172, 7.762),
        ],
        0.011,
        gilt,
        18
      )
    }
    for (const [y, r, c] of [
      [5.007, 0.02, [0.83, 0.703, 0.482]],
      [5.034, 0.011, gilt],
      [5.066, 0.008, light],
    ]) {
      bead(
        [
          P(-0.107, y, 7.725),
          P(-0.084, y + 0.006, 7.779),
          P(0, y + 0.009, 7.798),
          P(0.084, y + 0.006, 7.779),
          P(0.107, y, 7.725),
        ],
        r,
        c,
        22
      )
    }
    for (let j = -3; j <= 3; j++) ball(P(j * 0.029, 5.059, 7.806 - j * j * 0.0024), 0.01, light)
    boss(0, 5.051, 7.744, 0.117, 0.03, 0.061, 0, gilt)
    for (const k of [-1, 0, 1]) {
      boss(k * 0.036, 4.956, 7.691, 0.016, 0.047, 0.019, -k * 0.58, gilt)
      boss(k * 0.036, 4.956, 7.702, 0.011, 0.037, 0.015, -k * 0.58, tar)
    }
    ball(P(0, 5.177, 7.758), 0.022, gilt)
    rod(P(0, 5.186, 7.758), P(0, 5.24, 7.758), 0.009, gilt)
    rod(P(-0.022, 5.219, 7.758), P(0.022, 5.219, 7.758), 0.008, gilt)
    B.canopies++
  }
  const blue = [0.025, 0.069, 0.182]
  const p = paint.attributes.position
  const parts = components(paint)
  // Retire the blind rings and painted plugs before boring the bow.
  const blind = parts.filter(
    (b) =>
      b.mid[0] > 27.9 &&
      b.mid[0] < 28.5 &&
      Math.abs(b.mid[1] - 3.9) < 0.06 &&
      Math.abs(b.mid[2]) < 2 &&
      [52, 196].includes(b.faces.length) &&
      b.size[1] > 0.35 &&
      b.size[1] < 0.754
  )
  if (blind.length !== 8) throw Error('Check original hawse liners')
  const rails = parts.filter(
    (b) => b.mid[0] > 27 && b.mid[1] < 10 && b.size[0] > 5 && b.size[0] < 8 && Math.abs(b.mid[2]) > 1.5
  )

  for (const s of [-1, 1]) {
    const beams = rails.filter((b) => b.mid[2] * s > 0).sort((a, b) => a.mid[1] - b.mid[1])
    if (beams.length !== 5) continue
    // The eight rectangular head timbers already land on all three
    // sweeps. Dress their seaward faces instead of layering a second
    // set of round stiles between them.
    const posts = parts.filter(
      (b) =>
        b.mid[0] > 26.5 &&
        b.mid[1] > 6 &&
        b.mid[1] < 8 &&
        b.mid[2] * s > 0.5 &&
        b.size[0] < 1 &&
        b.size[1] > 1.4 &&
        b.faces.length === 12 &&
        Math.abs(b.r - 0.1265) < 0.001
    )
    for (const post of posts) {
      const pts = [...new Set(post.faces.flatMap((j) => [0, 1, 2].map((k) => paint.index.getX(j + k))))].map(
        (i) => V().fromBufferAttribute(p, i)
      )
      const end = (sign) => {
        const vs = pts.filter((v) => (v.y - post.mid[1]) * sign > 0)
        const out = vs
          .filter((v) => s * v.z > Math.max(...vs.map((q) => s * q.z)) - 0.03)
          .sort((a, b) => a.x - b.x)
        return [out[0], out.at(-1)]
      }
      const [a, b] = end(-1),
        [c, d] = end(1)
      const axis = b.clone().sub(a).normalize(),
        up = c.clone().sub(a).normalize()
      const face = axis.clone().cross(up).normalize().multiplyScalar(s)
      const center = a.clone().lerp(d, 0.5)
      for (const [width, depth, tint] of [
        [0.154, 0.002, buff],
        [0.089, 0.014, blue],
      ]) {
        const strip = new RoundedBoxGeometry(width, c.distanceTo(a), 0.02, 1, 0.004)
        strip.applyMatrix4(
          new T.Matrix4()
            .makeBasis(axis, up, axis.clone().cross(up))
            .setPosition(center.clone().addScaledVector(face, depth))
        )
        add(strip, tint)
      }
      for (const t of [0.075, 0.46, 0.9])
        ball(a.clone().lerp(c, t).addScaledVector(axis, 0.065).addScaledVector(face, 0.021), 0.018, iron)
      B.heads++
    }
    for (const b of beams.slice(0, 2)) {
      const height = b.mid[1] < 5 ? 0.26 : 0.22
      const sections = outerCorners(paint, b, height, 0.3)
      bead(
        sections.map((p) => p.mid),
        0.043,
        buff,
        64
      )
    }
    for (const b of beams.slice(2)) {
      const top = b.mid[1] > 8
      const sections = outerCorners(paint, b, top ? 0.26 : 0.18)
      for (const t of [0.1, 0.9])
        bead(
          sections.map(({ a, d }) => a.clone().lerp(d, t)),
          top ? 0.032 : 0.016,
          buff,
          72
        )
      if (top) {
        bead(
          sections.map(({ mid }) => mid),
          0.064,
          buff,
          72
        )
        bead(
          sections.map(({ mid }) => mid.clone().add(V(0, 0, s * 0.057))),
          0.025,
          blue,
          72
        )
      }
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
  // Retire the original rectangular headers that would fill the arch.
  const headers = parts.filter(
    (b) =>
      Math.abs(b.mid[0] - 3) < 0.002 &&
      Math.abs(Math.abs(b.mid[2]) - 7.68) < 0.03 &&
      Math.abs(b.size[1] - 0.12) < 0.002 &&
      ((Math.abs(b.mid[1] - 5.19) < 0.002 && Math.abs(b.size[0] - 1.4) < 0.003) ||
        (Math.abs(b.mid[1] - 5.07) < 0.002 && Math.abs(b.size[0] - 1.7) < 0.003))
  )
  B.headers = headers.length
  // The moulding crosses both entry ports. Cut only the two spans
  // centered on each opening and seat their ends in the jambs.
  const breaks = []
  for (const rail of parts) {
    if (rail.size[0] < 50 || Math.abs(rail.mid[1] - 5.557) > 0.01) continue
    const ends = new Set()
    const faces = rail.faces.filter((i) => {
      const indices = [0, 1, 2].map((j) => paint.index.getX(i + j))
      if (sailing && p.getZ(indices[0]) > 0) return false
      if (!indices.every((j) => Math.abs(p.getX(j) - 3) < 0.5 && Math.abs(p.getY(j) - 4.71) < 0.06))
        return false
      for (const j of indices) if (Math.abs(p.getX(j) - 3) > 0.35) ends.add(j)
      return true
    })
    if (!faces.length) continue
    for (const j of ends) p.setX(j, 3 + Math.sign(p.getX(j) - 3) * 0.678)
    breaks.push({ faces })
  }
  B.entryCuts = breaks.map((part) => part.faces.length)
  const surround = sailing
    ? parts.filter(
        ({ mid: [x, y, z], size: [w, h] }) =>
          z > 7.3 &&
          ((Math.abs(x - 3) < 0.002 && Math.abs(y - 2.92) < 0.003 && Math.abs(w - 1.7) < 0.003) ||
            (Math.abs(Math.abs(x - 3) - 0.62) < 0.003 &&
              Math.abs(y - 3.93) < 0.003 &&
              Math.abs(h - 2.05) < 0.003))
      )
    : []
  if (sailing && surround.length !== 3) throw Error('Check starboard entry frame')
  replaceParts(paint, [...headers, ...breaks, ...surround, ...blind], () => true)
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
}
// Carry the survey spine right through each hawse. Both cables use
// the same continuous laid section as the other fixed heavy cordage.
export function anchorCables(F) {
  const cables = []
  for (const s of [-1, 1]) {
    const pts = []
    for (let j = 0; j < F.length; j += 12)
      if (anchorSegment(F, j) && F[j + 2] * s > 0) {
        if (!pts.length) pts.push(V(F[j], F[j + 1], F[j + 2]))
        pts.push(V(F[j + 4], F[j + 5], F[j + 6]))
      }
    if (pts.length < 10) continue
    // The old first segment stopped inside the after arc of the ring.
    // Bring the standing part up through the eye, leaving the after arc
    // free for the iron hook. Fold the end down the forward side.
    const eye = [
      [27.39, 8.58, 6.7],
      [27.44, 8.87, 6.61],
      [27.48, 9.22, 6.5],
      [27.422, 9.46, 6.47],
      [27.27, 9.551, 6.46],
      [27.12, 9.505, 6.46],
      [27.057, 9.34, 6.47],
      [27.069, 9.08, 6.55],
      [27.123, 8.82, 6.63],
      [27.17, 8.56, 6.71],
    ]
    pts.splice(0, 6, ...eye.map(([x, y, z]) => V(x, y, s * z)))
    leadIntoHawse(pts, s)
    const curve = new T.CatmullRomCurve3(pts)
    cables.push({ curve, samples: Math.ceil(curve.getLength() * 21), gauge: 0.105 })
  }
  return cables
}
function seizeCable(curve, { line, rod }) {
  const [tail, lead] = curve.points
  const skin = [0.097, 0.056, 0.029]
  rod(tail, tail.clone().lerp(lead, 0.027), 0.097, skin, 'cloth', 18)
  // Wind successive turns round the outside of both parts. Use the
  // centreline of each leg so the binding follows their different slopes.
  const v = V(0, Math.sign(tail.z) * 0.31, 1).normalize()
  for (const base of [0.01, 0.174]) {
    const turns = []
    for (let i = 0; i <= 5 * 24; i++) {
      const h = base + (i / 24) * 0.022
      const p = tail.clone().lerp(lead, h / (lead.y - tail.y))
      const q = curve.points[9].clone().lerp(curve.points[8], (h + 0.02) / 0.26)
      const u = p.clone().sub(q).normalize()
      const a = ((i % 24) * Math.PI) / 12
      const c = Math.cos(a)
      turns.push(
        (c >= 0 ? p : q)
          .clone()
          .addScaledVector(u, c * 0.111)
          .addScaledVector(v, 0.111 * Math.sin(a))
      )
    }
    line(turns, 0.0117, skin, 'cloth', 210)
  }
}
export function anchorSegment(F, i) {
  return Math.abs(F[i + 3] - 0.105) < 0.0001 && F[i] > 19 && F[i + 1] < 10
}
