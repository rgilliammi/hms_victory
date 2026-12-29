import * as T from 'three/webgpu'
import { components } from './components.js'

// Great cabin, with the screens and furniture in place. The restored ship
// suggests the forms of the casings. Section sizes and the grey-green paint
// are interpretations fitted to our lights, lockers and quarterdeck beams.
const enamel = [0.427, 0.505, 0.476]
const highlight = [0.516, 0.579, 0.543]
const field = [0.362, 0.439, 0.421]
const shadow = [0.212, 0.274, 0.259]
const shoe = [0.034, 0.042, 0.039]
const beams = [-29.4, -27.6589, -25.9176]

// Local axes for every wall are right, up and towards the room. Sweep a
// cutter profile along the wall, keeping its end returns closed. Recalculate
// the face normals after bending the timber to the ship's sheer and rake.
function sweep(profile, steps, place) {
  const shape = new T.Shape(profile.map(([a, b]) => new T.Vector2(a, b)))
  const g = new T.ExtrudeGeometry(shape, { depth: 1, steps, bevelEnabled: false })
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...place(p.getX(i), p.getY(i), p.getZ(i)))
  g.computeVertexNormals()
  return g
}

// Mitres are shared corners of successive rings. The first coordinate
// moves in from the outside of the frame, the second stands proud.
function surround(wall, u, v, w, h, profile) {
  const points = []
  for (const [margin, depth] of profile) {
    const a = w * 0.5 - margin
    const b = h * 0.5 - margin
    for (const [x, y] of [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ])
      points.push(...wall(u + x, v + y, depth))
  }
  const faces = []
  for (let i = 0; i < profile.length; i++) {
    const next = ((i + 1) % profile.length) * 4
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      faces.push(i * 4 + j, i * 4 + k, next + k, i * 4 + j, next + k, next + j)
    }
  }
  const g = new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(points, 3))
    .setIndex(faces)
    .toNonIndexed()
  g.computeVertexNormals()
  return g
}

// Interpolate the nine centres of the UGD inner sashes. The face of the
// glazing is set further aft than its opening in the interior lining.
function stern(u, v, depth) {
  return [-31.6496 + 0.01756 * u * u - 0.186 * v + depth, 8.626 - 0.00237 * u * u + v, -u]
}

function lights(paint) {
  const pitch = 1.1804
  const across = (profile, width = 5.065) => sweep(profile, 36, (v, d, t) => stern((2 * t - 1) * width, v, d))
  // The full-width sill has an eased nosing, a hollow and a fillet.
  paint(
    across([
      [-0.618, 0.057],
      [-0.618, 0.144],
      [-0.613, 0.151],
      [-0.603, 0.151],
      [-0.592, 0.158],
      [-0.584, 0.173],
      [-0.582, 0.191],
      [-0.574, 0.191],
      [-0.571, 0.207],
      [-0.565, 0.212],
      [-0.545, 0.212],
      [-0.539, 0.206],
      [-0.539, 0.057],
    ]),
    highlight
  )
  paint(
    across([
      [-0.631, 0.061],
      [-0.631, 0.134],
      [-0.617, 0.134],
      [-0.617, 0.061],
    ]),
    shadow
  )
  // Crown and necking just below the overhead.
  paint(
    across([
      [0.53, 0.045],
      [0.53, 0.147],
      [0.535, 0.153],
      [0.545, 0.153],
      [0.55, 0.145],
      [0.565, 0.145],
      [0.571, 0.151],
      [0.581, 0.169],
      [0.584, 0.195],
      [0.599, 0.195],
      [0.606, 0.215],
      [0.64, 0.215],
      [0.64, 0.045],
    ]),
    highlight
  )
  for (let i = -4; i <= 4; i++) {
    const u = i * pitch
    // Outside the inner glazing bead. Keep the aperture clear from the
    // window seat as well as from the middle of the room.
    paint(
      surround(stern, u, 0, 0.945, 1.155, [
        [0, 0.052],
        [0, 0.115],
        [0.006, 0.124],
        [0.018, 0.124],
        [0.026, 0.111],
        [0.04, 0.11],
        [0.045, 0.12],
        [0.055, 0.12],
        [0.062, 0.106],
        [0.062, 0.052],
      ]),
      enamel
    )
    if (i === 4) continue
    const z = u + pitch * 0.5
    // Split the pilaster at the sill. On the lower field the scribing
    // follows the line of the upholstered locker tops.
    const upright = (a, b, w, d, c) =>
      paint(
        sweep(
          [
            [0.026, -w],
            [d - 0.008, -w],
            [d, -w + 0.008],
            [d, w - 0.008],
            [d - 0.008, w],
            [0.026, w],
          ],
          1,
          (depth, du, t) => stern(z + du, a + (b - a) * t, depth)
        ),
        c
      )
    upright(-0.55, 0.544, 0.103, 0.172, enamel)
    upright(0.49, 0.506, 0.11, 0.182, shadow)
    upright(0.503, 0.536, 0.12, 0.195, highlight)
    const foot = -0.913 - 0.0023 * z * z
    upright(foot, -0.607, 0.102, 0.157, enamel)
    paint(
      surround(stern, z, (foot - 0.594) * 0.5, 0.137, -foot - 0.68, [
        [0, 0.154],
        [0, 0.162],
        [0.005, 0.169],
        [0.012, 0.169],
        [0.019, 0.159],
        [0.019, 0.154],
      ]),
      highlight
    )
  }
}

