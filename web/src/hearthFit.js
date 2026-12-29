import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { components, replaceParts } from './components.js'

// 081984 shows the broad side, 016317 the working face. Preserve the existing
// Brodie range, its flue, spits and fire. Drive handedness, door layout and
// vessels are interpretations within that footprint, not measured replicas.
const iron = [0.036, 0.034, 0.032],
  worn = [0.084, 0.079, 0.07],
  copper = [0.342, 0.127, 0.053],
  lip = [0.432, 0.206, 0.094],
  tin = [0.216, 0.203, 0.171]
const sides = [-1, 1]
const near = (a, b) => Math.abs(a - b) < 0.003
const turn = (profile, n = 28) =>
  new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    n
  )
const round = (w, h, d, r = 0.003) => new RoundedBoxGeometry(w, h, d, 1, r)
const ring = (r, t, n = 24) => new T.TorusGeometry(r, t, 6, n)
const journal = (r, len, n = 16) => new T.CylinderGeometry(r, r, len, n).rotateX(Math.PI / 2)

function colourPart(g, b, colour) {
  const c = g.attributes.color,
    rgb = colour.map(Math.sqrt)
  for (const f of b.faces) for (let j = 0; j < 3; j++) c.setXYZ(g.index.getX(f + j), ...rgb)
  c.needsUpdate = true
}

// Match the authored quarry tiles and bricks from details.js. Keep their
// existing joint relief. The plinth underneath is a single imported box.
function darkenBed(body, M, deck) {
  let vertices = 0
  for (const o of body?.children ?? []) {
    if (o.material !== M.paint || !o.userData.decorative || o.geometry.index) continue
    const { position: p, color: c, uv1 } = o.geometry.attributes
    if (!c || !uv1) continue
    let changed = false
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i) - deck,
        z = Math.abs(p.getZ(i))
      if (x < 15.45 || x > 18.365 || z > 1.249 || y < 0 || y > 0.194) continue
      if (!near(uv1.getX(i), 0.42) || c.getX(i) < 0.4 || c.getX(i) > 0.54) continue
      const tile = y > 0.175 && (z > 0.866 || x > 17.887)
      if (!tile && !(x > 18.343 && y < 0.176)) continue
      const shade = (tile ? 0.217 : 0.273) + (c.getX(i) - 0.47) * 0.37
      c.setXYZ(i, shade, shade * (tile ? 0.935 : 0.797), shade * (tile ? 0.897 : 0.694))
      uv1.setX(i, tile ? 0.31 : 0.49)
      vertices++
      changed = true
    }
    if (changed) c.needsUpdate = uv1.needsUpdate = true
  }
  return vertices
}

// The lower end of the sloping upper tube emerged beside the black
// uptake. Draw its foot into the throat without disturbing the deck lip.
function tuckFlue(g) {
  const p = g.attributes.position
  const pipe = components(
    g,
    (_r, _g, _b, i) =>
      Math.abs(p.getX(i) - 17) < 0.49 && Math.abs(p.getZ(i)) < 0.31 && p.getY(i) > 5.2 && p.getY(i) < 7.84
  ).find((b) => near(b.mid[0], 17) && near(b.size[1], 2.596) && near(b.size[2], 0.6))
  if (!pipe) return
  const ids = new Set(pipe.faces.flatMap((f) => [0, 1, 2].map((i) => g.index.getX(f + i))))
  for (const i of ids) {
    if (p.getY(i) > 5.29) continue
    p.setXYZ(i, 17.264 + 0.89 * (p.getX(i) - 17.1), p.getY(i) + 0.17, p.getZ(i) * 0.89)
  }
  p.needsUpdate = true
}

