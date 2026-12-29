import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import { workshop } from './battery.js'
import { turnRange, turnRoom, riseRange, riseRoom, pipe, sources } from './pantry.js'

// Fit the hearth after the rivets, spits, plates, chains and lamps have
// been assembled in their original local frame. Both ports must see the
// counter and the driver must face aft. Only whole triangles move.
function station(x, y, z, metal, paint, wood) {
  if (x > 20.061 && x < 20.34 && Math.abs(z) < 0.146 && y > 4.785 && y < 5.547) return 2
  if (x < 15.421 || x > 18.79 || Math.abs(z) > 1.369 || y < 3.332 || y > 5.67) return 0
  if (x > 18.39) return y > 3.404 && y < 3.77 && z > 1.03 ? 3 : 0
  if (metal) {
    // Rings at the foot of the flue move with its cast collar.
    if (y > 5.528 && Math.hypot(x - 17.075, z) < 0.47 && Math.abs(Math.hypot(x - 17.25, z) - 0.3) > 0.002)
      return 4
    return 1
  }
  if (wood && y < 3.52) return 0
  if (paint && y > 5.11) return 0
  return y < 5.3 ? 1 : 0
}
export function rangeLayout({ node, body, M, lightwork }) {
  const imported = node.Static_inside.children.find((o) => o.material === M.metal).geometry
  const position = imported.attributes.position
  const old = components(
    imported,
    (_r, _g, _b, i) =>
      Math.abs(position.getX(i) - 17) < 0.63 &&
      Math.abs(position.getZ(i)) < 0.312 &&
      position.getY(i) > 5.22 &&
      position.getY(i) < 7.86
  )
  const original = old.find((b) => b.faces.length === 68 && b.size[1] > 2 && b.hi[1] > 7.8)
  if (!original) throw Error('Expected the original iron uptake')
  replaceParts(imported, [original], () => true)
  const stats = { range: 0, lamp: 0, tub: 0, collar: 0 }
  const visited = new Set()
  const cook = body.getObjectByName('Coppers')
  for (const mesh of [...node.Static_inside.children, ...body.children, ...cook.children]) {
    if (!mesh.isMesh || mesh.isInstancedMesh || visited.has(mesh.geometry) || mesh.position.lengthSq() > 0)
      continue
    const m = mesh.material,
      metal = m === M.metal,
      paint = m === M.paint,
      wood = m === M.wood
    if (
      !(metal || paint || wood || m === M.flame || m.name === 'Galley fire' || mesh.name.startsWith('Fixed '))
    )
      continue
    const g = mesh.geometry,
      { position: p, normal: n, source } = g.attributes
    if (!g.boundingBox) g.computeBoundingBox()
    const { min, max } = g.boundingBox
    if (max.x < 15.4 || min.x > 20.38 || max.y < 3.33 || min.y > 5.69 || min.z > 1.4 || max.z < -1.4) continue
    visited.add(g)
    const code = (i) => station(p.getX(i), p.getY(i), p.getZ(i), metal, paint, wood)
    const indices = g.index?.array,
      move = new Map()
    for (let j = 0; j < (indices?.length ?? p.count); j += 3) {
      const i = indices ? indices[j] : j
      if (p.getX(i) < 15.4 || p.getX(i) > 20.38) continue
      const tag = code(i)
      if (!tag) continue
      const b = indices ? indices[j + 1] : j + 1,
        c = indices ? indices[j + 2] : j + 2
      if (code(b) !== tag || code(c) !== tag) continue
      for (const k of [i, b, c]) move.set(k, tag)
    }
    if (!move.size) continue
    for (const [i, tag] of move) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      if (tag === 4) {
        p.setXYZ(i, x + 0.915, y + 0.042, z)
        stats.collar++
      } else {
        const room = tag === 2,
          bucket = tag === 3
        const pivot = room ? turnRoom : turnRange
        const step = room ? riseRoom : bucket ? -0.078 : riseRange
        p.setXYZ(i, pivot - x, y + step, -z)
        n?.setXYZ(i, -n.getX(i), n.getY(i), -n.getZ(i))
        if (source) source.setXYZ(i, pivot - source.getX(i), source.getY(i) + step, -source.getZ(i))
        if (room) stats.lamp++
        else if (bucket) stats.tub++
        else stats.range++
      }
    }
    p.needsUpdate = true
    if (n) n.needsUpdate = true
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const region = mesh.userData.opticalBounds
    if (region) {
      region.box.copy(g.boundingBox).expandByScalar(0.24)
      region.box.getCenter(region.center)
      region.box.getSize(region.extent).multiplyScalar(0.5)
    }
  }
  lightwork.targets.lamps = lightwork.targets.lamps.map((a) =>
    Math.abs(a[0] - 20.2) < 0.001 && Math.abs(a[1] - 5.05) < 0.12 ? sources([20.2, 5.0497, 0]) : a
  )
  // Offset the inclined funnel around the standing pillar and back into
  // the same weather-deck chimney. Keep both throat collars in contact.
  const { part, box, finish } = workshop()
  const path = new T.CatmullRomCurve3(pipe.map((v) => new T.Vector3(...v)))
  part('metal', new T.TubeGeometry(path, 42, 0.284, 30, false), [0.049, 0.042, 0.037], 0.49, 0.47, 0.124)
  for (const u of [0.058, 0.225, 0.44, 0.66, 0.891]) {
    const q = path.getPointAt(u),
      dir = path.getTangentAt(u)
    const angle = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
    part(
      'metal',
      new T.CylinderGeometry(0.302, 0.302, 0.036, 32, 1, true)
        .applyQuaternion(angle)
        .translate(...q.toArray()),
      [0.101, 0.089, 0.074],
      0.347,
      0.67,
      0.101
    )
  }
  const centre = turnRange - 16.9
  box(centre, 3.379, 0, 2.893, 0.121, 2.491, [0.063, 0.042, 0.025], 0.003, 'paint', 0.087)
  // The ends of the ladle rack hang from a cleat between the carlings.
  box(turnRange - 18.25, 5.434, 0, 0.086, 0.094, 2.888, [0.522, 0.46, 0.36], 0.006, 'paint', 0.104)
  for (const [k, g] of finish()) {
    const mesh = new T.Mesh(g, M[k])
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Range uptake and foot'
    body.add(mesh)
  }
  return stats
}