// Carry the sill's curve through the nine locker bays. The fixed furniture
// steps forward by up to 139 mm between bays. Leave the drawers and the
// loose upholstered pads square, joining them with a common ledge and plinth.
function lockers(paint, deckY) {
  const rail = (profile, bottom, c) =>
    paint(
      sweep(profile, 32, (dy, dx, t) => {
        const z = (1 - 2 * t) * 5.04
        const x = -30.765 + 0.01565 * z * z + dx
        const y = bottom ? deckY(x, 5.1, z) : 7.633 - 0.0046 * z * z
        return [x, y + dy, z]
      }),
      c
    )
  rail(
    [
      [-0.037, -0.16],
      [-0.037, 0.055],
      [-0.033, 0.061],
      [-0.026, 0.063],
      [-0.02, 0.07],
      [-0.018, 0.079],
      [-0.013, 0.084],
      [0.001, 0.084],
      [0.007, 0.078],
      [0.007, -0.16],
    ],
    false,
    enamel
  )
  rail(
    [
      [0.001, -0.124],
      [0.001, 0.06],
      [0.047, 0.06],
      [0.054, 0.055],
      [0.063, 0.055],
      [0.063, -0.124],
    ],
    true,
    shadow
  )
  // Scribe each stile to the deeper of the adjoining cases. Without these
  // returns the separation between two lockers opens straight onto the hull.
  for (let i = -4; i < 4; i++) {
    const seam = (i + 0.5) * 1.124
    const front = -30.795 + 0.01565 * (Math.abs(seam) + 0.562) ** 2
    paint(
      sweep(
        [
          [-0.15, -0.046],
          [0.002, -0.046],
          [0.008, -0.04],
          [0.008, 0.04],
          [0.002, 0.046],
          [-0.15, 0.046],
        ],
        1,
        (dx, du, t) => {
          const x = front + dx,
            z = seam - du
          return [x, t ? 7.62 - 0.0046 * z * z : deckY(x, 5.1, z) + 0.039, z]
        }
      ),
      enamel
    )
  }
}