// Follow the existing eight shanks and their bent ferrules in passage.js.
// The old bowls were solid balls. Roll a lip around each concave pressing.
function spoons(g, parts, metal, body) {
  let count = 0
  replaceParts(g, parts, (b) => {
    const [x, y, z] = b.mid
    if (!near(x, 18.22) || !near(y, 4.991) || !near(b.size[0], 0.084) || !near(b.size[1], 0.06)) return false
    const c = b.r < 0.3 ? worn : b.g > 0.5 ? tin : copper
    const r = c === worn ? 0.041 : c === tin ? 0.036 : 0.046
    const shape = turn(
      [
        [0, -0.032],
        [0.35, -0.03],
        [0.65, -0.024],
        [0.89, -0.012],
        [1, 0],
        [0.95, 0],
        [0.845, -0.01],
        [0.64, -0.021],
        [0.35, -0.027],
        [0, -0.029],
      ],
      20
    )
      .scale(r, 1, r)
      .rotateZ(-Math.PI / 2)
    const yaw = 0.29 * Math.sin(27 * z)
    const set = (geo, col) => metal(geo.rotateY(yaw).translate(x + 0.035, 4.972, z), col)
    set(shape, c)
    set(ring(r * 0.98, 0.002, 20).rotateY(Math.PI / 2), c === copper ? lip : c)
    set(new T.SphereGeometry(0.004, 8, 5).scale(0.64, 1, 1).translate(-0.029, 0, 0), c)
    // Hook over the rack. The original top ferrule stops short of the bar.
    metal(ring(0.016, 0.004, 12).translate(18.25, 5.38, z))
    count++
    return true
  })
  // Ease the original ferrules around the convex backs of the bowls.
  // Move just this strip of the procedural tools, retaining each handle.
  const p = body?.getObjectByName?.('Coppers metal')?.geometry.attributes.position
  if (count === 8 && p) {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i)
      if (x < 18.21 || x > 18.26 || y < 4.96 || y >= 5.019 || Math.abs(p.getZ(i)) > 0.62) continue
      const t = Math.min(1, (5.019 - y) / 0.046)
      p.setX(i, x - 0.0094 * t - 0.025 * Math.sin(Math.PI * t))
    }
    p.needsUpdate = true
  }
  return count
}

// Take the spit shaft through a small grooved wheel. Two tangent runs
// extend to the smoke jack above the side shelves. The wheel rims enclose
// the return arcs. Alternate the lay of the visible oval links.
function jack(metal, shaft) {
  const [x, y] = shaft.mid,
    u = 17.25,
    v = 5.065,
    z = 1.18
  const angle = Math.atan2(v - y, u - x),
    length = Math.hypot(v - y, u - x),
    n = Math.round(length / 0.018)
  const r = 0.083
  for (const [a, b, start] of [
    [x, y, shaft.hi[2] - 0.004],
    [u, v, 0.341],
  ]) {
    metal(journal(0.016, 1.214 - start).translate(a, b, (1.214 + start) / 2))
    metal(journal(0.031, 0.07).translate(a, b, z))
    for (let i = 0; i < 3; i++)
      metal(new T.BoxGeometry(0.148, 0.014, 0.013).rotateZ((i * Math.PI) / 3).translate(a, b, z))
    metal(ring(0.075, 0.008, 32).translate(a, b, z))
    for (const sign of sides) metal(ring(r, 0.006, 32).translate(a, b, z + sign * 0.011), worn)
    metal(journal(0.019, 0.011, 6).translate(a, b, 1.217), worn)
  }
  // Strap carried by the top plate and a bearing just inboard of the pulley.
  metal(round(0.082, 0.033, 0.156).translate(u, 4.76, 0.763))
  metal(round(0.039, 0.424, 0.047).rotateX(0.805).translate(u, 4.913, 0.944))
  metal(journal(0.047, 0.077).translate(u, v, 1.098))
  metal(journal(0.041, 0.055).translate(x, y, 0.757))
  for (const sign of sides) {
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n
      const a = x + (u - x) * q - sign * r * Math.sin(angle),
        b = y + (v - y) * q + sign * r * Math.cos(angle)
      metal(
        new T.TorusGeometry(0.0068, 0.00155, 5, 10)
          .scale(1.71, 1, 1)
          .rotateX(((i % 2) * Math.PI) / 2)
          .rotateZ(angle)
          .translate(a, b, z),
        worn
      )
    }
  }
  return 2 * n
}

