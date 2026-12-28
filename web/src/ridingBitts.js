import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { components, replaceParts } from './components.js'
import { bittStations, standardProfile } from './bittStations.js'

// Falconer, BITS and Plate III. Use the extant cable lead and the original
// mortise centres. The scantlings and fasteners are reconstructions.
export function ridingBitts({ node, M, deckY, add }) {
  const timber = [0.196, 0.092, 0.039],
    iron = [0.043, 0.034, 0.027]
  const stats = { standards: 0, posts: 0, beams: 0, bolts: 0 }
  const stock = node.Static_inside.children.find((o) => o.material === M.wood && o.geometry.index)
  if (!stock) return stats
  const g = stock.geometry
  const pieces = components(g)
  const take = new Set()
  const find = (x, z, dims) =>
    pieces.find(
      (b) =>
        Math.abs(b.mid[0] - x) < 0.002 &&
        Math.abs(b.mid[2] - z) < 0.002 &&
        b.faces.length === 12 &&
        // The deck contact pass trims the portion of each upright
        // extending below the planking. Match its unchanged head.
        b.size.every((v, i) =>
          i === 1 && z !== 0
            ? v > 1.25 && v < 1.51 && Math.abs(b.hi[1] - deckY(x, 0.62) - 1.3) < 0.003
            : Math.abs(v - dims[i]) < 0.002
        )
    )
  const frames = []
  bittStations((x, z) => {
    const beam = find(x - 0.3, 0, [0.34, 0.36, 3.9]),
      post = find(x, z, [0.42, 1.5, 0.42])
    if (beam && post) frames.push({ x, z, beam, post })
  })
  if (frames.length !== 4) return stats
  function bolt(x, y, z, up = false, key = false) {
    const axis = up ? [0, 1, 0] : [-1, 0, 0]
    const at = (d) => [x + axis[0] * d, y + axis[1] * d, z]
    const turn = up ? 0 : Math.PI / 2
    for (const [radius, h, d] of [
      [0.047, 0.009, 0.0035],
      [0.026, key ? 0.058 : 0.018, key ? 0.034 : 0.015],
    ]) {
      const head = new T.CylinderGeometry(radius * 0.9, radius, h, 12).rotateZ(turn).translate(...at(d))
      add('metal', head, iron, 0.4, 0.06, 0.54)
    }
    if (key)
      add(
        'metal',
        new RoundedBoxGeometry(0.014, 0.134, 0.019, 1, 0.003).rotateX(0.16).translate(...at(0.026)),
        iron,
        0.41,
        0.06,
        0.56
      )
    stats.bolts++
  }
  for (const { x, z, beam, post } of frames) {
    if (!take.has(beam)) {
      const bar = new RoundedBoxGeometry(...beam.size, 2, 0.023).translate(...beam.mid)
      add('wood', bar, timber, 0.55)
      take.add(beam)
      stats.beams++
    }
    take.add(post)
    const floor = (X, Z) => deckY(X, 0.62, Z)
    const h = post.hi[1] - floor(x, z) + 0.008
    const upright = new RoundedBoxGeometry(0.42, h, 0.42, 2, 0.017).translate(x, post.hi[1] - h / 2, z)
    const p = upright.attributes.position
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < post.mid[1]) p.setY(i, p.getY(i) + floor(p.getX(i), p.getZ(i)) - floor(x, z))
    }
    add('wood', upright, [0.162, 0.075, 0.033], 0.56)
    stats.posts++
    const section = new T.Shape()
    section.moveTo(0.203, -0.009)
    for (const [u, v] of standardProfile) section.lineTo(u, v)
    section.lineTo(1.51, -0.009)
    section.closePath()
    const knee = new T.ExtrudeGeometry(section, {
      depth: 0.242,
      bevelThickness: 0.012,
      bevelSize: 0.009,
      bevelSegments: 2,
    })
    const q = knee.attributes.position
    for (let i = 0; i < q.count; i++) {
      const X = x + q.getX(i),
        Z = z + q.getZ(i) - 0.121
      q.setXYZ(i, X, q.getY(i) + floor(X, Z), Z)
    }
    knee.computeVertexNormals()
    add('wood', knee, [0.211, 0.101, 0.046], 0.58)
    stats.standards++
    for (const d of [-0.081, 0.081]) bolt(beam.lo[0], beam.mid[1] + d, z, false, true)
    for (const u of [0.925, 1.345]) {
      const j = standardProfile.findIndex((p) => p[0] >= u)
      const [a, b] = standardProfile[j - 1],
        [c, d] = standardProfile[j]
      bolt(x + u, floor(x + u, z) + b + ((u - a) * (d - b)) / (c - a) + 0.008, z, true)
    }
  }
  replaceParts(g, pieces, (b) => take.has(b))
  return stats
}
