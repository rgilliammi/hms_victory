import * as T from 'three/webgpu'

// The standard upright crosses the outer end of two tables. Their batten
// and both holes move together, rather than kinking the run of either line.
export function battensAt(x, z) {
  const station = Math.round(x * 10)
  return [-1, 1].map(
    (s) => z + s * (0.89 - (s === Math.sign(z) ? ({ 13: 0.115, 200: 0.2 }[station] ?? 0) : 0))
  )
}

export const slingSpacing = 0.258

// Extrude the plan including all the bores. An annular ferrule lines each
// opening. The 22 mm rope can be withdrawn through the 26 mm clear diameter.
export function boredBoard(x, y, z, width, h, d, rows, edge = 0.004) {
  const a = width / 2 - edge,
    b = d / 2 - edge
  const shape = new T.Shape()
  shape.moveTo(-a, -b)
  shape.lineTo(-a, b)
  shape.lineTo(a, b)
  shape.lineTo(a, -b)
  shape.closePath()
  for (const row of rows)
    for (const side of [-1, 1]) {
      const hole = new T.Path()
      // ExtrudeGeometry expands the outer contour and contracts each hole.
      // Compensate its polygonal offset or the wood will close on the rope.
      hole.absarc(side * slingSpacing, z - row, 0.016 + edge / Math.cos(Math.PI / 16), 0, Math.PI * 2, false)
      shape.holes.push(hole)
    }
  return new T.ExtrudeGeometry(shape, {
    depth: h - 2 * edge,
    bevelEnabled: true,
    bevelThickness: edge,
    bevelSize: edge,
    bevelSegments: 2,
    curveSegments: 8,
    steps: 1,
  })
    .rotateX(-Math.PI / 2)
    .translate(x, y + edge - h / 2, z)
}
export function bush(x, y, z) {
  const profile = [
    [0.013, -0.071],
    [0.02, -0.071],
    [0.02, -0.068],
    [0.016, -0.066],
    [0.016, 0.014],
    [0.024, 0.02],
    [0.024, 0.022],
    [0.02, 0.024],
    [0.014, 0.024],
    [0.013, 0.022],
    [0.013, -0.071],
  ]
  return new T.LatheGeometry(
    profile.map((q) => new T.Vector2(...q)),
    18
  ).translate(x, y, z)
}

// Keep the rims and linings intact in both mesh reductions. Bucket by
// station before searching for a bore so most vertices need no distance test.
export function boreMask(leads) {
  const byX = new Map()
  for (const { foot } of leads) {
    const key = Math.round(foot[0] * 10)
    for (const k of [key - 1, key, key + 1]) {
      if (!byX.has(k)) byX.set(k, [])
      byX.get(k).push(foot)
    }
  }
  return (x, y, z) => {
    if (Math.abs(z) < 2.33 || y < 0.89 || y > 5.3) return false
    const rows = byX.get(Math.round(x * 10))
    if (rows)
      for (const [a, b, c] of rows)
        if (Math.abs(a - x) < 0.026 && Math.abs(z - c) < 0.026 && y <= b + 0.004 && y > b - 0.115) return true
    return false
  }
}
