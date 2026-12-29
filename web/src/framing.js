import * as T from 'three/webgpu'
import { deckY } from './deckLevel.js'
import { pillarStations } from './pillarStations.js'

// 2019 tour, middle deck at 00:58 and lower deck at 52:18. Only the
// construction is taken from the views. The cream paint follows the existing
// beams. The exact 1805 colour and scantlings of these members are unknown.
const wash = [0.62, 0.57, 0.45]
const fastener = [0.36, 0.315, 0.235]

// At these stations the securing lines of the handspikes land beside
// the original narrow knees. Keep the smaller pattern on that side.
const crowded = [
  [2.9, -2.44, -1],
  [5.1, -10.91, -1],
  [5.1, -3.994, -1],
  [7.25, -15.471, 0],
  [7.25, -8.506, 1],
  [7.25, -5.023, -1],
]

// Keep the short Blender patterns over gunports and the cabin joinery.
// Shape the longer crooks in the plane of each existing beam, following
// its crown at the head and the tumblehome of the lining down to the toe.
export function hangingKnee(b, shop, liningAt, tables = []) {
  const [x, , z] = b.mid,
    top = b.hi[1],
    side = Math.sign(z),
    radius = Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) + 1
  if (x < -20 || x > 20) return false
  const level = [2.9, 5.1, 7.25].find((l) => Math.abs(deckY(x, l, radius) - top - 0.28) < 0.04)
  if (!level) return false
  // The present viewer has an entry at this station. A shortened
  // hanging knee would turn back on itself and breach the doorway.
  const entry = level === 5.1 && Math.abs(x - 3) < 0.78
  if (!entry && b.size[1] < 1) return false
  // Frame centres drift toward the side tackles in the after lower
  // battery and at the forward end of the quarterdeck.
  if ((level === 2.9 && x < -7) || (level === 7.25 && x > -2 && x < 1)) return false
  if (crowded.some(([l, at, s]) => l === level && (!s || s === side) && Math.abs(x - at) < 0.01)) return false
  let drop = entry ? 0.152 : level === 7.25 ? 1.28 : 1.4
  // Leave room for the suspended board and the mess kid on it. At
  // these stations the full hanging pattern would pierce the table.
  for (const table of tables) {
    if (Math.abs(x - table.mid[0]) > 0.45 || Math.sign(table.mid[2]) !== side) continue
    const gap = top - table.hi[1]
    if (gap > 1 && gap < 1.78) drop = Math.min(drop, gap - 0.265)
  }
  const skirt = []
  for (let j = 0; j <= 7; j++) {
    const y = top - (drop * j) / 7
    const samples = [-0.17, 0, 0.17].map((u) => liningAt(x + u, y, side))
    if (samples.some((r) => r < 4 || Math.abs(r - radius) > 0.68)) return false
    skirt.push(samples[1])
  }
  const station = (d) => {
    const u = Math.max(0, Math.min(7, (d / drop) * 7))
    const j = Math.min(6, Math.floor(u))
    return T.MathUtils.lerp(skirt[j], skirt[j + 1], u - j)
  }
  // Work in horizontal inset from the beam end and vertical drop. Fit the
  // back of the timber into the lining without stretching the visible bevel.
  const back = (d) => radius - station(d)
  const curve = new T.Shape()
  curve.moveTo(back(0) - 0.026, 0)
  if (entry) {
    curve.lineTo(0.67, 0)
    curve.lineTo(0.67, 0.067)
    curve.quadraticCurveTo(0.655, 0.082, 0.599, 0.089)
    curve.lineTo(0.036, drop)
  } else {
    curve.lineTo(1.06, 0)
    curve.lineTo(1.06, 0.095)
    curve.quadraticCurveTo(1.05, 0.121, 0.959, 0.134)
    curve.bezierCurveTo(0.4, 0.216, back(drop) + 0.27, drop - 0.32, back(drop) + 0.19, drop - 0.065)
    curve.lineTo(back(drop) + 0.151, drop)
  }
  for (let j = 7; j >= 1; j--) curve.lineTo(radius - skirt[j] - 0.026, (drop * j) / 7)
  curve.closePath()
  const depth = 0.218
  const g = new T.ExtrudeGeometry(curve, {
    depth,
    curveSegments: 10,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  })
  const crown = (inset) => top + (0.16 * inset * (2 * radius - inset)) / 7.5 ** 2
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i)
    p.setXYZ(i, x - side * (p.getZ(i) - depth / 2), crown(u) - p.getY(i), side * (radius - u))
  }
  g.computeVertexNormals()
  shop.part('paint', g, wash, 0.46, 0, 0.074)
  // Slightly proud, painted bolt heads. The shanks join both cheeks.
  const bolts = entry
    ? [
        [0.08, 0.075],
        [0.49, 0.052],
      ]
    : [
        [0.77, 0.072],
        [0.28, 0.157],
        [back(0.55) + 0.133, 0.55],
        [back(drop - 0.19) + 0.088, drop - 0.19],
      ]
  for (const [u, d] of bolts) {
    const pin = new T.CylinderGeometry(0.025, 0.025, 0.253, 10)
      .rotateZ(Math.PI / 2)
      .translate(x, crown(u) - d, side * (radius - u))
    shop.part('paint', pin, fastener, 0.45, 0, 0.06)
  }
  return true
}

