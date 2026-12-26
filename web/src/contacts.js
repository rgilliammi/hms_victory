import { components, replaceParts } from './components.js'
import * as T from 'three/webgpu'
const V = (...v) => new T.Vector3(...v)
import { workshop } from './battery.js'

// Work in the unrotated ship frame. Open waist, weather decks and enclosed
// decks have different extents. Avoid altering continuous beams and hatch frames.
export function contacts(node, M, body, deckY) {
  const stats = { tested: 0, seated: 0, trimmed: 0, blade: 0 }
  const levels = [-1.75, 0.62, 2.9, 5.1, 7.25, 9.45]
  for (const group of [node.Static_inside, node.Static_outside])
    for (const mesh of group.children) {
      const mat = mesh.material,
        g = mesh.geometry
      if (!g.index || ![M.wood, M.cloth, M.metal, M.deck, M.paint].includes(mat)) continue
      const { position: p } = g.attributes
      const items = components(g)
      for (const b of items) {
        const [x, y, z] = b.mid,
          [w, h, d] = b.size
        // Signal locker. The exported rows interpenetrate and the bottom row
        // would otherwise snap to the poop deck instead of the shelf.
        if (
          group === node.Static_outside &&
          x < -29.9 &&
          x > -30.5 &&
          y > 11.3 &&
          y < 12.55 &&
          Math.abs(z) < 1.26
        ) {
          if (mat === M.cloth && Math.abs(h - 0.089) < 0.005 && Math.abs(d - 0.097) < 0.006) {
            const row = Math.round((y - 11.53) / 0.3167),
              bay = 0.3 * Math.round((z - 0.15) / 0.3) + 0.15
            const center = bay + 0.082 * Math.max(-1, Math.min(1, Math.round((z - bay + 0.0037) / 0.07)))
            const vertices = new Set()
            for (const j of b.faces) for (let k = 0; k < 3; k++) vertices.add(g.index.getX(j + k))
            for (const i of vertices)
              p.setXYZ(
                i,
                p.getX(i),
                11.511 + row * 0.3168 + (p.getY(i) - y) * 0.805,
                center + (p.getZ(i) - z) * 0.785
              )
          }
          continue
        }
        if (x < -31 || x > 27 || Math.abs(z) > 7.22 || w > 2.6 || d > 2.6 || h < 0.025 || h > 3.2) continue
        const floor = levels.filter(
          (l) => !(l === 9.45 && x > -16.8) && !(l === 7.25 && x > 0.48 && x < 12.53 && Math.abs(z) < 4.61)
        )
        const foot = b.lo[1],
          head = b.hi[1]
        const level = floor.find((l) => Math.abs(foot - deckY(x, l, z)) < 0.112)
        const cap = floor.find(
          (l) => Math.abs(head - deckY(x, l, z)) < 0.096 && foot < deckY(x, l, z) - 0.205
        )
        const leg = w < 0.255 && d < 0.255 && h > 0.138 && h < 1.3 && [M.wood, M.deck].includes(mat)
        const loose =
          (mat === M.cloth || mat === M.wood || mat === M.paint) && h < 0.84 && w < 1.34 && d < 1.34
        const ceiling =
          cap != null &&
          head > deckY(x, cap, z) + 0.001 &&
          group === node.Static_inside &&
          Math.max(w, d) < 0.53 &&
          h < 1.5
        if (level == null && !ceiling) continue
        stats.tested++
        if (!ceiling && !leg && !loose) continue
        if (
          (mat === M.paint && Math.abs(b.r - 0.1265) < 0.002) ||
          Math.abs(b.r - 0.7211) < 0.002 ||
          (Math.abs(b.r - 0.4899) < 0.002 && Math.max(w, d) > 0.84)
        )
          continue
        const eps = 0.0015,
          delta = level == null ? 0 : deckY(x, level, z) - foot
        if (!ceiling && Math.abs(delta) < 0.002 && Math.max(d, w) < 0.1) continue
        // Keep the attached hardware on chests and spars. Fit the broad contact
        // edge to the crown without skewing the upper faces of the object.
        if (!ceiling && !leg && delta < -0.047) continue
        if (!ceiling && Math.abs(delta) < 0.005 && Math.max(w, d) < 0.25) continue
        const verts = new Set()
        for (const j of b.faces) for (let t = 0; t < 3; t++) verts.add(g.index.getX(j + t))
        for (const i of verts) {
          const X = p.getX(i),
            Y = p.getY(i),
            Z = p.getZ(i)
          let H = Y
          if (level != null && (leg || loose)) {
            const seat = deckY(X, level, Z) - eps - foot
            // Stretch feet up to their joints. Small loose pieces keep their profile.
            H += leg
              ? seat * Math.max(0, 1 - (Y - foot) / h)
              : delta - eps + (seat - delta + eps) * Math.max(0, 1 - (Y - foot) / h)
          }
          if (ceiling) H = Math.min(H, deckY(X, cap, Z) - 0.027)
          p.setY(i, H)
        }
        if (ceiling) stats.trimmed++
        else stats.seated++
      }
      if (mat === M.paint)
        replaceParts(g, items, (b) => {
          if (
            Math.abs(b.mid[0] + 14.703) < 0.005 &&
            Math.abs(b.mid[2] + 0.2) < 0.006 &&
            Math.abs(b.size[0] - 0.6055) < 0.003
          ) {
            stats.blade++
            return true
          }
          return false
        })
      if (mat === M.wood)
        replaceParts(
          g,
          items,
          (b) =>
            Math.abs(b.mid[0] + 15.0642) < 0.003 &&
            Math.abs(b.mid[2] + 0.1788) < 0.003 &&
            Math.abs(b.size[0] - 0.1416) < 0.003
        )
      p.needsUpdate = true
    }
  // The saw is a single extruded outline in the handle's local frame.
  const { part, finish } = workshop()
  const shape = new T.Shape()
  shape.moveTo(-0.028, -0.046)
  shape.lineTo(0.6, -0.025)
  shape.lineTo(0.6, 0.03)
  for (let i = 53; i >= 0; i--) {
    const x = (0.6 * i) / 54,
      w = 0.6 / 54,
      z = 0.06 - 0.05 * x
    shape.lineTo(x + 0.64 * w, z + 0.008)
    shape.lineTo(x, z)
  }
  shape.lineTo(-0.028, 0.051)
  shape.closePath()
  const map = (g) =>
    g
      .rotateX(-Math.PI / 2)
      .rotateY(0.1)
      .translate(-15, -0.8006, -0.18)
  part(
    'metal',
    map(new T.ExtrudeGeometry(shape, { depth: 0.003, bevelEnabled: false })),
    [0.51, 0.505, 0.475],
    0.25,
    0.58,
    0.07
  )
  const grip = new T.CatmullRomCurve3([
    V(0.024, -0.043, 0.013),
    V(-0.086, -0.048, 0.013),
    V(-0.107, 0.015, 0.013),
    V(-0.018, 0.048, 0.013),
    V(0.019, 0.045, 0.013),
  ])
  part('wood', map(new T.TubeGeometry(grip, 44, 0.013, 16)), [0.133, 0.041, 0.014], 0.37, 0, 0.074)
  for (const v of [-0.043, 0.045])
    part(
      'metal',
      map(new T.CylinderGeometry(0.006, 0.006, 0.007, 18).rotateX(Math.PI / 2).translate(0.014, v, 0.026)),
      [0.56, 0.34, 0.107],
      0.27,
      0.59,
      0.07
    )
  for (const [type, g] of finish()) {
    const m = new T.Mesh(g, M[type])
    m.castShadow = m.receiveShadow = true
    body.add(m)
  }
  return stats
}