// The original ochre is shared with the gun decks. Assign these faces
// their own paint after the fitting passes have identified the old trim.
function cabinetPaint(node, M) {
  const g = node.Static_inside.children.find((o) => o.material === M.paint).geometry
  const { color, position } = g.attributes
  const parts = components(
    g,
    (r, _g, _b, i) =>
      (Math.abs(r - 0.7211) < 0.002 || Math.abs(r - 0.7874) < 0.002) &&
      position.getX(i) < -30.2 &&
      position.getY(i) > 6.9 &&
      position.getY(i) < 9.4
  )
  let drawers = 0
  for (const {
    faces,
    mid: [x, y, z],
    size: [w, h, d],
    r,
  } of parts) {
    if (faces.length !== 12 || Math.abs(z) > 5.3) continue
    let c
    if (y > 7.3 && y < 7.43 && Math.abs(h - 0.3) < 0.002 && Math.abs(d - 0.899) < 0.002 && w < 0.032) {
      c = field
      drawers++
    } else if (Math.abs(w - 0.55) < 0.002 && Math.abs(d - 1.101) < 0.002 && h > 0.435 && h < 0.49) {
      // contacts() scribes the outer locker sides into the cambered deck.
      c = enamel
    } else if (x < -31.4 + 0.01756 * z * z && y > 7.695 && y < 9.34) {
      c = r < 0.75 ? field : enamel
    } else continue
    for (const j of faces) for (let k = j; k < j + 3; k++) color.setXYZ(g.index.getX(k), ...c.map(Math.sqrt))
  }
  color.needsUpdate = true
  return drawers
}

// Box in the existing hanging knees, running the rounded casing all the way
// to the skirting. The throat sweeps in to meet the cambered beam soffit.
function casing(paint, wall, u, deckY) {
  const knee = new T.CubicBezierCurve(
    new T.Vector2(0.0, 0.16),
    new T.Vector2(1.43, 0.22),
    new T.Vector2(1.705, 0.421),
    new T.Vector2(1.888, 1.32)
  )
  const section = [
    [-0.004, -0.129],
    [0.976, -0.129],
    [0.994, -0.121],
    [1, -0.11],
    [1, 0.11],
    [0.994, 0.121],
    [0.976, 0.129],
    [-0.004, 0.129],
  ]
  paint(
    sweep(section, 22, (r, du, t) => {
      const { x: h, y: d } = knee.getPoint(t)
      const point = wall(u + du, h, r * d)
      // The transverse beams do not slope fore and aft with the planking.
      const x = wall(u, h, 0)[0]
      const target = deckY(x, 7.25, point[2]) - 0.25
      point[1] += (target - wall(u + du, 1.888, r * d)[1]) * t ** 6
      return point
    }),
    enamel
  )
}

// Roll the lower arrises and form a quirk above them. Shoulder the casing
// into the inner lining, maintaining the transverse camber of the beam.
function overhead(paint, deckY, liningAt, x) {
  const cheek = [
    [0.164, 0.045],
    [0.164, 0.229],
    [0.16, 0.233],
    [0.16, 0.238],
    [0.168, 0.244],
    [0.168, 0.264],
    [0.164, 0.275],
    [0.155, 0.283],
    [0.144, 0.286],
  ]
  const profile = cheek.concat(cheek.map(([dx, h]) => [-dx, h]).reverse())
  const end = (side) => side * (liningAt(x - 0.165, deckY(x, 7.25, 5) - 0.05, side) - 0.006)
  const port = end(-1),
    starboard = end(1)
  paint(
    sweep(profile, 24, (dx, h, t) => {
      const z = starboard + (port - starboard) * t
      const centre = h < 0.05 ? x + dx : x
      return [x + dx, deckY(centre, 7.25, z) - h, z]
    }),
    enamel
  )
}

