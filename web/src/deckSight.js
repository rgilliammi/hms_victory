// A deck hides an assembly only if its entire projected footprint is over
// a continuous area of planking. Bounds in metres, inside the tapered
// edges of the grids in scripts/core.py and scripts/interior.py. The orlop
// loses more than half its width aft of the mainmast.
const planking = [
  [
    -1.75,
    0.22,
    [
      [-23, 22, 1.82],
      [-19, 21, 3.58],
      [-15, 18, 5.26],
      [-11, 14, 6.14],
    ],
  ],
  [
    0.62,
    1.57,
    [
      [-25, 24, 3.56],
      [-22, 22, 4.84],
      [-18, 19, 6.01],
      [-13, 16, 6.78],
    ],
  ],
  [
    2.9,
    1.57,
    [
      [-25, 24, 4.68],
      [-24, 21, 5.84],
      [-20, 18, 6.47],
    ],
  ],
  [
    5.1,
    1.57,
    [
      [-25, 24, 4.36],
      [-24, 20, 5.64],
      [-20, 17, 6.06],
    ],
  ],
  [
    7.25,
    1.57,
    [
      [-25, 24, 4.2],
      [-24, 20, 5.27],
      [-20, 17, 5.63],
    ],
  ],
]
const plans = new WeakMap()
export function deckPlan(body) {
  if (plans.has(body)) return plans.get(body)
  const levels = planking.map(([h, rise, extents]) => {
    // Openings in the original deck grids, with space for the coaming.
    const holes = [[-9.75, -6.78, -1.32, 1.32]]
    if (h < 7.25) holes.push([12.48, 15.46, -1.32, 1.32])
    if (h < 5.1) holes.push([3.6, 7.64, -1.6, 1.6])
    if (h === 7.25) holes.push([0, 13, -9, 9])
    return { h, low: h - 0.06, high: h + rise, extents, holes, cuts: [] }
  })
  // Short, steep after sections. Extending the flat runs to the stern
  // would make their vertical guard too tall to be useful amidships.
  // The poop is pierced at the actual glazed skylight in apertures.js.
  for (const [h, end, start, width, low, high] of [
    [9.45, -31.1, -17.05, 4.47, 0.57, 2.21],
    [7.25, -29.78, -20.75, 4.92, 0.84, 2.06],
    [5.1, -28.65, -20.75, 5.39, 0.84, 1.96],
    [2.9, -26.83, -20.75, 5.52, 0.84, 1.82],
  ])
    levels.push({
      h,
      low: h + low,
      high: h + high,
      extents: [[end, start, width]],
      holes: [],
      cuts: [],
      aft: true,
    })
  plans.set(body, levels)
  return levels
}

// Every opening in a fitted plank must open the sightline too. Record the
// actual cut, not a separate list of named places that can become outdated.
export function registerOpenings(body, bounds) {
  for (const [[x, y, z], [X, Y, Z]] of bounds) {
    for (const deck of deckPlan(body)) {
      if (y > deck.high || Y < deck.low) continue
      deck.holes.push([x - 0.12, X + 0.12, z - 0.12, Z + 0.12])
      deck.cuts.push([x - 0.12, y - 0.04, z - 0.12, X + 0.12, Y + 0.04, Z + 0.12])
    }
  }
}
function solid(deck, x, X, z, Z) {
  const side = Math.max(-z, Z)
  const ranges = deck.extents
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i]
    if (x < r[0] || X > r[1] || side > r[2]) continue
    for (let j = 0; j < deck.holes.length; j++) {
      const h = deck.holes[j]
      if (x <= h[1] && X >= h[0] && z <= h[3] && Z >= h[2]) return false
    }
    return true
  }
  return false
}

// Bound the blend along every ray in the cone from the eye to the box.
// For either sign of X and Z its extrema occur at the near or far bound.
// Extend the slab by the cached camera travel in each direction.
export function acrossDeck(plan, p, x, y, z, rx, ry, rz, guard = 0) {
  const dx = x - p.x,
    dz = z - p.z,
    dy = y - p.y
  for (let i = 0; i < plan.length; i++) {
    const deck = plan[i],
      low = deck.low - guard,
      high = deck.high + guard
    if (deck.aft && x - rx - guard > -17 && p.x - guard > -17) break
    let a, b
    if (p.y > high && y + ry < low) {
      a = (p.y - high) / (ry - dy)
      b = (p.y - low) / (-dy - ry)
    } else if (p.y < low && y - ry > high) {
      a = (low - p.y) / (dy + ry)
      b = (high - p.y) / (dy - ry)
    } else continue
    const left = p.x + (dx - rx) * (dx < rx ? b : a) - guard
    const right = p.x + (dx + rx) * (dx > -rx ? b : a) + guard
    const near = p.z + (dz - rz) * (dz < rz ? b : a) - guard
    const far = p.z + (dz + rz) * (dz > -rz ? b : a) + guard
    if (solid(deck, left, right, near, far)) return true
  }
  return false
}
