import { Ray, Vector3 } from 'three'

// Extract actual triangles in a small inspection volume. Use the full
// section index even when a visibility optimization has hidden a room.
// Plain, untransformed structure and workshop meshes use ship coordinates.
export function fittedPatch(bounds) {
  const { body, node, materials } = window.victory.ship
  const names = new Map(Object.entries(materials).map(([k, v]) => [v, k]))
  const objects = [...node.Static_inside.children, ...node.Static_outside.children, ...body.children]
  const seen = new Set(),
    chunks = []
  const [x0, y0, z0, x1, y1, z1] = bounds
  for (const o of objects) {
    if (
      !o.isMesh ||
      o.isInstancedMesh ||
      !o.matrix.equals(body.matrix.clone().identity()) ||
      o.userData.drawOnly ||
      o.name === 'Visibility bounds' ||
      o.name === 'Sun proxy'
    )
      continue
    const g = o.userData.sectionGeometry || o.geometry
    if (!g.attributes.position || seen.has(g)) continue
    seen.add(g)
    const p = g.attributes.position,
      ix = g.index?.array
    const points = []
    for (let j = 0; j < (ix?.length ?? p.count); j += 3) {
      const a = ix ? ix[j] : j,
        b = ix ? ix[j + 1] : j + 1,
        c = ix ? ix[j + 2] : j + 2
      const x = p.getX(a),
        u = p.getX(b),
        r = p.getX(c)
      if (Math.max(x, u, r) < x0 || Math.min(x, u, r) > x1) continue
      const y = p.getY(a),
        v = p.getY(b),
        s = p.getY(c)
      if (Math.max(y, v, s) < y0 || Math.min(y, v, s) > y1) continue
      const z = p.getZ(a),
        w = p.getZ(b),
        t = p.getZ(c)
      if (Math.max(z, w, t) < z0 || Math.min(z, w, t) > z1) continue
      points.push(x, y, z, u, v, w, r, s, t)
    }
    if (points.length)
      chunks.push({
        object: o.name || o.parent.name,
        material: names.get(o.material) ?? 'custom',
        vertices: new Uint8Array(new Float32Array(points).buffer).toBase64(),
      })
  }
  return chunks
}

export function probeSite(rows) {
  const ray = new Ray(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    point = new Vector3()
  const meshes = rows.map(({ object, material, vertices }) => {
    const bytes = Buffer.from(vertices, 'base64')
    const data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
    return { object, material, data }
  })
  return (from, to) => {
    ray.origin.fromArray(from)
    ray.direction.fromArray(to).sub(ray.origin)
    const length = ray.direction.length()
    ray.direction.normalize()
    const result = []
    for (const { object, material, data } of meshes) {
      for (let j = 0; j < data.length; j += 9) {
        if (
          !ray.intersectTriangle(
            a.fromArray(data, j),
            b.fromArray(data, j + 3),
            c.fromArray(data, j + 6),
            false,
            point
          )
        )
          continue
        const distance = point.distanceTo(ray.origin)
        if (distance <= length) result.push({ object, material, distance, at: point.toArray() })
      }
    }
    return result.sort((a, b) => a.distance - b.distance)
  }
}

export async function checkHeads(page, visits) {
  const results = []
  for (const {
    position: { x, z },
    eye,
  } of visits) {
    const side = Math.sign(z),
      center = side * 3.15
    const cast = probeSite(
      await page.evaluate(fittedPatch, [24.5, 6.1, center - 0.7, 26.5, 8.7, center + 0.7])
    )
    let lights = 0,
      samples = 0
    for (const a of [-0.5, 0.1, 0.7]) {
      const hit = cast(
        [x, eye, z],
        [25.75 + 0.69 * Math.cos(a), 8.375, center + side * 0.69 * Math.sin(a)]
      )[0]
      if (hit?.object !== 'Cabin lights')
        throw Error('No view through a roundhouse light ' + JSON.stringify({ side, a, hit }))
      lights++
    }
    // A sightline can be correct even while structure intersects the seat.
    // Check each side of the seat, its opening, and the space above it.
    for (let i = -5; i <= 5; i++) {
      const r = center + i * 0.052
      const hits = cast([26.13, 8.08, r], [26.13, 7.13, r])
      const h = hits[0]
      if (Math.abs(i) < 3 ? h : h?.object !== 'Beakhead doors and steps' || Math.abs(h.at[1] - 7.26) > 0.016)
        throw Error('Seat or trunk obstruction ' + JSON.stringify({ r, h }))
      for (let j = 0; j < 5; j++) {
        const y = 7.29 + j * 0.109
        const hit = cast([25.71, y, r], [26.17, y, r])[0]
        if (hit) throw Error('Timber crosses the roundhouse ' + JSON.stringify(hit))
        samples++
      }
    }
    for (const dx of [24.67, 24.8, 24.93, 25.01, 25.21, 25.38, 25.53, 25.71]) {
      for (const offset of [-0.12, 0, 0.12]) {
        const y = dx < 25 ? 6.18 : dx < 25.375 ? 6.32 : dx < 25.6875 ? 6.57 : 6.82
        const hit = cast([dx, y + 0.02, center + offset], [dx, y + 1.34, center + offset])[0]
        if (hit) throw Error('Visible timber obstructs the stair ' + JSON.stringify(hit))
        samples++
      }
    }
    results.push({ side, lights, samples })
  }
  return results
}
