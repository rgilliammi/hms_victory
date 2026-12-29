import { components } from './components.js'
import * as T from 'three/webgpu'

// The 2022 orlop walk at 13m42s shows light planking, deep longitudinal
// members and crooks under the beams. Recover the run and tumblehome from
// the model's inner shell. The two splat paths have independent local origins.
const stock = [0.565, 0.496, 0.372]
const iron = [0.033, 0.028, 0.024]
const foot = [0.173, 0.109, 0.066]

export function orlopSide({ add, deckY, liningAt }) {
  const result = { courses: 0, braces: 0, gaps: 0 }
  for (const side of [-1, 1]) {
    function sample(x, t) {
      let w = 6,
        y
      for (let i = 0; i < 3; i++) {
        const a = deckY(x, -1.75, w),
          b = deckY(x, 0.62, w)
        y = a + (b - a) * t
        w = liningAt(x, y, side)
        if (!w) return null
      }
      return [x, y, w]
    }
    // Extrude open-backed strips into the hull. The field is set back from
    // each arris so the joint casts a grazing shadow on the lower board.
    function moulding(path, profile, color) {
      const points = [],
        indices = []
      const m = profile.length
      let rows = 0
      for (const x of path) {
        const row = profile.map(([t]) => sample(x, t))
        if (row.includes(null)) {
          result.gaps++
          rows = 0
          continue
        }
        for (let j = 0; j < m; j++) {
          const [a, b, w] = row[j],
            i = points.length / 3
          points.push(a, b, side * (w - profile[j][1]))
          if (rows && j) {
            const face = [i - m - 1, i - 1, i, i - m - 1, i, i - m]
            indices.push(...(side < 0 ? face : face.reverse()))
          }
        }
        rows++
      }
      if (!indices.length) return false
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
      g.setIndex(indices)
      g.computeVertexNormals()
      add('paint', g, color, 0.53, 0.044)
      return true
    }
    // Include the narrow lower stations where the counter meets the screen.
    const path = Array.from({ length: 301 }, (_, i) => -25.32 + i * 0.16)
    for (let i = 0; i < 10; i++) {
      const a = i / 10,
        b = (i + 1) / 10
      const depth = 0.021 + 0.002 * Math.sin(i * 13.1)
      if (
        moulding(
          path,
          [
            [a, 0.009],
            [a + 0.0019, depth],
            [b - 0.0019, depth],
            [b, 0.009],
          ],
          stock
        )
      )
        result.courses++
    }
    moulding(
      path,
      [
        [0, 0.01],
        [0, 0.066],
        [0.041, 0.066],
        [0.048, 0.054],
        [0.048, 0.018],
      ],
      foot
    )
    moulding(
      path,
      [
        [0.788, 0.018],
        [0.795, 0.064],
        [0.864, 0.064],
        [0.87, 0.016],
      ],
      stock
    )
    for (let i = 0; i < 26; i++) {
      const x = -24.2 + i * 1.76
      const shelf = sample(x, 0.815)
      if (!shelf || shelf[2] < 2.1) continue
      // Flat iron straps below the shelf, turning to take the beam end.
      if (
        !moulding(
          [x - 0.053, x + 0.053],
          [
            [0.33, 0.019],
            [0.331, 0.039],
            [0.348, 0.042],
            ...Array.from({ length: 12 }, (_, j) => [0.37 + j * 0.031, 0.044]),
            [0.72, 0.051],
            [0.759, 0.083],
            [0.778, 0.134],
            [0.796, 0.232],
            [0.815, 0.233],
            [0.798, 0.12],
            [0.776, 0.054],
            [0.741, 0.018],
          ],
          iron
        )
      )
        continue
      result.braces++
      for (const t of [0.37, 0.55, 0.718]) {
        const pos = sample(x, t)
        if (!pos) continue
        const bolt = new T.CylinderGeometry(0.018, 0.019, 0.024, 8).rotateX(Math.PI / 2)
        bolt.translate(x, pos[1], side * (pos[2] - (t > 0.7 ? 0.052 : 0.046)))
        add('metal', bolt, iron, 0.45, 0.04, 0.41)
      }
    }
  }
  return result
}

// The lower ends of the old hanging knees used a single half-beam at
// both ends of a 180 mm timber. Fit each cheek to the actual counter.
export function seatKneeFeet(g, liningAt) {
  const p = g.attributes.position
  let feet = 0
  for (const b of components(
    g,
    (r, _, blue, i) =>
      Math.abs(r - 0.49) < 0.003 &&
      Math.abs(blue - 0.245) < 0.003 &&
      p.getX(i) > -25.32 &&
      p.getX(i) < -19.5 &&
      p.getY(i) > 0 &&
      p.getY(i) < 2
  )) {
    if (Math.abs(b.size[0] - 0.18) > 0.004 || Math.abs(b.size[1] - 1.01) > 0.004) continue
    const side = Math.sign(b.mid[2])
    for (const face of b.faces)
      for (let j = 0; j < 3; j++) {
        const i = g.index.getX(face + j),
          y = p.getY(i)
        if (y > b.lo[1] + 0.002) continue
        const wall = liningAt(p.getX(i), y, side)
        if (wall) p.setZ(i, side * Math.max(Math.abs(p.getZ(i)), wall + 0.027))
      }
    feet++
  }
  p.needsUpdate = true
  return feet
}