function sides(paint, deckY, liningAt, sign) {
  // The first and last bays are shorter to clear the seats and the first
  // gunport. Three complete frames follow the existing quarterdeck beams.
  const stations = [-30.655, ...beams, -25.13]
  function wall(u, h, d) {
    const x = -sign * u
    const floor = deckY(x, 5.1, 5.3)
    const y = deckY(x, 5.1, liningAt(x, floor + 0.03, sign)) + h
    const z = liningAt(x, y, sign)
    if (z < 4.5) throw Error('Cabin joinery outside the lining')
    return [x, y, sign * (z - d)]
  }
  // Close the strip between the last whole squares of floorcloth and the
  // lining, aft of the end of the exported deck. Otherwise the valance of
  // the cabin below shows through beside the outboard lockers.
  paint(
    sweep(
      [
        [-0.004, 0],
        [-0.004, 1],
        [0.024, 1],
        [0.029, 0.96],
        [0.029, 0],
      ],
      10,
      (h, d, t) => {
        const x = -29.84 - sign * 0.88 * (2 * t - 1)
        const edge = liningAt(x, deckY(x, 5.1, 5.3), sign)
        const z = sign * (edge - (edge - 4.956) * d)
        return [x, deckY(x, 5.1, z) + h, z]
      }
    ),
    shoe
  )
  for (const x of beams) casing(paint, wall, -sign * x, deckY)
  for (let i = 1; i < stations.length; i++) {
    const a = -sign * stations[i - 1],
      b = -sign * stations[i]
    const u = (a + b) / 2,
      span = Math.abs(b - a)
    const run = (profile, c) =>
      paint(
        sweep(profile, 4, (v, d, t) => wall(u + (t - 0.5) * span, v, d)),
        c
      )
    // Recessed lining under the raised panel. Leave a fine quirk below the
    // horizontal rail and a dark shoe at the margin of the floorcloth.
    run(
      [
        [0.045, -0.003],
        // Follow the change in tumblehome. A straight chord from sole to
        // overhead swallows the lower moulding at the after end of the room.
        [0.045, 0.03],
        [0.43, 0.031],
        [0.72, 0.032],
        [1.2, 0.032],
        [1.75, 0.031],
        [2.08, 0.03],
        [2.08, -0.003],
        [1.75, -0.004],
        [1.2, -0.005],
        [0.72, -0.005],
        [0.43, -0.004],
      ],
      field
    )
    run(
      [
        [-0.005, -0.003],
        [-0.005, 0.087],
        [0.075, 0.087],
        [0.089, 0.074],
        [0.089, -0.003],
      ],
      shoe
    )
    run(
      [
        [0.083, 0.025],
        [0.083, 0.078],
        [0.102, 0.078],
        [0.114, 0.06],
        [0.126, 0.06],
        [0.126, 0.025],
      ],
      enamel
    )
    run(
      [
        [0.651, 0.02],
        [0.651, 0.051],
        [0.665, 0.054],
        [0.67, 0.074],
        [0.681, 0.077],
        [0.69, 0.069],
        [0.725, 0.069],
        [0.727, 0.086],
        [0.742, 0.086],
        [0.747, 0.081],
        [0.747, 0.02],
      ],
      highlight
    )
    run(
      [
        [1.745, 0.023],
        [1.745, 0.065],
        [1.77, 0.065],
        [1.779, 0.052],
        [1.875, 0.052],
        [1.892, 0.06],
        [1.911, 0.095],
        [1.92, 0.143],
        [1.953, 0.143],
        [1.953, 0.023],
      ],
      enamel
    )
    for (const [bottom, top] of [
      [0.18, 0.591],
      [0.814, 1.681],
    ]) {
      const w = span - 0.376
      // The broad face is slightly recessed relative to its ogee surround.
      paint(
        surround(wall, u, (bottom + top) * 0.5, w, top - bottom, [
          [0, 0.022],
          [0, 0.05],
          [0.008, 0.058],
          [0.02, 0.058],
          [0.024, 0.051],
          [0.033, 0.05],
          [0.043, 0.063],
          [0.055, 0.063],
          [0.07, 0.039],
          [0.07, 0.022],
        ]),
        enamel
      )
    }
  }
}

export function joinery({ node, M, add, deckY, liningAt }) {
  let triangles = 0
  const paint = (g, c) => {
    triangles += g.attributes.position.count / 3
    add('paint', g, c, 0.36, 0.108)
  }
  lights(paint)
  lockers(paint, deckY)
  const drawers = cabinetPaint(node, M)
  for (const x of beams) overhead(paint, deckY, liningAt, x)
  for (const s of [-1, 1]) sides(paint, deckY, liningAt, s)
  return { sashes: 9, pilasters: 8, drawers, beams: beams.length, casings: 6, panels: 16, triangles }
}
