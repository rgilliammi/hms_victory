import { sheer } from './deckLevel.js'

// Ranges of continuous outer planking in hull space. Each row bounds
// |X|, minimum Y, and minimum |Z|. Tumblehome, taper and wales are inside
// these limits on both sides. The tests sample the *cut* hull, including
// the holes, independently of the procedural port layout.
export const planks = [
  [14, -1.65, 6.0],
  [17, 0.06, 6.0],
  [20.5, 0.8, 5.42],
  [23, 0.8, 4.25],
  [19.6, -1.75, 3.9],
]
// Shorter and narrower than the broadside. Check these masks against
// both sides of the fitted skin, including the aftermost quarterdeck port.
export const quarters = [
  [-29.05, -24, 8.14, 10.55, 5.14, 6.15],
  [-29.05, -17.32, 8.14, 10.55, 5.08, 6.53],
  [-28.7, -22.85, 5.08, 7.87, 5.38, 6.72],
]
export const top = 8.38
export const beam = 8.17

// Cutters are vertical in scripts/hull.py. Leave at least 9 cm around
// the actual apertures. Keep the wider carronade opening forward.
const rows = [
  [-0.4, 1.37, 2.25, 0.62],
  [1.3, 3.62, 4.44, 0.59],
  [-0.4, 5.82, 6.56, 0.54],
  [1.3, 7.93, 8.65, 0.52],
]
function clear(x, X, y, Y) {
  // The carronade cuts a metre-wide opening at x=18.3.
  if (x <= 18.96 && X >= 17.64 && y <= 8.86 + sheer(18.3) && Y >= 7.79 + sheer(18.3)) return false
  // Entry port.
  if (x <= 3.59 && X >= 2.41 && y <= 5.01 && Y >= 2.89) return false
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (Y < r[1] - 0.11 || y > r[2] + 1.92) continue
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
  if (side + rz + guard >= planks[0][2]) return false
  const a = (eye - beam - guard) / (eye - side + rz)
  const dx = x - p.x,
    dy = y - p.y
  if ((x - rx < -16.9 || p.x < -16.9) && (y + ry > 4.8 || p.y > 4.8)) {
    for (let i = 0; i < quarters.length; i++) {
      const q = quarters[i]
      if (side + rz + guard >= q[4]) continue
      const begin = (eye - q[5] - guard) / (eye - side + rz)
      const end = (eye - q[4] + guard) / (eye - side - rz)
      const left = p.x + (dx - rx) * (dx < rx ? end : begin) - guard
      const right = p.x + (dx + rx) * (dx > -rx ? end : begin) + guard
      if (left < q[0] || right > q[1]) continue
      const low = p.y + (dy - ry) * (dy < ry ? end : begin) - guard
      const high = p.y + (dy + ry) * (dy > -ry ? end : begin) + guard
      if (low >= q[2] && high <= q[3] && clear(left, right, low, high)) return true
    }
  }
  if (y - ry - guard > top && p.y > top + guard) return false
  for (let i = 0; i < planks.length; i++) {
    const r = planks[i]
    if (side + rz + guard >= r[2]) break
    const b = (eye - r[2] + guard) / (eye - side - rz)
    const left = p.x + (dx - rx) * (dx < rx ? b : a) - guard
    const right = p.x + (dx + rx) * (dx > -rx ? b : a) + guard
    if (left < -r[0] || right > r[0]) continue
    const low = p.y + (dy - ry) * (dy < ry ? b : a) - guard
    const high = p.y + (dy + ry) * (dy > -ry ? b : a) + guard
    // Under the waterline the ship narrows again. A deeper band can
    // still hide this object, provided it also fits inside that taper.
    if (low < r[1] || high > top) continue
    return clear(left, right, low, high)
  }
  return false
}
