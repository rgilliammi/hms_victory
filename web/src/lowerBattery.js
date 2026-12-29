import * as T from 'three'
import { openTimber } from './openTimber.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// At sea the anchor cable goes to the tier. The smaller messenger, used
// to heave the anchor, was the line that took turns round the capstan.
// Study views 091126 and 095350 inform the attachments and chafe gear.
const V = (...p) => new T.Vector3(...p)
const iron = [0.029, 0.025, 0.021]
const black = [0.025, 0.019, 0.014]
const oak = [0.105, 0.042, 0.017]
const linen = [0.46, 0.376, 0.25]
const UP = V(0, 1, 0)

function jacket(centres, first, last, add) {
  const curve = new T.CatmullRomCurve3(centres.slice(first, last + 1))
  const length = curve.getLength()
  const n = Math.ceil(length * 76),
    k = 32
  const cloth = new T.TubeGeometry(curve, n, 0.102, k)
  const { position, normal } = cloth.attributes
  const seam = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const run = t * length
    const edge = Math.min(run, length - run)
    const fold = 0.002 * Math.exp(-(((edge - 0.012) / 0.008) ** 2))
    for (let j = 0; j <= k; j++) {
      const a = (2 * Math.PI * j) / k
      const b = i * (k + 1) + j
      const v = V().fromBufferAttribute(position, b)
      const ripple =
        0.0012 * Math.sin(4 * a + 2 * Math.sin(run * 8)) +
        0.0013 * Math.sin(39 * run + Math.sin(2 * a)) +
        0.0007 * Math.cos(run * 87 + a)
      v.addScaledVector(V().fromBufferAttribute(normal, b), ripple + fold)
      position.setXYZ(b, v.x, v.y, v.z)
      if (j === 10) seam.push(v)
    }
  }
  cloth.computeVertexNormals()
  add('cloth', cloth, linen, 0.84, 0.09)
  add('cloth', new T.TubeGeometry(new T.CatmullRomCurve3(seam), n, 0.0028, 5), [0.32, 0.248, 0.145], 0.79)
  for (const t of [0, 1]) {
    // Turn the hem under and seize it. Each turn lies in the plane
    // normal to the local cable, including where it bends over the lip.
    for (let j = -1; j < 4; j++) {
      const s = Math.abs(t - (j < 0 ? 0.004 : 0.029 + j * 0.009) / length)
      const axis = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), curve.getTangentAt(s))
      const g = new T.TorusGeometry(j < 0 ? 0.092 : 0.104, j < 0 ? 0.012 : 0.0052, 7, k)
        .applyQuaternion(axis)
        .translate(...curve.getPointAt(s).toArray())
      add('cloth', g, j < 0 ? linen : [0.226, 0.161, 0.089], 0.79)
    }
  }
}

