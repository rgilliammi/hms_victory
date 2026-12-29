import * as T from 'three/webgpu'
import { openPlanks } from './openTimber.js'
import { roundhouses, roundSteps } from './thresholds.js'

// Two internal heads off the upper deck. The lights and outside drums
// are survey constraints. The steps, lining and seat are interpretive.
const timber = [0.239, 0.128, 0.054],
  worn = [0.334, 0.201, 0.104],
  shadow = [0.088, 0.041, 0.016],
  iron = [0.032, 0.025, 0.018],
  cream = [0.59, 0.507, 0.399]

export function roundCuts(z) {
  // The two sloping head rails carry on through the exported drum.
  // Scribe them to the back of the lining, inside the drum's inradius.
  // Overlapping chords keep the reveal behind the staves on every bearing.
  const shoulders = [0.21, 0.31, 0.388, 0.45, 0.503, 0.548, 0.575]
  const recess = shoulders.map((w, i) => {
    const dx = Math.sqrt(0.594 ** 2 - w * w)
    const aft = Math.max(25.55, 25.75 - dx)
    return [
      [aft, i < 3 ? 6.91 : 6.985, z - w],
      [25.75 + dx, 8.73, z + w],
    ]
  })
  return [
    ...recess,
    // Stop the cut through the back of the drum below the weather deck.
    [
      [25.07, 6.51, z - 0.36],
      [25.555, 8.014, z + 0.36],
    ],
    // Remove the screen crossing the middle of the drum and the old sole.
    [
      [25.54, 6.51, z - 0.36],
      [25.84, 8.73, z + 0.36],
    ],
    [
      [25.8, 6.64, z - 0.36],
      [26.29, 6.98, z + 0.36],
    ],
  ]
}

// Short staves follow the curve of the drum. Leave a real reveal to each
// light, with the lining sitting inside the iron hoops and the head rail.
function lining(part, z) {
  const side = Math.sign(z)
  const stave = (a, w, y, h, paint, r = 0.55) => {
    const t = a * side
    const g = new T.BoxGeometry(0.05, h, 2 * r * Math.tan(w / 2) + 0.004)
      .rotateY(-t)
      .translate(25.75 + r * Math.cos(t), y, z + r * Math.sin(t))
    part(paint ? 'paint' : 'wood', g, paint ? cream : timber, 0.58, 0, paint ? 0.49 : 0.43)
  }
  for (let i = -9; i <= 8; i++) {
    const a = (i + 0.5) * 0.2
    stave(a, 0.2, 7.185, 0.64, false)
    stave(a, 0.2, 7.505, 0.045, false, 0.534)
    stave(a, 0.2, 7.875, 0.705, true)
    stave(a, 0.2, 8.217, 0.038, false, 0.536)
    if (a < -0.91 || a > 1.11) stave(a, 0.2, 8.375, 0.3, true)
    stave(a, 0.2, 8.537, 0.038, false, 0.536)
    stave(a, 0.2, 8.688, 0.302, true)
  }
  for (const a of [-0.8, -0.2, 0.4, 1]) stave(a, 0.2, 8.375, 0.3, true)
  stave(-0.95, 0.1, 8.375, 0.3, true)
  stave(1.15, 0.1, 8.375, 0.3, true)
  // Splay the sides back to meet the existing glazing and frames.
  for (const a of [-0.5, 0.1, 0.7]) {
    const t = a * side
    for (const dir of [-1, 1]) {
      const rail = (width, height, dx, dy) => {
        const g = new T.BoxGeometry(0.118, height, width)
          .translate(0.568, dy, dx)
          .rotateY(-t)
          .translate(25.75, 8.375, z)
        part('wood', g, worn, 0.48, 0, 0.57)
      }
      rail(0.021, 0.299, dir * 0.104, 0)
      rail(0.254, 0.029, 0, dir * 0.155)
    }
  }
  part(
    'paint',
    new T.CylinderGeometry(0.599, 0.6, 0.042, 28).translate(25.75, 8.825, z),
    cream,
    0.57,
    0,
    0.29
  )
}

