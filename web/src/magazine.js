import * as T from 'three'
import { fitBearer } from './trim.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A barrel store. The restored filling room has a different function. Fit
// the light screen above the passage to the existing lamp and leave the
// full width of the ladder landing clear. Dimensions are interpretive.
export function magazine(add, lamps) {
  const lamp = lamps.find(([x, y, z]) => Math.abs(x - 15.4) < 0.01 && y < -2 && Math.abs(z) < 0.01)
  if (!lamp || Math.abs(lamp[1] + 3.008) > 0.01) throw Error('Check magazine light position')
  const wash = [0.605, 0.565, 0.469],
    oak = [0.165, 0.084, 0.039],
    aged = [0.285, 0.118, 0.055],
    brass = [0.35, 0.209, 0.073]
  const board = (x, y, z, w, h, d, c = wash, t = 'paint', bevel = 0.004) => {
    const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d)
    g.translate(x, y, z)
    if (x > 19 && y - h / 2 < -5.72) fitBearer(g)
    add(t, g, c, t === 'metal' ? 0.44 : 0.58, 0.026, t === 'metal' ? 0.48 : 0)
  }
  const nail = (x, y, z, side) => {
    const g = new T.CylinderGeometry(0.009, 0.011, 0.006, 8).rotateZ((-side * Math.PI) / 2).translate(x, y, z)
    add('metal', g, brass, 0.36, 0.026, 0.55)
  }
  // Narrow drip bead under each grille.
  const front = 15.765
  board(15.38, -3.614, 0, 0.87, 0.112, 2.34)
  board(15.38, -2.26, 0, 0.87, 0.12, 2.34)
  board(15.01, -2.94, 0, 0.07, 1.26, 1.01, oak, 'wood')
  for (const s of [-1, 1]) {
    board(15.4, -2.94, s * 1.126, 0.73, 1.245, 0.082)
    board(front, -2.94, s * 1.094, 0.094, 1.24, 0.136)
    board(front, -2.94, s * 0.176, 0.088, 1.24, 0.069)
    board(front, -2.94, s * 0.632, 0.04, 1.23, 0.021, aged, 'metal')
    for (let j = 1; j < 6; j++)
      board(front, -2.94, s * (0.21 + (0.816 * j) / 6), 0.024, 1.22, 0.015, wash, 'paint', 0.002)
    for (let j = 1; j < 8; j++)
      board(front + 0.009, -3.55 + j * 0.1525, s * 0.618, 0.023, 0.016, 0.819, wash, 'paint', 0.002)
    for (const y of [-3.523, -2.355]) {
      board(front, y, s * 0.618, 0.109, 0.063, 0.819)
      for (const z of [0.261, 0.978]) nail(front + 0.055, y, s * z, 1)
    }
    board(front + 0.046, -3.57, s * 0.618, 0.058, 0.026, 0.84, oak, 'wood')
    // Three timber shelves already carry chocked barrels. Support their
    // exposed ends and put the intermediate uprights between the staves.
    for (const x of [15.55, 16.68, 18.24, 19.286]) {
      board(x, -4.955, s * 1.342, 0.086, 2.08, 0.093, oak, 'wood')
      for (let i = 0; i < 3; i++) board(x, -5.875 + i * 0.72, s * 1.695, 0.082, 0.093, 0.653, oak, 'wood')
    }
    for (let i = 0; i < 3; i++) {
      board(17.404, -5.854 + i * 0.72, s * 1.333, 3.756, 0.057, 0.06, oak, 'wood')
      board(17.404, -5.76 + i * 0.72, s * 1.314, 3.756, 0.048, 0.038, oak, 'wood')
    }
    // Pack the projecting shelf ends down to the copper sole.
    for (const x of [15.55, 19.286]) board(x, -5.919, s * 1.715, 0.104, 0.162, 0.72, oak, 'wood')
    // Narrow lap joints follow the casing. Keep all seams on the room
    // side of the old bulkhead. Leave the doorway and racks untouched.
    for (const [x, face] of [
      [15.054, 1],
      [19.346, -1],
    ]) {
      // Fold the copper against a full-height oak jamb. The plates below
      // overlap along their long edges, including at oblique viewing angles.
      board(x, -4.182, s * 0.575, 0.093, 3.636, 0.074, oak, 'wood')
      board(x + face * 0.046, -4.182, s * 0.607, 0.012, 3.636, 0.033, aged, 'metal', 0)
      // Keep the plated face with its laps even when the hull lining is trimmed.
      for (let j = 0; j < 5; j++)
        board(x - face * 0.014, -5.59 + j * 0.711, s * 1.128, 0.024, 0.711, 1.114, aged, 'metal', 0)
      for (let j = 0; j < 5; j++) {
        const y = -5.59 + 0.711 * j
        board(x, y, s * 1.128, 0.012, 0.018, 1.11, aged, 'metal', 0)
        for (let k = 0; k < 8; k++) nail(x + 0.007 * face, y, s * (0.633 + k * 0.14), face)
      }
    }
  }
  // Enclose the existing central pillar between the two lights.
  board(front, -2.94, 0, 0.048, 1.25, 0.295)
  for (const y of [-3.536, -3.004, -2.362]) for (const z of [-0.101, 0.101]) nail(front + 0.025, y, z, 1)
  return { lamp, screen: front, underside: -3.67, racks: 2 }
}