function dressCable(mesh, deckY, level, hatch, add, foundry, lining) {
  const geo = mesh.geometry
  const { path } = geo.parameters
  if (path.points[0].y < 0) return false
  const { n, k } = mesh.userData.cableGrid
  const { position, color, uv1 } = geo.attributes
  const side = Math.sign(path.points[0].z)
  // Bore the manger at the actual cable centre and fit timber chafe liners.
  let a = 0,
    b = 1
  for (let i = 0; i < 20; i++) {
    const t = (a + b) / 2
    if (path.getPointAt(t).x > 23.4) a = t
    else b = t
  }
  const bore = path.getPointAt(a)
  if (Math.abs(bore.x - 23.4) < 0.002) {
    // Include the slope through both faces, plus the surface of the laid strands.
    const section = new T.Box3()
    for (let i = 0; i < position.count; i++)
      if (Math.abs(position.getX(i) - 23.4) < 0.16)
        section.expandByPoint(new T.Vector3().fromBufferAttribute(position, i))
    if (section.isEmpty()) throw Error('Missing manger section')
    const { y, z } = section.getCenter(new T.Vector3())
    const dy = Math.max(0.154, (section.max.y - section.min.y) / 2 + 0.035)
    const dz = Math.max(0.154, (section.max.z - section.min.z) / 2 + 0.035)
    openTimber(lining, [
      [
        [23.3, y - dy, z - dz],
        [23.5, y + dy, z + dz],
      ],
    ])
    for (const s of [-1, 1]) {
      add(
        'wood',
        new T.BoxGeometry(0.226, 0.052, 2 * dz + 0.104).translate(23.4, y + s * (dy + 0.026), z),
        oak,
        0.58,
        0.18
      )
      add(
        'wood',
        new T.BoxGeometry(0.226, dy * 2, 0.052).translate(23.4, y, z + s * (dz + 0.026)),
        oak,
        0.58,
        0.18
      )
      for (const sign of [-1, 1]) {
        const pin = new T.CylinderGeometry(0.014, 0.014, 0.238, 10).rotateZ(Math.PI / 2)
        add(
          'metal',
          pin.translate(23.4, y + s * (dy + 0.026), z + sign * (dz + 0.019)),
          iron,
          0.48,
          0.1,
          0.55
        )
      }
    }
  }
  const lip = deckY((hatch[0] + hatch[1]) / 2, level) + 0.2
  const before = []
  for (let i = 0; i <= n; i++) {
    const v = path.getPointAt(i / n)
    before.push(v)
    if (v.y < 0.235) break
  }
  const centres = before.slice()
  const start = before.findIndex((p) => p.x < 15.4)
  const finish = before.length - 1
  const plank = (x, z, h) => V(x, deckY(x, level, z) + h, side * z)
  // Rise over the coaming instead of cutting through it. Anchor the
  // correction on the two unmodified rows, retaining the original
  // closed tube, its row count, both coils and the Orlop lead.
  const fair = new T.CatmullRomCurve3([
    before[start],
    plank(14.55, 1.648, 0.168),
    plank(13.6, 1.699, 0.102),
    plank(12.15, 1.706, 0.098),
    plank(10.24, 1.659, 0.101),
    plank(9.42, 1.562, 0.127),
    plank(8.44, 1.368, 0.213),
    V(7.81, lip + 0.075, side * 1.145),
    V(7.39, lip + 0.104, side * 0.995),
    V(7.195, lip + 0.104, side * 0.923),
    V(7.086, lip + 0.089, side * 0.887),
    V(7.001, lip - 0.012, side * 0.852),
    V(6.978, lip - 0.239, side * 0.826),
    V(6.967, 0.384, side * 0.81),
    before[finish],
  ])
  for (let i = start + 1; i < finish; i++) {
    const p = fair.getPointAt((i - start) / (finish - start))
    if (p.x > 8) p.y = Math.max(p.y, deckY(p.x, level, p.z) + 0.0975)
    centres[i] = p
  }
  const rotation = new T.Quaternion()
  const v = V()
  const turns = path.getLength() * 4.6
  // Positive phases keep the portable export's inverse metal channel
  // saturated. On foundry only, shift by whole repeats to stay below
  // the trial gun's special yarn flag at 19 radians.
  const phaseBase = foundry ? Math.ceil((turns * finish) / n / 3) * 3 : -3
  let run = 0
  for (let i = 0; i <= finish; i++) {
    if (i) run += centres[i].distanceTo(centres[i - 1])
    if (i > start && i < finish) {
      const tangent = centres[i + 1]
        .clone()
        .sub(centres[i - 1])
        .normalize()
      rotation.setFromUnitVectors(geo.tangents[i], tangent)
    }
    for (let j = 0; j <= k; j++) {
      const a = i * (k + 1) + j
      if (i > start && i < finish) {
        v.fromBufferAttribute(position, a).sub(before[i]).applyQuaternion(rotation).add(centres[i])
        position.setXYZ(a, v.x, v.y, v.z)
      }
      // The cloth shader uses the same negative roughness convention as
      // the breeching. Keep its yarn relief registered to the three flutes.
      const phase = 2 * Math.PI * ((3 * j) / k + (i / n) * turns - phaseBase) - Math.PI / 2
      const shade = 0.89 + 0.108 * Math.sin(phase / 3 + run * 0.75)
      const valley = 1 - 0.27 * Math.pow(0.5 + 0.5 * Math.cos(phase), 2)
      const m = (shade + 0.056 * Math.cos(phase * 5 + run * 4)) * valley
      color.setXYZ(a, 0.738 * m, 0.694 * m, 0.606 * m)
      uv1.setXY(a, -1 - run, phase)
    }
  }
  position.needsUpdate = color.needsUpdate = uv1.needsUpdate = true
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  const row = (x) => centres.findIndex((p) => p.x < x)
  // Carry the after seizing clear of the riding bitt even when a longer
  // hawse lead shifts the last tube ring by a full sample (30 mm).
  jacket(centres, row(19.43), row(18.2), add)
  jacket(
    centres,
    row(8.11),
    centres.findIndex((p) => p.x < 7 && p.y < 0.56),
    add
  )
  return true
}

