import { sheer } from './deckLevel.js'

// Ranges of continuous outer planking in hull space. Each row bounds
// |X|, minimum Y, and minimum |Z|. Tumblehome, taper and wales are inside
// these limits on both sides. The tests sample the *cut* hull, including
// the holes, independently of the procedural port layout.
export const planks = [
  [17, 0.06, 6.0],
  [20.5, 0.8, 5.42],
  [23, 0.8, 4.25],
]
export const top = 8.38
export const beam = 8.17

// Cutters are vertical in scripts/hull.py. Leave at least 9 cm around
// the actual apertures and allow a port at every possible QD station.
const rows = [
  [-0.4, 1.37, 2.25, 0.62],
  [1.3, 3.62, 4.44, 0.59],
  [-0.4, 5.82, 6.56, 0.54],
  [1.3, 7.9, 8.75, 0.62],
]
function clear(x, X, y, Y) {
  // Entry port.
  if (x <= 3.59 && X >= 2.41 && y <= 5.01 && Y >= 2.89) return false
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (Y < r[1] - 0.11 || y > r[2] + 1.3) continue
    const start = r[0] + 3.4 * Math.ceil((x - r[3] - r[0]) / 3.4)
    for (let station = start; station <= X + r[3]; station += 3.4) {
      const rise = sheer(station)
      if (y <= r[2] + rise + 0.11 && Y >= r[1] + rise - 0.11) return false
    }
  }
  return true
}

// Only outside, with the eye safely beyond the near clip plane. Project
// the *whole* box through a slab containing the curved shell. Every line
// from the eye to the box crosses that slab. A single possible sightline
// through a gunport, over a rail or around an end keeps the batch.
export function acrossSide(p, x, y, z, rx, ry, rz, guard = 0) {
  const eye = Math.abs(p.z)
  if (eye < beam + 0.5 + guard) return false
  const side = p.z < 0 ? -z : z
  if (side + rz + guard >= planks[0][2] || (y - ry - guard > top && p.y > top + guard)) return false
  const a = (eye - beam - guard) / (eye - side + rz)
  const dx = x - p.x,
    dy = y - p.y
  for (let i = 0; i < planks.length; i++) {
    const r = planks[i]
    if (side + rz + guard >= r[2]) break
    const b = (eye - r[2] + guard) / (eye - side - rz)
    const left = p.x + (dx - rx) * (dx < rx ? b : a) - guard
    const right = p.x + (dx + rx) * (dx > -rx ? b : a) + guard
    if (left < -r[0] || right > r[0]) continue
    const low = p.y + (dy - ry) * (dy < ry ? b : a) - guard
    const high = p.y + (dy + ry) * (dy > -ry ? b : a) + guard
    if (low < r[1] || high > top) return false
    return clear(left, right, low, high)
  }
  return false
}
