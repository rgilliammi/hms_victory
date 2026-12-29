import * as T from 'three/webgpu'
import { swing, lampReturn } from './hanging.js'
import {
  uniform,
  attribute,
  vec2,
  vec3,
  abs,
  max,
  sin,
  cos,
  dot,
  normalize,
  pow,
  mix,
  clamp,
  smoothstep,
  positionGeometry,
  normalGeometry,
  normalWorld,
  normalView,
  positionWorld,
  cameraPosition,
  screenUV,
  length,
  varying,
} from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paneTexture } from './paneTexture.js'
import { workshop } from './battery.js'
import { chartTableY } from './cabinDetails.js'
import { components, replaceParts } from './components.js'
import { S } from './sky.js'
const V = (...v) => new T.Vector3(...v)
function lathe(x, y, z, profile, n = 40) {
  return new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    n
  ).translate(x, y, z)
}
function data(g, key, values) {
  const a = new Float32Array(g.attributes.position.count * values.length)
  for (let i = 0; i < a.length; i += values.length) a.set(values, i)
  g.setAttribute(key, new T.BufferAttribute(a, values.length))
}
const brass = [0.59, 0.316, 0.073],
  char = [0.019, 0.012, 0.008],
  wax = [0.82, 0.645, 0.366]
// An interpreted, shielded light at the head of the starboard ladder.
// Bed the iron socket on the existing rail, above a vertical stanchion.
export const watchLights = [
  [12.4, 9.496, 3.164, 8.567],
  [0.6, 9.462, 3.504, 8.451],
]
// The 2019 capstan sequence shows suspended lights along the hatch.
// Both ceiling plates meet the beam at 5.285 m. The lamps are outside
// the working circle and stand clear of the pillars and stair.
export const landingLights = [
  [-10.91, 4.981, -1.105],
  [-10.91, 4.981, 1.105],
]
export function optics({ body, node, M, cutMask, U, time, suspended, field }) {
  let parts = workshop()
  const loose = [],
    pendants = [],
    fires = [],
    panes = [],
    liquid = [],
    targets = { lamps: [], bottles: [], candles: [] }
  const refractors = []
  const mesh = (geos, mat, order = 0) => {
    if (!geos.length) return
    for (const entry of [...loose, ...pendants]) {
      const pieces = geos.filter((g) => g.userData.owner === entry.obj)
      if (pieces.length) {
        const item = new T.Mesh(mergeGeometries(pieces), mat)
        item.renderOrder = order
        // Clear glass transmits the sun, the liquid inside interrupts it.
        if (mat.name === 'Drink') item.castShadow = true
        if (order === 3) {
          item.geometry.computeBoundingBox()
          refractors.push({ object: item, boxes: [item.geometry.boundingBox] })
        }
        entry.obj.add(item)
      }
    }
    geos = geos.filter((g) => !g.userData.owner)
    if (!geos.length) return
    // Only static optics are grouped. Loose bottles and swinging pendants
    // stay with their owners. Allow room for slosh and flame deflection.
    const zones = new Map(),
      center = new T.Vector3()
    const divide = geos.reduce((n, g) => n + (g.index?.count ?? g.attributes.position.count), 0) > 100000
    for (const g of geos) {
      g.computeBoundingBox()
      g.boundingBox.getCenter(center)
      const id = divide ? Math.floor((center.x + 31) / 21) + '/' + Math.floor((center.y + 0.5) / 3) : 0
      if (!zones.has(id)) zones.set(id, [])
      zones.get(id).push(g)
    }
    for (const group of zones.values()) {
      const g = mergeGeometries(group)
      g.computeBoundingBox()
      const box = g.boundingBox.clone().expandByScalar(0.24)
      const o = new T.Mesh(g, mat)
      o.name = 'Fixed ' + (order === 3 ? 'glass' : order === 4 ? 'flames' : 'liquid')
      o.userData.opticalBounds = {
        // A single visible batch triggers a full-resolution refraction copy.
        // Retain the individual panes' bounds across the static merge.
        panes: order === 3 ? group.map((piece) => piece.boundingBox.clone().expandByScalar(0.02)) : null,
        box,
        center: box.getCenter(new T.Vector3()),
        extent: box.getSize(new T.Vector3()).multiplyScalar(0.5),
      }
      if (order === 3) refractors.push({ object: o, boxes: o.userData.opticalBounds.panes })
      o.userData.decorative = true
      o.renderOrder = order
      o.frustumCulled = !mat.positionNode
      body.add(o)
    }
  }
  const metal = (g, c = brass) => parts.part('metal', g, c, 0.27, 0.76, 0.052)
  const paint = (g, c = char) => parts.part('paint', g, c, 0.54, 0, 0.036)
  const ring = (x, y, z, r, t) =>
    metal(new T.TorusGeometry(r, t, 8, 32).rotateX(Math.PI / 2).translate(x, y, z))
  function glass(g, tint, heat = 0) {
    data(g, 'tint', [...tint, heat])
    panes.push(g)
  }
  function fire(x, y, z, h, r) {
    const g = lathe(
      x,
      y,
      z,
      [
        [0, 0],
        [r * 0.57, h * 0.043],
        [r * 0.94, h * 0.151],
        [r, h * 0.27],
        [r * 0.9, h * 0.39],
        [r * 0.63, h * 0.55],
        [r * 0.47, h * 0.67],
        [r * 0.29, h * 0.802],
        [r * 0.12, h * 0.93],
        [0.00015, h],
      ],
      20
    )
    data(g, 'source', [x, y, z, h])
    fires.push(g)
    paint(new T.CylinderGeometry(0.0012, 0.0016, 0.013, 10).rotateZ(0.19).translate(x, y + 0.003, z))
  }
  function waxTop(x, y, z, r) {
    paint(
      lathe(
        x,
        y,
        z,
        [
          [r * 0.97, -0.012],
          [r, -0.003],
          [r * 0.87, 0.001],
          [r * 0.61, -0.001],
          [0, -0.002],
        ],
        28
      ),
      wax
    )
    for (let j = 0; j < 3; j++) {
      const a = 2.09 * j + z + x,
        h = 0.008 + 0.008 * Math.sin(x + j) ** 2
      paint(
        new T.SphereGeometry(0.0026, 10, 8)
          .scale(1, h / 0.0026, 1)
          .translate(x + r * 0.94 * Math.sin(a), y - h, z + r * 0.94 * Math.cos(a)),
        wax
      )
    }
  }
  function lamp(x, y, z, s, lit, hornGlass = false) {
    const Y = (t) => y + t * s
    const profile = [
      [0.061, -0.095],
      [0.0613, -0.087],
      [0.0613, 0.089],
      [0.06, 0.096],
    ]
    glass(
      lathe(
        x,
        y,
        z,
        profile.map(([r, h]) => [r * s, h * s]),
        36
      ),
      [0.97, 0.915, 0.755],
      lit || hornGlass ? 1 : 0
    )
    for (const h of [-0.094, 0.092]) ring(x, Y(h), z, 0.063 * s, 0.003 * s)
    metal(
      lathe(
        x,
        y,
        z,
        [
          [0, -0.114],
          [0.049, -0.114],
          [0.049, -0.101],
          [0.046, -0.095],
          [0.03, -0.092],
          [0.026, -0.077],
          [0.021, -0.071],
          [0.02, -0.066],
          [0, -0.066],
        ].map(([r, h]) => [r * s, h * s])
      )
    )
    metal(
      lathe(
        x,
        y,
        z,
        [
          [0.017, -0.069],
          [0.034, -0.055],
          [0.036, -0.052],
          [0.033, -0.05],
          [0.015, -0.057],
        ].map(([r, h]) => [r * s, h * s])
      )
    )
    ring(x, Y(-0.053), z, 0.035 * s, 0.002 * s)
    if (!lit) {
      paint(new T.CylinderGeometry(0.016, 0.017, 0.034, 24).translate(x, Y(-0.046), z), wax)
      paint(new T.CylinderGeometry(0.001, 0.0018, 0.011, 8).translate(x, Y(-0.025), z))
    }
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5
      metal(
        new T.SphereGeometry(0.003, 8, 6).translate(
          x + 0.081 * s * Math.cos(a),
          Y(0.11),
          z + 0.081 * s * Math.sin(a)
        )
      )
    }
    for (const q of [-1, 1]) {
      metal(
        new T.CylinderGeometry(0.004, 0.004, 0.032 * s, 12).translate(
          x + 0.058 * s,
          Y(0.051 * q),
          z + 0.034 * s
        )
      )
    }
    if (lit) {
      metal(
        lathe(
          x,
          y,
          z,
          [
            [0, -0.103],
            [0.066, -0.103],
            [0.066, -0.092],
            [0.072, -0.092],
            [0.079, -0.1],
            [0.077, -0.111],
            [0.082, -0.122],
            [0.083, -0.133],
            [0.075, -0.142],
            [0.077, -0.152],
            [0.071, -0.161],
            [0, -0.161],
          ].map(([r, h]) => [r * s, h * s]),
          48
        ),
        [0.026, 0.023, 0.022]
      )
      metal(
        lathe(
          x,
          y,
          z,
          [
            [0.06, 0.103],
            [0.06, 0.091],
            [0.072, 0.091],
            [0.081, 0.103],
            [0.083, 0.121],
            [0.081, 0.129],
            [0.067, 0.151],
            [0.037, 0.202],
            [0.028, 0.215],
            [0.014, 0.226],
            [0.014, 0.254],
          ].map(([r, h]) => [r * s, h * s]),
          48
        ),
        [0.034, 0.029, 0.025]
      )
      for (const [h, r] of [
        [-0.143, 0.079],
        [-0.121, 0.082],
        [0.13, 0.076],
        [0.194, 0.037],
        [0.217, 0.025],
      ])
        ring(x, Y(h), z, r * s, 0.003 * s)
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3
        paint(
          new T.BoxGeometry(0.009 * s, 0.203 * s, 0.006 * s)
            .rotateY(a)
            .translate(x + 0.065 * s * Math.sin(a), y, z + 0.065 * s * Math.cos(a))
        )
      }
      for (const t of [-0.095, -0.032, 0.032, 0.095])
        paint(new T.TorusGeometry(0.065 * s, 0.003 * s, 8, 48).rotateX(Math.PI / 2).translate(x, Y(t), z))
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * i) / 6
        paint(
          new T.CircleGeometry(0.0053 * s, 12)
            .scale(1, 1.7, 1)
            .rotateX(-0.528)
            .rotateY(a)
            .translate(x + 0.0625 * s * Math.sin(a), Y(0.16), z + 0.0625 * s * Math.cos(a)),
          [0.002, 0.001, 0.001]
        )
      }
    }
    if (lit) targets.lamps.push([x, y, z])
  }
  const group = node.Static_inside.children
  const geo = (mat) => group.find((o) => o.material === mat).geometry
  for (const z of [-1.952, 1.952]) {
    lamp(-16.39, 9.43, z, 1.29, true)
    fire(-16.39, 9.361, z, 0.142, 0.023)
  }
  for (const [x, y, z] of landingLights) {
    lamp(x, y, z, 0.953, true)
    fire(x, y - 0.049, z, 0.099, 0.019)
    metal(new T.CylinderGeometry(0.053, 0.049, 0.014, 20).translate(x, 5.281, z))
    metal(new T.CylinderGeometry(0.011, 0.009, 0.028, 10).translate(x, 5.266, z))
    metal(new T.TorusGeometry(0.0225, 0.005, 7, 21).translate(x, 5.24, z))
    paint(new T.CylinderGeometry(0.014, 0.016, 0.024, 16).translate(x, y - 0.056, z), wax)
  }
  for (const [x, y, z, base] of watchLights) {
    const s = 1.55,
      foot = y - 0.16 * s
    const iron = [0.041, 0.035, 0.024]
    const upright = [
      [0.089, base - 0.02],
      [0.089, base + 0.02],
      [0.053, base + 0.037],
      [0.043, base + 0.104],
      [0.027, base + 0.144],
      [0.023, foot - 0.103],
      [0.04, foot - 0.074],
      [0.048, foot - 0.056],
      [0.113, foot - 0.023],
      [0.124, foot - 0.017],
      [0.124, foot],
      [0.048, foot + 0.002],
    ]
    metal(lathe(x, 0, z, upright, 28), iron)
    for (const h of [base + 0.087, foot - 0.071]) ring(x, h, z, 0.045, 0.006)
    lamp(x, y, z, s, true)
    fire(x, y - 0.081, z, 0.172, 0.029)
    paint(new T.CylinderGeometry(0.024, 0.027, 0.028, 18).translate(x, y - 0.091, z), wax)
    paint(new T.CylinderGeometry(0.002, 0.002, 0.022, 8).translate(x, y - 0.071, z))
  }
  const lampGeo = geo(M.lamp)
  const frames = components(lampGeo)
  // The original brass hood, foot and four bars share a batch with other fittings.
  // Match complete parts against each glass envelope and retain the suspension rod.
  const brassBatch = geo(M.metal)
  replaceParts(
    brassBatch,
    components(brassBatch, (r, g, b) => r > 0.67 && g > 0.42 && b < 0.43),
    (piece) =>
      frames.some(({ mid: [x, y, z], size }) => {
        const s = size[1] / 0.2
        return (
          piece.lo[1] >= y - 0.152 * s &&
          piece.hi[1] <= y + 0.252 * s &&
          Math.abs(piece.mid[0] - x) + piece.size[0] / 2 < 0.084 * s &&
          Math.abs(piece.mid[2] - z) + piece.size[2] / 2 < 0.084 * s
        )
      })
  )
  for (const b of frames) {
    const [x, y, z] = b.mid,
      s = b.size[1] / 0.2
    // Keep frame, wick, flame and chimney on the same ring. Only suspended cabin
    // and hold fittings have clearance to swing, the exterior cages are fixed.
    if ((y > 1 && y < 5.75) || x > 0) {
      lamp(x, y, z, s, true)
      continue
    }
    const obj = new T.Group(),
      hook = new T.Group()
    hook.position.set(x, y + 0.244 * s, z)
    obj.position.copy(hook.position).negate()
    hook.add(obj)
    body.add(hook)
    pendants.push({ obj, hook, x, y, z, s, phase: 0, rate: 0 })
    const batch = parts
    parts = workshop()
    lamp(x, y, z, s, true)
    panes.at(-1).userData.owner = obj
    for (const [key, g] of parts.finish()) {
      const item = new T.Mesh(g, M[key])
      item.receiveShadow = true
      obj.add(item)
    }
    parts = batch
  }
  group.find((o) => o.material === M.lamp).visible = false
  const flame = geo(M.flame)
  // Identify complete four-arm silver stands by their turned stem and wick pattern.
  // Rebuild only complete matches, leaving single candlesticks and sconces intact.
  const flames = components(flame)
  const silverParts = components(brassBatch, (r, g, b) => r > 0.81 && g > 0.8 && b > 0.76)
  const silver = [0.53, 0.502, 0.442]
  const stems = [],
    wicks = new Set()
  for (const stem of silverParts) {
    if (Math.abs(stem.size[1] - 0.32) > 0.002 || Math.abs(stem.size[0] - 0.152) > 0.011) continue
    const [x, , z] = stem.mid,
      y = stem.lo[1]
    const cluster = flames.filter(
      (f) =>
        Math.abs(f.lo[1] - y - 0.48) < 0.002 &&
        Math.abs(Math.hypot(f.mid[0] - x, f.mid[2] - z) - 0.13) < 0.002
    )
    if (cluster.length !== 4) continue
    stems.push(stem)
    metal(
      lathe(
        x,
        y,
        z,
        [
          [0, 0],
          [0.079, 0],
          [0.081, 0.006],
          [0.078, 0.012],
          [0.066, 0.015],
          [0.063, 0.021],
          [0.035, 0.032],
          [0.022, 0.046],
          [0.017, 0.055],
          [0.022, 0.062],
          [0.018, 0.069],
          [0.012, 0.087],
          [0.01, 0.197],
          [0.015, 0.212],
          [0.024, 0.22],
          [0.026, 0.232],
          [0.021, 0.241],
          [0.021, 0.254],
          [0.026, 0.261],
          [0.022, 0.267],
          [0.011, 0.27],
          [0.01, 0.294],
          [0.017, 0.301],
          [0.012, 0.312],
          [0, 0.32],
        ],
        32
      ),
      silver
    )
    for (const wick of cluster) {
      wicks.add(wick)
      const [X, , Z] = wick.mid
      const path = [
        [0, 0.25],
        [0.31, 0.251],
        [0.6, 0.228],
        [0.89, 0.23],
        [1.07, 0.252],
        [1.02, 0.303],
        [1, 0.34],
      ].map(([t, h]) => V(x + (X - x) * t, y + h, z + (Z - z) * t))
      metal(new T.TubeGeometry(new T.CatmullRomCurve3(path), 18, 0.0065, 10), silver)
      metal(
        lathe(
          X,
          y,
          Z,
          [
            [0.007, 0.302],
            [0.013, 0.31],
            [0.011, 0.316],
            [0.022, 0.322],
            [0.035, 0.326],
            [0.036, 0.332],
            [0.033, 0.332],
            [0.029, 0.329],
            [0.016, 0.328],
            [0.016, 0.349],
            [0.018, 0.352],
            [0.017, 0.355],
            [0, 0.355],
          ],
          24
        ),
        silver
      )
      const tip = y + 0.464 + 0.015 * Math.sin(37 * X + 23 * Z)
      paint(
        new T.CylinderGeometry(0.0118, 0.0126, tip - y - 0.352, 24).translate(X, (tip + y + 0.352) / 2, Z),
        wax
      )
      waxTop(X, tip, Z, 0.012)
      fire(X, tip + 0.004, Z, 0.04 + 0.006 * Math.cos(15 * X), 0.0068)
      targets.candles.push([X, tip, Z])
    }
  }
  replaceParts(brassBatch, silverParts, (b) =>
    stems.some(
      (stem) =>
        b === stem ||
        (Math.abs(b.size[1] - 0.09) < 0.018 &&
          Math.abs(b.hi[1] - stem.lo[1] - 0.34) < 0.012 &&
          Math.hypot(b.mid[0] - stem.mid[0], b.mid[2] - stem.mid[2]) < 0.085)
    )
  )
  replaceParts(flame, flames, (b) => {
    if (wicks.has(b)) return true
    const [x, , z] = b.mid,
      h = b.size[1],
      y = b.lo[1]
    if (h < 0.04 || h > 0.1) return false
    const pend = pendants.find((a) => Math.hypot(a.x - x, a.y - y, a.z - z) < 0.123)
    const batch = parts
    if (pend) parts = workshop()
    fire(x, y, z, h, b.size[0] * 0.48)
    waxTop(x, y, z, h < 0.068 ? 0.012 : (0.016 * h) / 0.07)
    if (pend) {
      // Carry the candle shaft with the wick and cup when the ship rolls.
      const foot = pend.y - 0.061 * pend.s
      if (y > foot)
        paint(
          new T.CylinderGeometry(0.015 * pend.s, 0.016 * pend.s, y - foot, 24).translate(
            x,
            (foot + y) / 2,
            z
          ),
          wax
        )
      fires.at(-1).userData.owner = pend.obj
      for (const [key, g] of parts.finish()) pend.obj.add(new T.Mesh(g, M[key]))
      parts = batch
    }
    if (!pend && h < 0.068) {
      paint(
        lathe(
          x,
          y,
          z,
          [
            [0.0124, -0.135],
            [0.01275, -0.119],
            [0.0123, -0.042],
            [0.0126, -0.014],
            [0.0111, -0.006],
          ],
          32
        ),
        wax
      )
      targets.candles.push([x, y, z])
      metal(
        lathe(x, y, z, [
          [0.012, -0.145],
          [0.032, -0.14],
          [0.034, -0.136],
          [0.03, -0.136],
          [0.014, -0.14],
          [0.014, -0.117],
          [0.012, -0.117],
        ])
      )
      ring(x, y - 0.122, z, 0.014, 0.0017)
    }
    return true
  })
  const painted = geo(M.paint),
    near = (x, y) => Math.abs(x - y) < 0.003
  // Swinging candles are rebuilt in the moving frame. Fixed lamps keep their shafts.
  replaceParts(
    painted,
    components(painted, (r, g, b) => r > 0.73 && g > 0.65 && b > 0.52),
    (piece) =>
      (Math.abs(piece.size[1] - 0.14) < 0.002 &&
        flames.some(
          (f) =>
            wicks.has(f) &&
            Math.hypot(f.mid[0] - piece.mid[0], f.mid[2] - piece.mid[2], piece.hi[1] - f.lo[1]) < 0.002
        )) ||
      pendants.some(
        ({ x, y, z, s }) =>
          Math.hypot(piece.mid[0] - x, piece.mid[2] - z) < 0.002 &&
          Math.abs(piece.mid[1] - y + 0.06 * s) < 0.002 &&
          Math.abs(piece.size[1] - 0.08 * s) < 0.002
      )
  )
  const selected = components(
    painted,
    (r, g) =>
      near(r, 0.671) ||
      near(r, 0.141) ||
      (near(r, 0.245) && near(g, 0.063)) ||
      (near(r, 0.707) && near(g, 0.583))
  )
  const vesselProfiles = []
  function drink(b, type) {
    const [x, , z] = b.mid,
      h = b.size[1]
    let y = b.lo[1]
    const wine = type === 'goblet',
      dec = type === 'decanter',
      small = type === 'vial'
    const mobile = x < -27.15 && x > -27.36 && z > 1.45 && z < 2.05 && y > 7.4 && y < 7.6
    const first = panes.length
    if (mobile) y = chartTableY + 0.00005
    const green = near(b.r, 0.141) && b.g > 0.2,
      amber = near(b.r, 0.141) && b.g < 0.2
    const tint = green ? [0.214, 0.494, 0.246] : amber ? [0.54, 0.272, 0.094] : [0.872, 0.95, 0.961]
    const r = Math.max(b.size[0], b.size[2]) * 0.5
    const profile = wine
      ? [
          // Shallow kick under the stem and a rolled rim bearing on the table.
          [0, 0.026],
          [0.2, 0.022],
          [0.6, 0.009],
          [0.785, 0.002],
          [0.827, 0],
          [0.89, 0],
          [0.947, 0.004],
          [0.963, 0.012],
          [0.96, 0.022],
          [0.76, 0.041],
          [0.19, 0.072],
          [0.152, 0.103],
          [0.127, 0.18],
          [0.116, 0.33],
          [0.135, 0.39],
          [0.18, 0.425],
          [0.252, 0.451],
          [0.413, 0.475],
          [0.564, 0.491],
          [0.701, 0.518],
          [0.815, 0.555],
          [0.9, 0.601],
          [0.952, 0.662],
          [0.98, 0.74],
          [1, 0.98],
          [0.999, 0.995],
          [0.986, 1],
          [0.968, 1.002],
          [0.953, 1],
          [0.935, 0.98],
          [0.926, 0.94],
          [0.915, 0.75],
          [0.89, 0.667],
          [0.843, 0.61],
          [0.765, 0.568],
          [0.653, 0.535],
          [0.513, 0.511],
          [0.32, 0.494],
          [0.18, 0.486],
          [0, 0.483],
        ]
      : dec
        ? [
            [0, 0],
            [0.81, 0],
            [0.907, 0.009],
            [0.953, 0.026],
            [0.985, 0.059],
            [1, 0.12],
            [0.997, 0.212],
            [0.98, 0.29],
            [0.943, 0.383],
            [0.893, 0.445],
            [0.823, 0.49],
            [0.72, 0.532],
            [0.533, 0.586],
            [0.39, 0.638],
            [0.324, 0.682],
            [0.288, 0.72],
            [0.25, 0.91],
            [0.4, 0.96],
            [0.407, 1],
            [0.327, 1],
            [0.248, 0.925],
            [0.192, 0.9],
            [0.221, 0.724],
            [0.264, 0.675],
            [0.332, 0.628],
            [0.48, 0.574],
            [0.661, 0.517],
            [0.768, 0.475],
            [0.836, 0.436],
            [0.884, 0.376],
            [0.918, 0.297],
            [0.934, 0.22],
            [0.933, 0.121],
            [0.907, 0.077],
            [0.833, 0.049],
            [0, 0.049],
          ]
        : [
            [0, 0],
            [0.81, 0],
            [0.96, 0.023],
            [1, 0.086],
            [0.986, 0.47],
            [0.96, 0.532],
            [0.881, 0.59],
            [0.46, 0.698],
            [0.357, 0.746],
            [0.31, 0.902],
            [0.384, 0.927],
            [0.398, 0.972],
            [0.327, 1],
            [0.272, 1],
            [0.266, 0.93],
          ]
    vesselProfiles.push({ x, y, z, r, h, tint, profile, type })
    const vessel = lathe(
      x,
      y,
      z,
      profile.map(([a, t]) => [a * r, t * h]),
      wine || dec ? 80 : 48
    )
    const points = vessel.attributes.position
    for (let j = 0; j < points.count; j++) {
      const u = points.getX(j) - x,
        v = points.getZ(j) - z,
        t = (points.getY(j) - y) / h
      const angle = Math.atan2(v, u)
      const reeds =
        dec && t > 0.08 && t < 0.55
          ? 0.004 * Math.sin(16 * angle) * Math.sin((Math.PI * (t - 0.08)) / 0.47)
          : 0
      const f = 1 + reeds + 0.004 * Math.cos(3 * angle + 2 * t) + 0.002 * Math.sin(9 * angle + 18 * t)
      points.setXYZ(j, x + u * f, y + t * h, z + v * f)
    }
    vessel.computeVertexNormals()
    glass(vessel, tint)
    if (!wine) targets.bottles.push([x, y + h * 0.43, z])
    const phase = Math.abs(Math.sin(x * 52.9 + z * 8.1))
    const fill = wine ? 0.746 : dec ? 0.325 : small ? 0.49 : 0.36 + 0.142 * phase
    const base = wine ? 0.486 : dec ? 0.052 : 0.047
    // Leave room for the moving meniscus as the inside of the shoulder
    // narrows. On the decanter the wall tapers towards the neck.
    const radius = r * (wine ? 0.888 : dec ? 0.872 : 0.927)
    const bottom = wine
      ? [
          [0, base],
          [0.18, 0.488],
          [0.34, 0.496],
          [0.562, 0.513],
          [0.72, 0.537],
          [0.844, 0.57],
          [0.932, 0.614],
          [0.984, 0.67],
        ]
      : [
          [0, base],
          [0.906, base],
          [dec ? 1.008 : 0.978, 0.079],
          [dec ? 1.045 : 1, 0.114],
          ...(dec ? [[1.044, 0.21]] : []),
        ]
    const shape = [
      ...bottom,
      [wine ? 0.99 : dec ? 1.031 : 1, fill - 0.065],
      [1, fill - 0.014],
      [0.994, fill + 0.008],
      [0.948, fill],
      [0.83, fill - 0.003],
      [0.63, fill - 0.004],
      [0.39, fill - 0.004],
      [0.18, fill - 0.004],
      [0, fill - 0.004],
    ]
    const fluid = lathe(
      x,
      y,
      z,
      shape.map(([a, t]) => [a * radius, t * h]),
      40
    )
    data(fluid, 'vat', [x, y + h * fill, z, radius])
    data(fluid, 'drink', [
      ...(wine || dec ? [0.14, 0.003, 0.006] : green ? [0.042, 0.115, 0.023] : [0.231, 0.071, 0.012]),
      phase,
    ])
    liquid.push(fluid)
    if (mobile) {
      const obj = new T.Group()
      if (dec) {
        const stopper = lathe(
          x,
          y + h,
          z,
          [
            [0.01, 0.005],
            [0.019, 0.012],
            [0.024, 0.021],
            [0.023, 0.028],
            [0.017, 0.039],
            [0.01, 0.046],
            [0, 0.047],
          ],
          16
        ).toNonIndexed()
        stopper.computeVertexNormals()
        stopper.setIndex(Array.from({ length: stopper.attributes.position.count }, (_, j) => j))
        glass(stopper, [0.916, 0.965, 1])
        glass(
          lathe(x, y + h, z, [
            [0.014, -0.011],
            [0.016, 0.008],
            [0.011, 0.019],
          ]),
          tint
        )
        const brassMat = new T.MeshStandardNodeMaterial({ color: 0xb78844, roughness: 0.31, metalness: 0.6 })
        brassMat.maskNode = cutMask()
        for (const t of [0.78, 0.812])
          obj.add(
            new T.Mesh(
              new T.TorusGeometry(0.0207, 0.0018, 8, 48).rotateX(Math.PI / 2).translate(x, y + h * t, z),
              brassMat
            )
          )
      }
      for (const g of [...panes.slice(first), fluid]) g.userData.owner = obj
      loose.push({ obj, name: dec ? 'Claret decanter' : 'Wine glass' })
      return
    }
    if (!wine) {
      const c = dec ? 0.3 : 0.25
      if (!dec)
        parts.part(
          'wood',
          new T.CylinderGeometry(r * c, r * c * 0.93, h * 0.087, 18).translate(x, y + h * 0.998, z),
          [0.253, 0.125, 0.043],
          0.8,
          0,
          0.06
        )
      if (dec) {
        ring(x, y + h * 0.78, z, r * 0.273, 0.002)
        ring(x, y + h * 0.812, z, r * 0.27, 0.0015)
        for (let i = 0; i < 14; i++) {
          const a = (i * Math.PI) / 7
          glass(
            lathe(
              x + Math.sin(a) * r * 0.976,
              y + 0.147 * h,
              z + Math.cos(a) * r * 0.976,
              [
                [0.001, 0],
                [0.003, 0.014],
                [0.001, 0.037],
              ],
              8
            ),
            tint
          )
        }
      }
    }
  }
  // Retain the iron shell of each hanging horn lantern and move the whole
  // fitting together about its suspension ring. Loose unlit stores stay dark.
  const horn = []
  const moving = []
  replaceParts(painted, selected, (b) => {
    const [w, h, d] = b.size
    if (near(b.r, 0.707) && near(h, 0.19) && near(w, 0.144)) {
      const [x, y, z] = b.mid
      const cord = suspended.find(
        ({ foot }) => Math.hypot(x - foot[0], y + 0.294 - foot[1], z - foot[2]) < 0.015
      )
      if (!cord) {
        lamp(x, y, z, 1.06, false)
        return true
      }
      const hook = new T.Group(),
        obj = new T.Group()
      hook.position.set(x, y + 0.275, z)
      obj.position.copy(hook.position).negate()
      hook.add(obj)
      body.add(hook)
      const a = { x, y, z, s: 1.06, hook, obj }
      horn.push(a)
      pendants.push(a)
      const batch = parts
      parts = workshop()
      lamp(x, y, z, 1.06, false, true)
      fire(x, y - 0.032, z, 0.1, 0.018)
      targets.lamps.push(b.mid)
      panes.at(-1).userData.owner = fires.at(-1).userData.owner = obj
      for (const [key, g] of parts.finish()) obj.add(new T.Mesh(g, M[key]))
      parts = batch
      return true
    }
    if (near(b.r, 0.245)) return (near(h, 0.076) || near(h, 0.031)) && w < 0.17
    if (near(b.r, 0.671) && near(h, 0.048) && near(w, 0.048)) {
      if (b.mid[0] < -27.15 && b.mid[2] > 1.45 && b.mid[2] < 2.05 && b.mid[1] > 7.6 && b.mid[1] < 7.9)
        return true
      glass(new T.SphereGeometry(0.024, 22, 14).translate(...b.mid), [0.916, 0.965, 1])
      metal(new T.CylinderGeometry(0.016, 0.017, 0.012, 24).translate(b.mid[0], b.mid[1] - 0.019, b.mid[2]))
      return true
    }
    if (Math.abs(w - d) > 0.012) return false
    if (near(b.r, 0.671) && near(h, 0.24) && w > 0.14 && w < 0.16) {
      drink(b, 'decanter')
      return true
    }
    if (near(b.r, 0.671) && near(w, 0.068) && (near(h, 0.17) || near(h, 0.15)) && b.mid[0] < 0) {
      drink(b, 'goblet')
      return true
    }
    if (
      (near(h, 0.17) && near(w, 0.07) && b.mid[0] > 22) ||
      (Math.abs(w / h - 0.33) < 0.023 && h > 0.18 && h < 0.28)
    ) {
      drink(b, h < 0.18 ? 'vial' : 'bottle')
      return true
    }
    return false
  })
  // Match the three large stern lanterns to their own exported glass cages.
  for (const o of node.Static_outside.children)
    if (o.material === M.lamp) {
      for (const b of components(o.geometry)) {
        const [x, y, z] = b.mid
        glass(
          lathe(
            x,
            y,
            z,
            [
              [0.29, -0.3],
              [0.42, 0.3],
            ],
            6
          ),
          [0.99, 0.87, 0.62],
          1
        )
        fire(x, y + 0.015, z, 0.192, 0.042)
      }
      o.visible = false
    }
  for (const [key, g] of parts.finish()) mesh([g], M[key])
  const eye = normalize(cameraPosition.sub(positionWorld)),
    N = normalWorld
  const facing = abs(dot(eye, N)).clamp(0, 1)
  const heat = attribute('source', 'vec4')
  const u = positionGeometry.sub(heat.xyz).div(heat.w)
  const t = u.y.clamp(0, 1),
    seed = heat.x.mul(32).add(heat.z.mul(15))
  const a = time.mul(7.54).add(seed),
    b = time.mul(14.23).add(seed.mul(0.79))
  const sway = sin(a)
    .mul(0.091)
    .add(sin(b).mul(0.04))
    .add(sin(a.mul(0.43)).mul(0.082))
  const flare = sin(b)
    .mul(0.082)
    .add(sin(a.mul(2.37)).mul(0.063))
  const fireMat = new T.MeshBasicNodeMaterial({ side: T.FrontSide, transparent: true, depthWrite: false })
  fireMat.positionNode = positionGeometry.add(
    vec3(sway, flare, cos(a.mul(0.81)).mul(0.084))
      .mul(t.mul(t))
      .mul(heat.w)
  )
  const level = varying(t)
  const core = facing.mul(smoothstep(0.86, 0.28, level)).mul(smoothstep(0.02, 0.2, level))
  const gold = mix(vec3(1, 0.058, 0.001), vec3(1, 0.334, 0.016), facing.mul(facing))
  const base = mix(vec3(0.16, 0.32, 0.95), gold, smoothstep(0.005, 0.19, level))
  fireMat.colorNode = mix(base, vec3(1, 0.73, 0.216), core.mul(core))
    .mul(level.mul(-0.58).add(1))
    .mul(13.6)
    .mul(U.lamps)
    .mul(varying(flare).add(1))
  fireMat.maskNode = cutMask().and(U.lamps.greaterThan(0.015))
  fireMat.opacityNode = smoothstep(0.008, 0.207, level)
    .mul(smoothstep(1, 0.765, level))
    .mul(0.91)
  mesh(fires, fireMat, 4)
  // Integrate the first two lateral slosh modes of a cylindrical vessel.
  // Each is a damped oscillator forced by gravity resolved in the rotating hull.
  // A default Vector4 has w=1, which would roll the second mode before the first simulation tick.
  const modes = uniform(new T.Vector4(0, 0, 0, 0)),
    slope = attribute('vat', 'vec4'),
    dye = attribute('drink', 'vec4')
  const rel = positionGeometry.sub(slope.xyz),
    q = rel.xz.div(slope.w),
    phase = dye.w
  const rawTilt = modes.xy.add(modes.zw.mul(phase.mul(0.38).add(0.62))).negate()
  const tilt = rawTilt.div(length(rawTilt).div(0.11).max(1))
  const edge = smoothstep(slope.w.mul(-0.34), 0, rel.y)
  const wave = dot(q, tilt)
    .add(dot(q, modes.zw).mul(dot(q, q).sub(0.5)).mul(-0.1))
    .clamp(-0.12, 0.12)
  const fluidMat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  fluidMat.name = 'Drink'
  fluidMat.positionNode = positionGeometry.add(vec3(0, wave.mul(slope.w).mul(edge), 0))
  // Evaluate the meniscus per pixel. Interpolating a vertex mask over the
  // tall wall turns the whole top of the drink into a milky band.
  const cap = smoothstep(-0.036, -0.015, rel.y.div(slope.w))
  const waterN = normalize(vec3(tilt.x.negate(), 1, tilt.y.negate()))
  const glint = pow(abs(dot(eye, waterN)), 12)
  const ambient = S.day.mul(0.36).add(U.lamps.mul(0.26)).add(0.019)
  // At the edge the eye traverses a shorter chord of liquid. Limit that
  // effect on the almost horizontal surface and around the curved heel.
  const path = mix(facing.mul(1.75).add(0.58), 1.31, cap)
  const absorption = pow(dye.rgb, path)
  const wineRim = pow(facing.oneMinus(), 5)
  const ruby = smoothstep(0.024, 0.009, dye.g)
  const chord = mix(facing.mul(3.25).add(0.27), 2.3, cap)
  const lip = smoothstep(0.93, 0.995, length(q)).mul(cap)
  const transmitted = pow(vec3(0.323, 0.007, 0.002), chord)
    .mul(0.76)
    .add(
      vec3(0.086, 0.002, 0.001)
        .mul(smoothstep(0.46, 0.87, rel.y.div(slope.w).negate()))
        .mul(facing)
    )
    .add(vec3(1, 0.74, 0.52).mul(lip.mul(0.23).add(glint.mul(cap).mul(0.17))))
  fluidMat.colorNode = mix(
    absorption
      .mul(0.45)
      .add(dye.rgb.mul(0.225))
      .add(cap.mul(glint.mul(0.13).add(0.005)))
      .add(cap.mul(smoothstep(0.97, 0.997, length(q))).mul(vec3(0.042, 0.011, 0.005)))
      .add(wineRim.mul(0.024)),
    transmitted,
    ruby
  ).mul(ambient)
  fluidMat.maskNode = cutMask()
  mesh(liquid, fluidMat)
  // Screen-space refraction samples the opaque pass, including liquid, wick and flame.
  const glassMat = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.FrontSide })
  const tint = attribute('tint', 'vec4')
  const crystal = smoothstep(0.79, 0.86, tint.r).mul(tint.w.oneMinus())
  const fresnel = pow(facing.oneMinus(), 3).mul(0.87).add(0.042)
  const dist = max(length(cameraPosition.sub(positionWorld)), 0.16)
  // Small gather marks, stronger in the lantern chimneys than table crystal.
  const pGlass = positionGeometry
  const cord = sin(pGlass.y.mul(175).add(pGlass.z.mul(14)))
    .mul(0.018)
    .add(sin(pGlass.x.mul(74).add(pGlass.y.mul(35))).mul(0.028))
  const wavyPane = cord.mul(tint.w.mul(0.74).add(0.52))
  const bent = screenUV
    .sub(
      normalView.xy
        .add(vec2(wavyPane, wavyPane.mul(0.63)))
        .mul(mix(0.0062, 0.0016, tint.w).add(crystal.mul(0.01)))
        .div(dist)
        .mul(facing.mul(0.75).add(0.25))
    )
    .clamp(0.001, 0.999)
  const scene = paneTexture(bent, refractors).rgb
  const refl = normalize(
    N.mul(dot(N, eye).mul(2))
      .sub(eye)
      .add(vec3(wavyPane, wavyPane.mul(0.6), 0))
  )
  const strip = pow(abs(dot(refl, normalize(vec3(0.67, 0.41, -0.58)))), 340)
  const highlight = pow(abs(dot(refl, normalize(vec3(-0.42, 0.19, 0.89)))), 460)
  const env = mix(vec3(0.09, 0.052, 0.021), vec3(0.63, 0.77, 0.87), smoothstep(-0.3, 0.62, refl.y)).mul(
    ambient
  )
  const mullions = smoothstep(0.047, 0.013, abs(abs(refl.x).sub(0.29))).add(
    smoothstep(0.028, 0.009, abs(abs(refl.x).sub(0.165)))
  )
  const bars = mullions
    .mul(smoothstep(0.16, 0.67, refl.y))
    .mul(smoothstep(0.013, 0.048, abs(refl.y.sub(0.623))))
  const glimmer = bars
    .mul(vec3(0.67, 0.79, 1))
    .mul(S.day)
    .mul(0.62)
    .add(
      strip
        .mul(vec3(1, 0.74, 0.47))
        .add(highlight.mul(vec3(0.79, 0.88, 1)))
        .mul(ambient)
        .mul(1.38)
    )
  // Reflect a narrow warm band on the chimney rather than tinting
  // the full view of the cabin through it.
  const lampEdge = pow(facing.oneMinus(), 2).mul(0.26)
  const radiance = vec3(1, 0.404, 0.066)
    .mul(tint.w)
    .mul(U.lamps)
    .mul(facing.mul(0.22).add(0.139).add(lampEdge))
    .mul(S.night.mul(2.35).add(1))
    .mul(
      S.day
        .mul(smoothstep(7.28, 5.12, positionGeometry.y))
        .mul(1.39)
        .add(1)
    )
    .mul(smoothstep(2.5, 15, dist).mul(1.49).add(1))
    // Retain the colour of a flame smaller than a pixel. The real pane
    // is depth tested first, so a sail or a shutter still occludes it.
    .mul(
      smoothstep(16, 74, dist)
        .mul(S.night)
        .mul(smoothstep(8.6, 9, positionGeometry.y))
        .mul(smoothstep(-1, 0, positionGeometry.x))
        .mul(12)
        .add(1)
    )
    .mul(U.flick)
  // Alternate bright glazing and dark timber on curved clear glass.
  // Suppress the bands on heated lantern panes.
  const panesLight = smoothstep(0.45, 0.51, refl.y)
    .mul(smoothstep(0.84, 0.78, refl.y))
    .mul(smoothstep(0.53, 0.36, abs(refl.x)))
    .mul(smoothstep(0.019, 0.045, abs(refl.y.sub(0.63))))
    .mul(mullions.oneMinus())
    .mul(crystal)
    .mul(S.day)
  const frame = smoothstep(0.065, 0.019, abs(abs(refl.x).sub(0.72)))
  const reflection = mix(env, vec3(0.015, 0.009, 0.004), frame.mul(crystal).mul(0.69))
  const grazing = pow(facing.oneMinus(), 1.45).mul(crystal)
  // The facet looking back through the foot and stem sees bright and
  // dark parts of the stern lights, even close to normal incidence.
  const facet = smoothstep(0.38, 0.06, abs(refl.y.sub(0.14)))
    .mul(smoothstep(0.067, 0.01, abs(abs(refl.x).sub(0.785))))
    .mul(crystal)
    .mul(S.day)
  const rim = smoothstep(0.16, 0.03, facing).mul(crystal)
  glassMat.colorNode = mix(
    scene
      .mul(tint.rgb)
      .mul(mix(tint.rgb, vec3(1), facing))
      .mul(grazing.mul(-0.85).add(1)),
    reflection,
    fresnel.add(crystal.mul(0.043)).min(0.98)
  )
    .add(bars.mul(crystal).mul(ambient).mul(0.47))
    .add(grazing.mul(frame.oneMinus()).mul(ambient).mul(0.052))
    .add(glimmer.mul(crystal.mul(1.6).add(1)))
    .add(vec3(0.87, 0.94, 1).mul(panesLight).mul(0.69))
    .add(vec3(1, 0.909, 0.768).mul(facet.mul(0.72).add(rim.mul(ambient).mul(0.36))))
    .add(radiance)
  // The shallow foot sits on dark timber. Limit the false sky reflection
  // there, retaining the steep rolled rim and the bowl's grazing glint.
  const flatFoot = smoothstep(0.55, 0.89, normalGeometry.y).mul(crystal)
  glassMat.opacityNode = clamp(fresnel.mul(0.46).add(0.62).add(crystal.mul(0.166)), 0.55, 1).mul(
    flatFoot.mul(-0.72).add(1)
  )
  glassMat.maskNode = cutMask()
  mesh(panes, glassMat, 3)
  const state = [0, 0, 0, 0],
    speed = [0, 0, 0, 0]
  const metalIndex = brassBatch.index.array
  const sections = components(brassBatch, (r, g, b) => r < 0.4 && g < 0.4 && b < 0.4)
  const lifted = new Set()
  for (const { x, y, z, obj } of horn) {
    const indices = []
    for (const piece of sections) {
      if (
        piece.lo[1] < y - 0.13 ||
        piece.hi[1] > y + 0.284 ||
        Math.abs(piece.mid[0] - x) + piece.size[0] / 2 > 0.099 ||
        Math.abs(piece.mid[2] - z) + piece.size[2] / 2 > 0.099
      )
        continue
      lifted.add(piece)
      for (const i of piece.faces) indices.push(metalIndex[i], metalIndex[i + 1], metalIndex[i + 2])
    }
    if (indices.length) {
      const g = new T.BufferGeometry()
      for (const [name, attr] of Object.entries(brassBatch.attributes)) g.setAttribute(name, attr)
      g.setIndex(indices)
      const mesh = new T.Mesh(g.toNonIndexed(), M.metal)
      mesh.receiveShadow = true
      obj.add(mesh)
    }
  }
  replaceParts(brassBatch, sections, (b) => lifted.has(b))
  lampReturn(
    field,
    horn.map((a) => [a.x, a.y, a.z])
  )
  function step(dt, root, visitor) {
    if (!dt) return
    const grav = V(0, 1, 0).applyQuaternion(root.quaternion.clone().invert())
    const n = Math.ceil(dt * 120),
      h = dt / n
    for (let j = 0; j < n; j++)
      for (let i = 0; i < 4; i++) {
        const omega = i < 2 ? 16 : 24
        const goal = (i % 2 ? grav.z : grav.x) / Math.max(0.6, grav.y)
        const force = i < 2 ? goal : (goal - state[i - 2]) * 0.7
        speed[i] += (omega * omega * (force - state[i]) - omega * 0.26 * speed[i]) * h
        state[i] = T.MathUtils.clamp(state[i] + speed[i] * h, -0.26, 0.26)
      }
    for (const a of pendants) swing(a, dt, grav, visitor)
    for (const a of moving) swing(a, dt, grav, visitor)
    modes.value.set(...state)
  }
  return {
    loose,
    pendants,
    horn,
    moving,
    step,
    targets,
    state,
    vesselProfiles,
    stands: stems.length,
    lights: fires.length,
    glass: panes.length,
    fluids: liquid.length,
  }
}