// The ladder stringers sit at half the clear width less 175 mm. Keep
// both ends open, especially the turn to port on the middle gun deck.
function handrails(hatch, from, to, forward, deckY, add) {
  const [a, b, w] = hatch
  const x0 = forward ? b - 0.15 : a + 0.15
  const x1 = forward ? a + 0.05 : b - 0.05
  for (const s of [-1, 1]) {
    const z = s * (w - 0.175)
    const y0 = deckY(x0, from, z),
      y1 = deckY(x1, to, z)
    const end = forward && s === -1 && to === 2.9 ? 0.78 : 0.94
    const point = (t, h) => V(x0 + t * (x1 - x0), y0 + t * (y1 - y0) + h, z)
    const bar = (p, q, r, colour, type = 'metal') => {
      const dir = q.clone().sub(p)
      const half = dir.length() / 2
      const g =
        type === 'wood'
          ? new T.LatheGeometry(
              [
                [0, -half],
                [0.021, -half],
                [0.028, -half + 0.004],
                [r, -half + 0.012],
                [r, half - 0.012],
                [0.028, half - 0.004],
                [0.021, half],
                [0, half],
              ].map(([radius, h]) => new T.Vector2(radius, h)),
              20
            )
          : new T.CylinderGeometry(r, r, 2 * half, 12)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, dir.normalize())).translate(
        ...p.clone().lerp(q, 0.5).toArray()
      )
      add(type, g, colour, type === 'metal' ? 0.36 : 0.39, 0.065, type === 'metal' ? 0.62 : 0)
    }
    const lo = 0.093
    bar(point(lo - 0.033, 0.737), point(end + 0.032, 0.737), 0.031, oak, 'wood')
    bar(point(lo - 0.023, 0.69), point(end + 0.022, 0.69), 0.012, black)
    for (let j = 0; j <= 3; j++) {
      const t = lo + ((end - lo) * j) / 3
      bar(point(t, 0.04), point(t, 0.712), 0.0135, iron)
      bar(point(t, 0.077), point(t, 0.214), 0.021, iron)
      bar(point(t, 0.662), point(t, 0.709), 0.019, iron)
      const plate = new RoundedBoxGeometry(0.038, 0.16, 0.007, 1, 0.002).translate(
        ...point(t, 0.005)
          .add(V(0, 0, s * 0.028))
          .toArray()
      )
      add('metal', plate, iron, 0.43, 0.056, 0.61)
      for (const h of [-0.052, 0.062]) {
        const bolt = new T.CylinderGeometry(0.016, 0.02, 0.012, 8).rotateX((Math.PI * s) / 2).translate(
          ...point(t, h)
            .add(V(0, 0, s * 0.034))
            .toArray()
        )
        add('metal', bolt, iron, 0.41, 0.06, 0.64)
      }
    }
  }
}