function doors(metal) {
  for (const s of sides) {
    // Pair of leaves between the existing taps and transverse straps.
    for (const t of sides) {
      const x = 16.89 + t * 0.159,
        a = x + t * 0.151
      metal(round(0.316, 0.268, 0.023, 0.006).translate(x, 3.887, 0.784 * s))
      for (const y of [3.803, 3.969]) {
        metal(round(0.136, 0.032, 0.009).translate(a - t * 0.043, y, 0.799 * s))
        metal(new T.CylinderGeometry(0.013, 0.013, 0.058, 12).translate(a, y, 0.804 * s), worn)
        for (const d of [0.046, 0.094])
          metal(journal(0.007, 0.006, 6).translate(a - t * d, y, 0.806 * s), worn)
      }
      metal(journal(0.021, 0.037).translate(x - t * 0.101, 3.916, 0.811 * s))
      metal(ring(0.031, 0.005).translate(x - t * 0.101, 3.887, 0.821 * s), worn)
    }
    // Bolted saddle feet on the copper cylinder, edge seams and tap collars.
    metal(
      journal(0.013, 0.014, 6)
        .rotateY(Math.PI / 2)
        .translate(17.967, 4.754, 0.498 * s),
      worn
    )
    metal(ring(0.123, 0.0029, 40).translate(17.913, 4.897, 0.673 * s), lip)
    metal(journal(0.031, 0.021).translate(17.913, 4.897, 0.742 * s), copper)
    for (const a of [16.414, 17.359]) {
      metal(journal(0.042, 0.014).translate(a, 3.911, 0.85 * s), worn)
      metal(new T.CylinderGeometry(0.026, 0.025, 0.016, 6).translate(a, 3.961, 0.902 * s), tin)
    }
  }
  // Finish the half-open firebox's shut leaf. Keep the sightline through
  // the bars to its left, leaving the existing emissive bed in place.
  for (const y of [3.762, 3.92]) {
    metal(new T.CylinderGeometry(0.014, 0.014, 0.065, 12).translate(17.992, y, -0.462), worn)
    metal(round(0.014, 0.028, 0.184).translate(17.976, y, -0.355))
    metal(
      journal(0.008, 0.008, 6)
        .rotateY(Math.PI / 2)
        .translate(17.985, y, -0.283),
      worn
    )
  }
  metal(
    journal(0.022, 0.041)
      .rotateY(Math.PI / 2)
      .translate(17.986, 3.872, -0.19)
  )
  metal(
    ring(0.034, 0.006)
      .rotateY(Math.PI / 2)
      .translate(17.999, 3.839, -0.19),
    worn
  )
}

// Return the side rail and straps around the bare end of the imported
// casting. The existing rails terminate at x=15.973, 899 mm off centre.
function back(metal) {
  const points = [
    [15.973, 4.602, -0.899],
    [15.884, 4.602, -0.899],
    [15.846, 4.602, -0.855],
    [15.846, 4.602, -0.73],
    [15.846, 4.602, 0.73],
    [15.846, 4.602, 0.855],
    [15.884, 4.602, 0.899],
    [15.973, 4.602, 0.899],
  ]
  metal(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 48, 0.019, 10))
  for (const s of sides) {
    metal(round(0.047, 1.14, 0.082).translate(15.929, 4.108, 0.734 * s))
    metal(
      journal(0.021, 0.094)
        .rotateY(Math.PI / 2)
        .translate(15.886, 4.602, 0.734 * s)
    )
    metal(ring(0.024, 0.008).translate(15.846, 4.602, 0.734 * s), worn)
  }
  for (const y of [3.72, 4.054, 4.51]) {
    metal(round(0.019, 0.057, 1.39).translate(15.943, y, 0))
    for (let i = -2; i <= 2; i++)
      metal(
        journal(0.017, 0.013, 6)
          .rotateY(Math.PI / 2)
          .translate(15.928, y, i * 0.277),
        worn
      )
  }
}