// Frame dimensions and bay counts follow scripts/interior.py, beams().
// End the upper battery grid at the waist. Leave the open skid beams alone.
const runs = [
  ['MGD', -26.8, 25.4],
  ['UGD', -28.2, 25.4],
  ['QD', -29.4, 0.2],
  ['QD', 12.8, 24.8],
]

// Sweep a six-sided section along the cambered deckhead. Cut both lower
// arrises, leaving a narrow highlight on either side of the flat underside.
function timber(across, level, at, start, end, width, height) {
  const w = width / 2,
    r = width * 0.067,
    section = [
      [-w, 0.031],
      [-w, height - r],
      [r - w, height],
      [w - r, height],
      [w, height - r],
      [w, 0.031],
    ]
  const pos = [],
    indices = []
  for (const t of [start, end]) {
    for (const [u, h] of section) {
      const x = across ? at + u : t,
        z = across ? t : at - u
      pos.push(x, deckY(x, level, z) - h, z)
    }
  }
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6
    indices.push(i, next, next + 6, i, next + 6, i + 6)
    if (i > 0 && i < 5) indices.push(0, i + 1, i, 6, i + 6, i + 7)
  }
  const g = new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    .setIndex(indices)
    .toNonIndexed()
  g.computeVertexNormals()
  return g
}

export function framing({ J, liningAt, add }) {
  const stats = { carlings: 0, ledges: 0 }
  for (const [over, from, to] of runs) {
    const level = J.decks[over],
      count = Math.floor((to - from) / 1.7),
      step = (to - from) / count
    const holes = {
      MGD: Object.values(J.hatches),
      UGD: [J.hatches.aft, J.hatches.fwd],
      QD: [J.hatches.aft],
    }[over]
    for (let i = 0; i < count; i++) {
      const x0 = from + step * i,
        x1 = x0 + step
      if (x0 < -20 || x1 > 22) continue
      const stations = [1.47, 3.36, 5.16]
      for (const side of [-1, 1]) {
        for (const z of stations) {
          const g = timber(false, level, side * z, x0 + 0.146, x1 - 0.146, 0.168, 0.211)
          add('paint', g, wash, 0.46, 0.07)
          stats.carlings++
        }
      }
      for (const j of [1, 2, 3]) {
        const x = x0 + (step * j) / 4
        function ledge(a, b) {
          if (b - a < 0.1) return
          const g = timber(true, level, x, a, b, 0.106, 0.151)
          add('paint', g, wash, -0.43, 0.067)
          stats.ledges++
        }
        const clear =
          !holes.some(([a, b]) => x > a - 0.21 && x < b + 0.21) &&
          !J.masts.some((m) => Math.abs(m.x - x) < 1.05) &&
          !Object.values(J.capstans).some((a) => Math.abs(a - x) < 0.88)
        if (clear) ledge(-stations[0] + 0.081, stations[0] - 0.081)
        for (const side of [-1, 1]) {
          const wall = liningAt(x, deckY(x, level, 6.5) - 0.11, side)
          const stops = [...stations, wall + 0.11]
          for (let k = 1; k < stops.length; k++) {
            const a = stops[k - 1] + 0.081,
              b = stops[k] - 0.081
            if (side === 1) ledge(a, b)
            else ledge(-b, -a)
          }
        }
      }
    }
  }
  return stats
}

// Square shoulders beneath the beams, a turned shaft between the shoulders
// and a shoe at the deck. Colours vary on the ship today. Retain a pale
// finish consistent with the existing knees instead of dating that repaint.
export function hatchPillars(add) {
  let count = 0
  pillarStations((x, z, floor, overhead) => {
    const base = deckY(x, floor, z)
    const h = deckY(x, overhead, z) - base - 0.241
    const block = (w, y, d, l, c) => {
      add('paint', new T.BoxGeometry(w, d, l).translate(x, base + y, z), c, 0.44, 0.07)
    }
    const shoe = [0.042, 0.036, 0.028]
    block(0.237, 0.028, 0.074, 0.237, shoe)
    block(0.206, 0.218, 0.314, 0.206, wash)
    block(0.217, h - 0.095, 0.25, 0.217, wash)
    block(0.357, h + 0.006, 0.096, 0.254, wash)
    const profile = [
      [0.099, 0.366],
      [0.105, 0.376],
      [0.105, 0.393],
      [0.091, 0.403],
      [0.085, 0.416],
      [0.083, 0.424],
      [0.092, 0.431],
      [0.092, 0.446],
      [0.081, 0.46],
      [0.093, h * 0.46],
      [0.084, h * 0.67],
      [0.072, h - 0.384],
      [0.073, h - 0.36],
      [0.084, h - 0.349],
      [0.092, h - 0.34],
      [0.092, h - 0.323],
      [0.08, h - 0.313],
      [0.079, h - 0.293],
      [0.095, h - 0.278],
      [0.107, h - 0.255],
      [0.107, h - 0.214],
    ]
    const shaft = new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      20
    )
    add('paint', shaft.translate(x, base, z), wash, 0.42, 0.07)
    count++
  })
  return count
}
