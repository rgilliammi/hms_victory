import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { components, replaceParts } from './components.js'
import { workshop } from './battery.js'

// Retain the exported crown, end rake and flat top bearing. Only the two
// exposed lower arrises are eased. Reject unfamiliar or partial sections.
export function beamProfile(g, part) {
  const p = g.attributes.position,
    points = new Map()
  for (const face of part.faces)
    for (let j = 0; j < 3; j++) {
      const v = new T.Vector3().fromBufferAttribute(p, g.index.getX(face + j))
      if (Math.abs(Math.abs(v.x - part.mid[0]) - 0.15) > 0.002) return
      if (v.x < part.mid[0]) points.set(v.y + '/' + v.z, v)
    }
  if (points.size !== 14) return
  const row = [...points.values()].sort((a, b) => a.z - b.z)
  const vertices = [],
    normals = [],
    indices = []
  const add = (x, y, z, nx, ny, nz) => {
    vertices.push(x, y, z)
    const l = Math.hypot(nx, ny, nz)
    normals.push(nx / l, ny / l, nz / l)
  }
  for (let i = 0; i < 7; i++) {
    const [lo, hi] = row.slice(2 * i, 2 * i + 2).sort((a, b) => a.y - b.y)
    if (Math.abs(hi.y - lo.y - 0.24) > 0.003 || Math.abs(lo.z - hi.z) > 0.018) return
    const x = part.lo[0],
      end = part.hi[0]
    const radius = 0.011 + 0.0015 * Math.sin(x * 3 + lo.z)
    const slope = (lo.z - hi.z) / 0.24
    add(x, hi.y, hi.z, -1, 0, 0)
    for (const sign of [-1, 1])
      for (let k = 0; k <= 2; k++) {
        const a = ((sign < 0 ? k : 2 - k) * Math.PI) / 4
        // Midpoint of the 32-segment Blender bevel (qa/bay-detail.py).
        const lift = radius * (k === 1 ? 0.2319 : 1 - Math.sin(a))
        add(
          (sign < 0 ? x : end) - sign * radius * (k === 1 ? 0.2319 : 1 - Math.cos(a)),
          lo.y + lift,
          lo.z - lift * slope,
          sign * Math.cos(a),
          -Math.sin(a),
          -slope * Math.sin(a)
        )
      }
    add(end, hi.y, hi.z, 1, 0, 0)
    add(end, hi.y, hi.z, 0, 1, slope)
    add(x, hi.y, hi.z, 0, 1, slope)
    if (i)
      for (let j = 0; j < 9; j++) {
        if (j === 7) continue
        const b = (i - 1) * 10 + j
        indices.push(b, b + 1, b + 10, b + 10, b + 1, b + 11)
      }
  }
  for (const start of [0, 60]) {
    const b = vertices.length / 3
    for (let j = 0; j < 8; j++)
      add(...vertices.slice((start + j) * 3, (start + j) * 3 + 3), 0, 0, start ? 1 : -1)
    for (let j = 1; j < 7; j++) indices.push(b, b + (start ? j : j + 1), b + (start ? j + 1 : j))
  }
  const beam = new T.BufferGeometry()
  beam.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  beam.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  beam.setIndex(indices)
  return beam
}

export function dressBattery(group, M, body, deckY) {
  const shop = workshop(),
    stats = { beams: 0, benches: 0, tables: 0 }
  for (const item of group.children) {
    const paint = item.material === M.paint
    if (!paint && item.material !== M.deck) continue
    const g = item.geometry
    if (!g.index) continue
    const parts = components(g, (r) => Math.abs(r - (paint ? 0.787 : 0.65)) < 0.012)
    replaceParts(g, parts, (b) => {
      const [w, h, d] = b.size,
        [x, y, z] = b.mid
      if (paint) {
        if (
          b.faces.length !== 52 ||
          Math.abs(w - 0.3) > 0.002 ||
          d < 2 ||
          ![2.9, 5.1].some((level) => Math.abs(deckY(x, level, z) - y) < 0.46)
        )
          return false
        const beam = beamProfile(g, b)
        if (!beam) return false
        // Negative paint roughness tags athwartship grain without a new draw or attribute.
        shop.part('paint', beam, [b.r * b.r, b.g * b.g, b.b * b.b], -0.43, 0, 0.07)
        stats.beams++
      } else {
        const seat = Math.abs(w - 0.24) < 0.002 && Math.abs(d - 1.8) < 0.002
        const top = Math.abs(w - 0.62) < 0.002 && Math.abs(d - 2) < 0.002
        if (
          b.faces.length !== 12 ||
          Math.abs(h - 0.04) > 0.002 ||
          (!seat && !top) ||
          Math.abs(z) < 2.8 ||
          y > 5.1 ||
          y < 0.9
        )
          return false
        const board = new RoundedBoxGeometry(top ? w + 0.008 : w, h, d, 1, seat ? 0.009 : 0.008).translate(
          x,
          y,
          z
        )
        // Worn hand edges on the long sides, with an intact bearing surface.
        const n = board.attributes.normal,
          p = board.attributes.position
        shop.part('wood', board, [0.315, 0.184, 0.089], 0.51, 0, 0.08)
        const colour = board.attributes.color,
          finish = board.attributes.uv1
        for (let i = 0; i < n.count; i++) {
          const wear =
            Math.abs(n.getX(i)) *
            Math.max(0, 0.65 + 0.35 * Math.sin(p.getZ(i) * 4 + x)) *
            (n.getY(i) > 0.0 ? 1 : 0.42)
          finish.setX(i, 0.51 - 0.2 * wear)
          colour.setXYZ(i, colour.getX(i) + 0.058 * wear, colour.getY(i) + 0.061 * wear, colour.getZ(i))
        }
        stats[seat ? 'benches' : 'tables']++
      }
      return true
    })
  }
  for (const [key, geo] of shop.finish()) {
    const mesh = new T.Mesh(geo, M[key])
    mesh.name = 'Battery joinery ' + key
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
  return stats
}
