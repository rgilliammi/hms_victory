// In-page, ship-local triangle soup. Nine position floats, linear RGB, roughness, metalness.
// Negative roughness marks a tackle centreline with radius in the last slot.
export function snapshot() {
  const ship = window.victory.ship
  const inv = ship.root.matrixWorld.clone().invert()
  const transform = inv.clone()
  const verts = [0, 1, 2].map(() => ship.body.position.clone())
  const chunks = []
  let batch = []
  function flush() {
    chunks.push(String.fromCharCode(...new Uint8Array(new Float32Array(batch).buffer)))
    batch = []
  }
  const outside = (points) =>
    ['x', 'y', 'z'].some(
      (key, j) =>
        points.every((p) => p[key] < [-3, 2.65, -12.5][j]) || points.every((p) => p[key] > [12, 5.55, 8][j])
    )
  ship.root.traverseVisible((o) => {
    if (!o.isMesh || o.name === 'Laid breeching') return
    const g = o.geometry,
      a = g.attributes,
      c = a.color,
      uv = a.uv1
    if (o === ship.ropes) {
      for (let i = 0; i < g.instanceCount; i++) {
        if (a.rY.getW(i) > -3) continue
        const p = verts[0].fromBufferAttribute(a.rP, i),
          q = verts[1].fromBufferAttribute(a.rQ, i)
        if (!outside([p, q]))
          batch.push(...p.toArray(), ...q.toArray(), 0, 0, 0, 0.31, 0.22, 0.12, -1, a.rP.getW(i))
        if (batch.length > 7000) flush()
      }
      return
    }
    // The entry platform casts real shadows through the doorway. It uses
    // linear vertex colours and a standard material without the ship UV pack.
    const gangway = o.name === 'Entry gangways'
    if (!c || (!uv && !gangway) || g.isInstancedBufferGeometry) return
    const matrix = inv.clone().multiply(o.matrixWorld)
    for (let j = 0; j < (o.isInstancedMesh ? o.count : 1); j++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(j, transform)
        transform.premultiply(matrix)
      } else transform.copy(matrix)
      const end = Math.min(g.drawRange.start + g.drawRange.count, g.index?.count ?? a.position.count)
      for (let t = g.drawRange.start; t + 2 < end; t += 3) {
        let k
        for (let v = 0; v < 3; v++) {
          k = g.index ? g.index.getX(t + v) : t + v
          verts[v].fromBufferAttribute(a.position, k).applyMatrix4(transform)
        }
        if (outside(verts)) continue
        for (const p of verts) batch.push(p.x, p.y, p.z)
        if (gangway) batch.push(c.getX(k), c.getY(k), c.getZ(k), o.material.roughness, 0)
        else batch.push(c.getX(k) ** 2, c.getY(k) ** 2, c.getZ(k) ** 2, uv.getX(k), 1 - uv.getY(k))
        if (batch.length > 7000) flush()
      }
    }
  })
  flush()
  return btoa(chunks.join(''))
}
