// Run in the assembled viewer. Compare the positions actually submitted
// to the shaped, loaded hull. The nominal section table used to build the
// timbers is not an independent check. Also fail on points below the keel
// where there is no intersection at all.
export function inspectBilge() {
  const { body, materials: M, node } = window.victory.ship
  const hull = node.Static_outside.children.find((m) => m.material === M.hull).geometry
  const p = hull.attributes.position,
    ix = hull.index.array
  const bins = new Map()
  const key = (x, y) => Math.floor(x * 2) * 64 + Math.floor(y * 3)
  for (let j = 0; j < ix.length; j += 3) {
    const a = ix[j],
      b = ix[j + 1],
      c = ix[j + 2]
    const x = p.getX(a),
      y = p.getY(a),
      z = p.getZ(a)
    const u = p.getX(b) - x,
      v = p.getY(b) - y,
      s = p.getX(c) - x,
      t = p.getY(c) - y
    const det = u * t - v * s
    const h = y + Math.min(0, v, t)
    if (h > 1.2 || Math.abs(det) < 1e-10) continue
    const tri = [x, y, z, t / det, -s / det, -v / det, u / det, p.getZ(b) - z, p.getZ(c) - z]
    const c0 = Math.floor(2 * (x + Math.min(0, u, s) - 1e-6)),
      c1 = Math.floor(2 * (x + Math.max(0, u, s) + 1e-6))
    const r0 = Math.floor(3 * (h - 1e-6)),
      r1 = Math.floor(3 * (y + Math.max(0, v, t) + 1e-6))
    for (let k = c0; k <= c1; k++)
      for (let i = r0; i <= r1; i++) {
        const id = k * 64 + i
        if (!bins.has(id)) bins.set(id, [])
        bins.get(id).push(tri)
      }
  }
  const stats = { points: 0, misses: 0, penetrating: 0, closest: 9, examples: [] }
  function check(name, x, y, z) {
    if (y > 1.2 || x < -27.5 || x > 26 || Math.abs(z) < 0.09) return
    const side = Math.sign(z)
    let width = -Infinity
    for (const a of bins.get(key(x, y)) || []) {
      const X = x - a[0],
        Y = y - a[1],
        u = a[3] * X + a[4] * Y,
        v = a[5] * X + a[6] * Y
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
        width = Math.max(width, side * (a[2] + a[7] * u + a[8] * v))
    }
    stats.points++
    const margin = width - Math.abs(z)
    if (width <= 0) stats.misses++
    else {
      stats.closest = Math.min(stats.closest, margin)
      if (margin < -0.002) stats.penetrating++
    }
    if (margin < -0.002 && stats.examples.length < 4)
      stats.examples.push([name, ...[x, y, z, width].map((n) => +n.toFixed(4))])
  }
  // Use the full, uncropped section indices. Several materials share a
  // vertex pool with their topsides. Never infer coverage from the
  // currently visible geometry, LOD, draw range or camera position.
  const skip = new Set()
  for (const o of [...node.Static_inside.children, ...body.children]) {
    if (
      !o.isMesh ||
      o.isInstancedMesh ||
      !o.matrix.equals(body.matrix.clone().identity()) ||
      o.userData.drawOnly ||
      o.name === 'Sun proxy' ||
      o.name === 'Visibility bounds'
    )
      continue
    const g = o.userData.sectionGeometry || o.geometry
    if (!g.attributes.position || skip.has(g)) continue
    skip.add(g)
    const pos = g.attributes.position,
      ids = g.index?.array
    const seen = ids && new Uint8Array(pos.count)
    for (let j = 0; j < (ids?.length ?? pos.count); j++) {
      const i = ids ? ids[j] : j
      if (seen) {
        if (seen[i]) continue
        seen[i] = 1
      }
      if (pos.getY(i) > 1.2) continue
      check(o.name || o.parent.name, pos.getX(i), pos.getY(i), pos.getZ(i))
    }
  }
  if (stats.points < 50000 || stats.misses || stats.penetrating)
    throw Error('Below-deck fittings crossed the actual shell ' + JSON.stringify(stats))
  return stats
}
