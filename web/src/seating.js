import { components } from './components.js'
import { workshop } from './battery.js'
import * as T from 'three/webgpu'

// The hull export uses square-cut, inclined ladder rails and planar hatch
// blocks. Fit their bottoms individually to the crown, preserving the treads.
export function seatTimbers(node, M, body, deckY, J) {
  const stats = { feet: 0, heads: 0, grates: 0, collars: 0, seats: [], coamings: 0 }
  for (const group of [node.Static_inside, node.Static_outside]) {
    for (const o of group.children) {
      if (o.material !== M.wood || !o.geometry.index) continue
      const g = o.geometry,
        p = g.attributes.position
      for (const b of components(g)) {
        const [x, y, z] = b.mid,
          [w, h, d] = b.size
        if (b.faces.length === 48 && Math.abs(h - 0.36) < 0.003 && Math.abs(d - 2.08) < 0.005)
          stats.coamings++
        if (b.faces.length !== 12) continue
        const hatch =
          Math.abs(z) < 0.004 &&
          Math.abs(h - 0.22) < 0.004 &&
          ((Math.abs(x - 23.6) < 0.01 && Math.abs(w - 1.44) < 0.005) ||
            (Math.abs(x + 11.6) < 0.01 && Math.abs(w - 1.74) < 0.005))
        const inside =
          group === node.Static_inside &&
          Math.abs(Math.abs(z) - 0.725) < 0.003 &&
          (Math.abs(x + 8.2) < 0.01 || Math.abs(x - 13.85) < 0.01)
        const waist =
          group === node.Static_outside &&
          ((Math.abs(x - 1.5) < 0.01 && z < 0) || (Math.abs(x - 11.5) < 0.01 && z > 0))
        if (
          !hatch &&
          (!(inside || waist) || w < 1.95 || w > 2.1 || Math.abs(d - 0.05) > 0.003 || h < 2 || h > 2.72)
        )
          continue
        const verts = [...new Set(b.faces.flatMap((i) => [0, 1, 2].map((t) => g.index.getX(i + t))))]
        const foot = verts.filter((i) => p.getY(i) < y),
          head = verts.filter((i) => p.getY(i) > y)
        const mean = (a, k) => a.reduce((v, i) => v + p.getComponent(i, k), 0) / a.length
        const x0 = mean(foot, 0),
          y0 = mean(foot, 1),
          slope = hatch ? 0 : (mean(head, 0) - x0) / (mean(head, 1) - y0)
        const level = [-1.75, 0.62, 2.9, 5.1, 7.25].find((l) => Math.abs(deckY(x0, l, z) - y0) < 0.075)
        if (level === undefined) continue
        for (const i of foot) {
          const a = p.getX(i),
            v = p.getY(i),
            c = p.getZ(i)
          let X = a
          for (let k = 0; k < 5; k++) X = a + slope * (deckY(X, level, c) - 0.001 - v)
          p.setXYZ(i, X, deckY(X, level, c) - 0.001, c)
        }
        if (inside) {
          // Stop the head at the inner cheek of the coaming. Leave 1 mm bearing.
          const [lo, hi] = J.hatches[x < 0 ? 'aft' : 'fwd']
          for (const i of head) p.setX(i, T.MathUtils.clamp(p.getX(i), lo - 0.001, hi + 0.001))
          stats.heads++
        }
        if (hatch) stats.grates++
        else stats.feet++
        stats.seats.push([
          x,
          z,
          level,
          Math.max(...foot.map((i) => Math.abs(p.getY(i) - deckY(p.getX(i), level, p.getZ(i))))),
        ])
      }
      p.needsUpdate = true
    }
  }
  // Retain the through flue. Add a riveted fire collar at both deck penetrations.
  const kit = workshop(),
    iron = [0.077, 0.054, 0.039]
  for (const [level, x] of [
    [5.1, 17.075],
    [7.25, 16.9],
  ]) {
    const y = deckY(x, level)
    const collar = new T.LatheGeometry(
      [
        [0.297, 0],
        [0.462, 0],
        [0.462, 0.019],
        [0.365, 0.029],
        [0.335, 0.083],
        [0.298, 0.083],
        [0.297, 0],
      ].map((a) => new T.Vector2(...a)),
      64
    )
    const pos = collar.attributes.position
    for (let i = 0; i < pos.count; i++)
      pos.setY(i, pos.getY(i) + deckY(pos.getX(i) + x, level, pos.getZ(i)) - y - 0.003)
    kit.part('metal', collar.translate(x, y, 0), iron, 0.49, 0.62, 0.43)
    for (let i = 0; i < 10; i++) {
      const a = x + 0.41 * Math.cos((i * Math.PI) / 5),
        c = 0.41 * Math.sin((i * Math.PI) / 5)
      kit.part(
        'metal',
        new T.CylinderGeometry(0.015, 0.018, 0.018, 6).translate(a, deckY(a, level, c) + 0.028, c),
        [0.18, 0.13, 0.082],
        0.4,
        0.65,
        0.5
      )
    }
    stats.collars++
  }
  for (const [type, g] of kit.finish()) {
    const o = new T.Mesh(g, M[type])
    o.castShadow = o.receiveShadow = true
    body.add(o)
  }
  return stats
}