function headSeat({ box, part }, z) {
  // A single moulded board with a roundover, clipped to the staves.
  const board = new T.Shape()
  board.moveTo(-0.18, -0.418)
  board.lineTo(-0.042, -0.418)
  board.bezierCurveTo(0.236, -0.221, 0.236, 0.221, -0.042, 0.418)
  board.lineTo(-0.18, 0.418)
  board.closePath()
  const opening = new T.Path()
  opening.absellipse(-0.008, 0, 0.119, 0.139, 0, Math.PI * 2, true)
  board.holes.push(opening)
  const g = new T.ExtrudeGeometry(board, {
    depth: 0.046,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 16,
  })
  part('wood', g.rotateX(Math.PI / 2).translate(26.137, 7.253, z), worn, 0.45, 0, 0.43)
  for (let i = -2; i <= 2; i++)
    box(25.987, 6.978, z + i * 0.161, 0.047, 0.453, 0.161, timber, 0.004, 'wood', 0.33)
  for (const side of [-1, 1])
    box(26.045, 7.155, z + side * 0.34, 0.184, 0.098, 0.068, shadow, 0.006, 'wood', 0.29)
  // Show the inside of the throat. Return into shadow above the gunwale.
  const sleeve = new T.CylinderGeometry(0.143, 0.091, 0.198, 28, 1, true)
  sleeve.scale(0.856, 1, 1).translate(26.129, 7.103, z)
  sleeve.index.array.reverse()
  const normals = sleeve.attributes.normal.array
  for (let i = 0; i < normals.length; i++) normals[i] *= -1
  part('wood', sleeve, shadow, 0.74, 0, 0.12)
  part(
    'wood',
    new T.CircleGeometry(0.102, 28).rotateX(-Math.PI / 2).translate(26.129, 7.005, z),
    iron,
    0.79,
    0,
    0.02
  )
}

export function fitHeads({ node, M, body, part, box }) {
  // The weather deck runs into the rear of each roundhouse. Open only
  // the part inside the drum, including the separate soffit below it.
  const cuts = openPlanks(
    { node, M, body },
    roundhouses.map((z) => [
      [25.253, 7.98, z - 0.339],
      [25.81, 8.209, z + 0.339],
    ])
  )
  for (const z of roundhouses) {
    const sign = Math.sign(z)
    let previous = 5.929
    for (const [a, b, h] of roundSteps) {
      box((a + b) / 2, h - 0.042, z, b - a, 0.084, 0.728, worn, 0.008, 'wood', 0.49)
      box(
        a + 0.043,
        (previous + h - 0.084) / 2,
        z,
        0.044,
        h - previous - 0.083,
        0.726,
        timber,
        0.004,
        'wood',
        0.31
      )
      for (const s of [-1, 1]) {
        box((a + b) / 2, h - 0.051, z + s * 0.377, b - a, 0.253, 0.076, timber, 0.006, 'wood', 0.36)
        part(
          'metal',
          new T.CylinderGeometry(0.011, 0.011, 0.004, 10).translate(a + 0.044, h, z + s * 0.313),
          iron,
          0.54,
          0.47,
          0.32
        )
      }
      previous = h
    }
    for (const s of [-1, 1]) {
      const r = z + s * 0.392
      box(25.614, 7.568, z + s * 0.446, 0.142, 2.313, 0.185, worn, 0.008, 'wood', 0.35)
      // The gunwale turns in under the outboard corner of the seat.
      // Continue the lining down over it with a raised return.
      box(25.825, 6.906, z + s * 0.382, 0.405, 0.222, 0.293, timber, 0.009, 'wood', 0.35)
      box(25.84, 7.016, z + s * 0.38, 0.368, 0.042, 0.315, worn, 0.006, 'wood', 0.41)
      box(25.39, 8.046, r, 0.475, 0.11, 0.116, timber, 0.006, 'wood', 0.36)
      box(25.956, 6.836, r, 0.7, 0.224, 0.086, timber, 0.007, 'wood', 0.32)
    }
    box(25.204, 8.044, z, 0.118, 0.094, 0.776, timber, 0.007, 'wood', 0.36)
    // A ledged door hangs open outboard, under the beam and clear of
    // the neighbouring route onto the beakhead grating.
    const r = z + sign * 0.423
    for (let i = 0; i < 5; i++)
      box(25.002 + i * 0.119, 7.307, r, 0.119, 1.342, 0.051, timber, 0.004, 'wood', 0.45)
    for (const h of [6.782, 7.824]) {
      box(25.246, h, r - sign * 0.035, 0.574, 0.098, 0.029, worn, 0.006, 'wood', 0.43)
      box(25.36, h, r - sign * 0.054, 0.405, 0.04, 0.012, iron, 0.003, 'metal', 0.34)
      part(
        'metal',
        new T.CylinderGeometry(0.016, 0.016, 0.14, 10).translate(25.547, h, r - sign * 0.059),
        iron,
        0.51,
        0.47,
        0.42
      )
    }
    box(25.064, 7.293, r - sign * 0.038, 0.046, 0.093, 0.036, iron, 0.004, 'metal', 0.48)
    part(
      'metal',
      new T.TorusGeometry(0.044, 0.006, 7, 22).translate(25.064, 7.274, r - sign * 0.058),
      iron,
      0.41,
      0.48,
      0.41
    )
    lining(part, z)
    headSeat({ box, part }, z)
  }
  return cuts
}