// Survey places shot on a common shelf height at two hatch sizes. On
// the main hatch the shelf coincides with the oak coaming and almost
// buries the shot. Seat that row on the lip and retain the aft row
// beside the ladder. Only accept complete original rows before moving any.
function garlands(body, M, deckY, add, J) {
  const level = J.decks.LGD
  const rows = []
  const [lo, hi] = J.hatches.main
  const top = deckY((lo + hi) / 2, level) + 0.2
  for (const side of [-1, 1]) {
    for (const [a, b, z, main] of [
      [4.04, 7.12, 1.31, true],
      [-9.36, -7.15, 1.095, false],
    ]) {
      const count = Math.floor((b - a) / 0.184)
      const pitch = (b - a) / count
      const cells = Array.from({ length: count }, (_, i) => {
        const x = a + (i + 0.5) * pitch
        return { x, y: deckY(x, level, z) + 0.134 }
      })
      rows.push({ a, b, z: side * z, main, side, pitch, cells })
    }
  }
  const size = 24 * 15 * 6 // non-indexed sphere from survey()
  for (const mesh of body.children) {
    if (!mesh.userData.decorative || mesh.material !== M.metal || mesh.geometry.index) continue
    const { position: p, color: c } = mesh.geometry.attributes
    for (let i = 0; i + size <= p.count; i += 3) {
      if (Math.abs(c.getX(i) ** 2 - 0.032) > 0.00001 || p.getY(i) > 1.5 || p.getY(i) < 0.72) continue
      const x = p.getX(i)
      const row = rows.find((r) => x >= r.a && x < r.b && Math.abs(p.getZ(i) - r.z) < 0.075)
      if (!row) continue
      const cell = row.cells[Math.floor((x - row.a) / row.pitch)]
      if (!cell || cell.mesh) continue
      let verified = true
      for (let j = i; j < i + size; j++) {
        const r2 = (p.getX(j) - cell.x) ** 2 + (p.getY(j) - cell.y) ** 2 + (p.getZ(j) - row.z) ** 2
        if (Math.abs(r2 - 0.074 ** 2) > 0.000001) {
          verified = false
          break
        }
      }
      if (verified) {
        cell.mesh = mesh
        cell.first = i
        i += size - 3
      }
    }
  }
  const changed = new Set()
  let count = 0
  for (const { a, b, z, side, main, cells } of rows) {
    if (cells.some((cell) => !cell.mesh)) continue
    const atZ = main ? side * 1.275 : z
    const shelf = (x) => (main ? top + 0.038 : deckY(x, level, z) + 0.09)
    const timber = (width, height, depth, offset) => {
      const g = new RoundedBoxGeometry(b - a + 0.016, height, width, 1, 0.005)
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j) + (a + b) / 2
        p.setXYZ(j, x, p.getY(j) + shelf(x) + offset, p.getZ(j) + side * depth)
      }
      add('paint', g, black, 0.47, 0.065)
    }
    if (main) {
      timber(0.18, 0.043, 1.275, -0.021)
      timber(0.061, 0.251, 1.362, -0.128)
    } else timber(0.028, 0.09, 1.171, -0.045)
    for (const { x, y, mesh, first } of cells) {
      const { position: p, color: c, uv1 } = mesh.geometry.attributes
      const cy = main ? top + 0.094 : y
      const patina = 0.86 + 0.11 * Math.sin(91 * x + side)
      for (let i = first; i < first + size; i++) {
        const dy = p.getY(i) - y
        const v = patina * (0.72 + 0.28 * T.MathUtils.smoothstep(dy, -0.055, 0))
        p.setXYZ(i, p.getX(i), cy + dy, p.getZ(i) + atZ - z)
        c.setXYZ(i, 0.17 * v, 0.164 * v, 0.153 * v)
        uv1.setXY(i, 0.29 + 0.13 * Math.abs(Math.cos(x * 15)), 0.33)
      }
      changed.add(mesh.geometry)
      const rim = new T.TorusGeometry(main ? 0.062 : 0.069, 0.009, 7, 22)
        .rotateX(Math.PI / 2)
        .translate(x, shelf(x) + 0.005, atZ)
      add('paint', rim, [0.038, 0.031, 0.021], 0.41, 0.058)
      const bolt = new T.CylinderGeometry(0.01, 0.014, 0.009, 7)
        .rotateX((side * Math.PI) / 2)
        .translate(x, shelf(x) - (main ? 0.11 : 0.046), side * (main ? 1.395 : 1.188))
      add('metal', bolt, iron, 0.39, 0.067, 0.58)
      count++
    }
  }
  for (const geo of changed) {
    const { position, color, uv1 } = geo.attributes
    position.needsUpdate = color.needsUpdate = uv1.needsUpdate = true
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
  }
  return count
}