// 081984 and 019411 both show coopered tubs grouped on the hearth bed.
// Use its bare after margin, keeping the two side taps and doorways clear.
function tubs(add, metal, y) {
  for (const [x, z, r, h] of [
    [15.704, 0.555, 0.208, 0.632],
    [15.677, 0.116, 0.172, 0.374],
  ]) {
    const n = 20,
      step = (2 * Math.PI) / n
    const wood = (g, k) => add('wood', g.translate(x, y, z), [0.34 * k, 0.206 * k, 0.103 * k], 0.57, 0.092)
    wood(new T.CylinderGeometry(r * 0.8, r * 0.8, 0.024, n).translate(0, 0.028, 0), 0.68)
    wood(
      new T.CylinderGeometry(r - 0.008, 0.858 * r - 0.008, h - 0.006, n, 1, true).translate(0, h / 2, 0),
      0.35
    )
    // Separate tapered staves, bevelled end grain and a darker inside.
    const profile = [
      [0.858 * r, 0],
      [r, h - 0.004],
      [r - 0.002, h],
      [r - 0.014, h],
      [r - 0.017, h - 0.003],
      [0.858 * r - 0.017, 0],
      [0.858 * r, 0],
    ]
    for (let i = 0; i < n; i++) {
      const stave = new T.LatheGeometry(
        profile.map((p) => new T.Vector2(...p)),
        5,
        step * i,
        step - 0.003
      ).toNonIndexed()
      // The veneer finish projects horizontal grain across the entire tub.
      // Use the quieter matte surface with colour laid along each stave.
      const { uv, position } = stave.attributes
      const k = 0.91 + 0.136 * Math.sin(i * 3.72 + h * 10)
      const colour = add('paint', stave.translate(x, y, z), [0.354 * k, 0.225 * k, 0.124 * k], 0.47, 0.099)
        .attributes.color
      for (let j = 0; j < colour.count; j++) {
        const t = uv.getX(j),
          inside = uv.getY(j) > 0.51 && uv.getY(j) < 0.99
        const grain = 1 + 0.061 * Math.sin(i * 9.77 + t * 19.07)
        const shade = grain * (inside ? 0.69 : 1) * (position.getY(j) < y + 0.01 ? 0.81 : 1)
        colour.setXYZ(j, shade * colour.getX(j), shade * colour.getY(j), shade * colour.getZ(j))
      }
    }
    for (const q of [0.1, 0.56, 0.92]) {
      const a = r * (0.858 + 0.142 * q)
      metal(
        turn(
          [
            [a - 0.004, -0.016],
            [a + 0.002, -0.016],
            [a + 0.004, 0.016],
            [a - 0.004, 0.016],
          ],
          2 * n
        ).translate(x, y + h * q, z)
      )
    }
  }
}

function kettle(metal) {
  // Seated on the upper tray between its two suspension irons. Tinned
  // interior and rolled mouth, with the bail pivoting on the side lugs.
  const x = 18.041,
    y = 4.378,
    z = 0.446
  const set = (g, c) => metal(g.translate(x, y, z), c)
  set(
    turn([
      [0, 0],
      [0.077, 0],
      [0.086, 0.004],
      [0.09, 0.014],
      [0.093, 0.082],
      [0.091, 0.096],
      [0.092, 0.1],
      [0.088, 0.1],
    ]),
    copper
  )
  set(
    turn([
      [0.088, 0.1],
      [0.087, 0.095],
      [0.089, 0.082],
      [0.086, 0.015],
      [0.078, 0.005],
      [0, 0.005],
    ]),
    tin
  )
  set(
    ring(0.09, 0.003, 28)
      .rotateX(Math.PI / 2)
      .translate(0, 0.1, 0),
    lip
  )
  for (const s of sides) {
    set(round(0.032, 0.048, 0.009).translate(0, 0.084, s * 0.092), copper)
    set(journal(0.009, 0.021).translate(0, 0.098, s * 0.099), worn)
    for (const a of sides) set(journal(0.004, 0.005, 8).translate(a * 0.009, 0.072, s * 0.097), lip)
  }
  set(new T.TorusGeometry(0.101, 0.0047, 6, 28, Math.PI).rotateY(Math.PI / 2).translate(0, 0.098, 0), iron)
}

export function hearthFit({ body, node, M, add, deckY }) {
  const stats = { ladles: 0, links: 0, leaves: 0, kettles: 0, tubs: 0, clinkers: 0, tileVertices: 0 }
  const source = (m) => node.Static_inside.children.find((o) => o.material === m)?.geometry
  const g = source(M.metal),
    bed = source(M.paint)
  if (!g?.index || !bed?.index) return stats
  const station = (geo) =>
    components(geo, (_r, _g, _b, i) => {
      const p = geo.attributes.position
      return (
        Math.abs(p.getX(i) - 16.9) < 1.5 && Math.abs(p.getZ(i)) < 1.26 && Math.abs(p.getY(i) - 4.45) < 1.2
      )
    })
  const parts = station(g),
    shaft = parts.find((b) => near(b.mid[0], 18.1) && near(b.mid[1], 4.154) && near(b.size[2], 1.6))
  const core = parts.find((b) => near(b.mid[0], 16.9) && near(b.size[0], 1.9) && near(b.size[2], 1.55))
  const plinth = station(bed).find(
    (b) => near(b.size[0], 2.9) && near(b.size[2], 2.5) && near(b.mid[0], 16.9)
  )
  if (!shaft || !core || !plinth) return stats
  const deck = deckY(16.9, 2.9)
  const metal = (geo, c = iron) =>
    add('metal', geo, c, c === iron ? 0.426 : 0.28, 0.105, c === iron ? 0.46 : 0.68)
  const flue = parts.find((b) => near(b.mid[0], 17.25) && near(b.size[0], 1.1))
  if (flue) {
    colourPart(g, flue, iron)
    tuckFlue(g)
  }
  colourPart(bed, plinth, [0.088, 0.068, 0.052])
  stats.tileVertices = darkenBed(body, M, deck)
  for (const s of sides) {
    metal(round(2.866, 0.026, 0.017).translate(16.9, deck + 0.186, 1.241 * s))
    metal(round(0.018, 0.026, 2.498).translate(16.9 + 1.44 * s, deck + 0.186, 0))
  }
  stats.ladles = spoons(g, parts, metal, body)
  stats.links = jack(metal, shaft)
  doors(metal)
  stats.leaves = 4
  back(metal)
  tubs(add, metal, plinth.hi[1])
  stats.tubs = 2
  kettle(metal)
  stats.kettles = 1
  // Break up the flat glow between the bars with irregular dark fuel.
  // Keep each lump behind the outer face of the iron. No new light source.
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 10; i++) {
      const t = i * 2.71 + j * 5.12
      const lump = new T.IcosahedronGeometry(1)
        .rotateZ(t)
        .rotateX(5 * t)
        .scale(0.021, 0.021 + 0.008 * Math.sin(t), 0.039 + 0.011 * Math.cos(3 * t))
        .translate(
          17.886,
          deck + 0.409 + j * 0.051 + 0.01 * Math.sin(2 * t),
          -0.116 + i * 0.06 + 0.014 * Math.cos(t)
        )
      add('paint', lump, [0.016, 0.011, 0.009], 0.8, 0.03)
      stats.clinkers++
    }
  return stats
}