export function lowerBattery({ body, node, M, deckY, add, J }) {
  const { LGD, MGD, ORL } = J.decks
  const stats = { cables: 0, rails: 0, shot: 0 }
  for (const o of body.children)
    if (
      o.userData.cableGrid &&
      o.material === M.cloth &&
      dressCable(
        o,
        deckY,
        LGD,
        J.hatches.main,
        add,
        M.metalF,
        node.Static_inside.children.find((m) => m.material === M.wood).geometry
      )
    )
      stats.cables++
  for (const [lo, hi] of [
    [ORL, LGD],
    [LGD, MGD],
  ]) {
    for (const forward of [false, true]) {
      handrails(forward ? J.hatches.fwd : J.hatches.aft, lo, hi, forward, deckY, add)
      stats.rails += 2
    }
  }
  // Span the coamings and reeve the cask pendant over a fixed sheave.
  const y = deckY(5.6, LGD) + 0.2
  const timber = (x, y, z, w, h, d) =>
    add('wood', new T.BoxGeometry(w, h, d).translate(x, y, z), oak, 0.61, 0.22)
  timber(5.6, y + 0.27, 0, 0.17, 0.15, 2.42)
  for (const s of [-1, 1]) {
    timber(5.6, y + 0.011, s * 1.149, 0.183, 0.39, 0.108)
    add(
      'metal',
      new T.BoxGeometry(0.044, 0.25, 0.103).translate(5.6 + s * 0.068, y + 0.105, 0.84),
      iron,
      0.49,
      0.19,
      0.55
    )
  }
  add(
    'wood',
    new T.CylinderGeometry(0.081, 0.081, 0.11, 18).rotateZ(Math.PI / 2).translate(5.6, y + 0.072, 0.84),
    oak,
    0.44,
    0.23
  )
  // Turn the fall around a pin on the inboard face, clear of the shot garland.
  add(
    'metal',
    new T.CylinderGeometry(0.027, 0.027, 0.17, 14).rotateX(Math.PI / 2).translate(5.6, y + 0.044, 1.068),
    iron,
    0.55,
    0.18,
    0.5
  )
  add(
    'cloth',
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        V(5.6, y - 0.006, 0.75),
        V(5.6, y + 0.072, 0.75),
        V(5.6, y + 0.14, 0.776),
        V(5.6, y + 0.161, 0.84),
        V(5.6, y + 0.135, 1.008),
        ...Array.from({ length: 15 }, (_, i) =>
          V(5.6 + 0.044 * Math.sin(i * 0.65), y + 0.044 + 0.044 * Math.cos(i * 0.65), 1.012 + i * 0.005)
        ),
      ]),
      54,
      0.018,
      8
    ),
    linen,
    0.82
  )
  // Match the authored ladder pitch. The top tread ends half a tread short.
  for (const [lo, hi] of [
    [-6.15, ORL],
    [ORL, LGD],
    [LGD, MGD],
    [MGD, J.decks.UGD],
    [J.decks.UGD, J.decks.QD],
  ]) {
    for (const forward of [false, true]) {
      if (forward && hi === J.decks.QD) continue
      const [a, b, w] = forward ? J.hatches.fwd : J.hatches.aft
      const direction = forward ? -1 : 1,
        x = forward ? a + 0.05 : b - 0.05
      const top = deckY(x, hi),
        base = lo === -6.15 ? lo : deckY(forward ? b - 0.15 : a + 0.15, lo)
      const n = Math.max(7, Math.floor((top - base) / 0.25)),
        run = (b - a - 0.2) / n
      const depth = run - 0.12 + 0.068
      // Close the daylight slit below the lip down to the last authored step.
      const width = 2 * w - 0.35
      const landing = (offset, y, z, d, h, span) => {
        const g = new T.BoxGeometry(d, h, span).translate(x + direction * offset, y, z)
        g.userData.landing = true
        add('wood', g, oak, 0.61, 0.22)
      }
      landing(0.063 - depth / 2, top - 0.042, 0, depth, 0.082, width)
      const rise = (top - base) / n
      landing(0.077 - depth, top - (rise + 0.07) / 2, 0, 0.036, rise - 0.07, width)
      for (const side of [-1, 1])
        landing(0.063 - depth / 2, top - rise / 2, side * (w - 0.0875), depth, rise, 0.175)
    }
  }
  stats.shot = garlands(body, M, deckY, add, J)
  return stats
}
