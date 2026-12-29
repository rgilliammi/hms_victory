import { Ray, Vector3 } from 'three'

// Extract actual triangles in a small inspection volume. Use the full
// section index even when a visibility optimization has hidden a room.
// Plain, untransformed structure and workshop meshes use ship coordinates.
export function fittedPatch(bounds) {
  const mobile = window.aboard?.game
  const { body, node, materials = {} } = (mobile || window.victory).ship
  const names = new Map(Object.entries(materials).map(([k, v]) => [v, k]))
  // Include the portable hull batch and its separate deck faces. Use
  // either complete or distant indices independently of current culling.
  const distant = bounds[6]
  const cells =
    mobile &&
    new Map(
      mobile.cells
        .filter((c) => ['cell', 'plank', 'shell'].includes(c.type))
        .map((c) => [c.mesh, distant ? c.low : c.full])
    )
  const objects = mobile
    ? cells.keys()
    : [...node.Static_inside.children, ...node.Static_outside.children, ...body.children]
  const seen = new Set(),
    chunks = []
  const scale = mobile ? 450 : 1
  const [x0, y0, z0, x1, y1, z1] = bounds.slice(0, 6).map((v) => v * scale)
  for (const o of objects) {
    if (
      !o.isMesh ||
      o.isInstancedMesh ||
      (!mobile && !o.matrix.equals(body.matrix.clone().identity())) ||
      o.userData.drawOnly ||
      o.name === 'Visibility bounds' ||
      o.name === 'Sun proxy'
    )
      continue
    const g = o.userData.sectionGeometry || o.geometry
    if (!g.attributes.position || seen.has(g)) continue
    seen.add(g)
    const p = g.attributes.position,
      ix = (cells?.get(o) ?? g.index)?.array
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
      points.push(
        x / scale,
        y / scale,
        z / scale,
        u / scale,
        v / scale,
        w / scale,
        r / scale,
        s / scale,
        t / scale
      )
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

// Project each actual triangle through the thickness of a wheel. The
// nearest point to its axle over this slab bounds contact for every
// possible rotation, including the small interval between sampled poses.
export function wheelClearance(rows, origin, radius) {
  const [x, y, z] = origin
  const axial = (polygon, limit, sign) => {
    const output = []
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length]
      const h = sign * (a.x - limit),
        k = sign * (b.x - limit)
      if (h >= 0) output.push(a)
      if (h < 0 !== k < 0) output.push(a.clone().lerp(b, h / (h - k)))
    }
    return output
  }
  const p = new Vector3(),
    q = new Vector3(),
    r = new Vector3()
  const d = new Vector3()
  const result = []
  for (const sign of [-1, 1]) {
    const u = x + sign * 0.42,
      lo = u - 0.063,
      hi = u + 0.063
    let min = Infinity,
      hit
    for (const { object, material, vertices } of rows) {
      const bytes = Buffer.from(vertices, 'base64')
      const f = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
      for (let j = 0; j < f.length; j += 9) {
        if (Math.min(f[j], f[j + 3], f[j + 6]) > hi || Math.max(f[j], f[j + 3], f[j + 6]) < lo) continue
        const polygon = axial(
          axial([p.fromArray(f, j), q.fromArray(f, j + 3), r.fromArray(f, j + 6)], lo, 1),
          hi,
          -1
        )
        let winding = 0
        for (let i = 0; i < polygon.length; i++) {
          const a = polygon[i],
            b = polygon[(i + 1) % polygon.length]
          const h = a.y - y,
            k = a.z - z,
            v = b.y - a.y,
            w = b.z - a.z
          const t = Math.min(1, Math.max(0, -(h * v + k * w) / (v * v + w * w || 1)))
          if (h > 0 !== b.y > y && k - (w * h) / v > 0) winding++
          const re = Math.hypot(h + v * t, k + w * t)
          if (re < min) {
            min = re
            hit = { object, material, at: d.copy(a).lerp(b, t).toArray() }
          }
        }
        if (winding % 2) throw Error('Structure inside wheel hub ' + object)
      }
    }
    if (!hit || min - radius < 0.055)
      throw Error('Wheel strikes fittings ' + JSON.stringify({ u, min, radius, hit }))
    result.push({ x: u, clearance: min - radius, hit })
  }
  return result
}

export async function checkHelm(page) {
  const { origin, radius, cards } = await page.evaluate(() => {
    const { ship } = window.victory
    const wheel = ship.parts.wheel
    const inverse = wheel.matrixWorld.clone().invert()
    const v = wheel.position.clone()
    let radius = 0
    wheel.traverse((o) => {
      if (!o.isMesh) return
      const matrix = inverse.clone().multiply(o.matrixWorld)
      const p = o.geometry.attributes.position,
        ix = o.geometry.index?.array
      for (let i = 0; i < (ix?.length ?? p.count); i++) {
        v.fromBufferAttribute(p, ix ? ix[i] : i).applyMatrix4(matrix)
        radius = Math.max(radius, Math.hypot(v.y, v.z))
      }
    })
    const cards = ship.weather.cards.map((o) => o.position.toArray())
    return { origin: wheel.position.toArray(), radius, cards }
  })
  const [x, y, z] = origin
  if (
    cards.length !== 2 ||
    cards.some(
      ([a, b, c]) =>
        Math.abs(a + 16.55) > 0.002 || Math.abs(b - 9.48) > 0.055 || Math.abs(Math.abs(c) - 0.55) > 0.003
    )
  )
    throw Error('Detached compass ' + JSON.stringify(cards))
  if (x > -17.7 || x < -18.35 || Math.abs(radius - 0.88265) > 0.002)
    throw Error('Exposed or oversized wheel ' + JSON.stringify({ origin, radius }))
  const rows = await page.evaluate(fittedPatch, [x - 0.8, 7.94, -1.2, x + 0.8, 10.6, 1.2])
  const swept = wheelClearance(rows, origin, radius)
  const cast = probeSite(rows)
  for (const side of [-1, 1]) {
    const cover = cast([x + 0.42 * side, y + radius, z], [x + 0.42 * side, 10.6, z])[0]
    if (!cover || cover.material !== 'deck') throw Error('No roof above the helm')
  }
  // No raised rectangles from furniture in the compartment below.
  for (let i = -3; i <= 3; i++)
    for (let j = -2; j <= 2; j++) {
      const a = x + i * 0.08,
        b = z + j * 0.026
      const floor = cast([a, 8.36, b], [a, 7.94, b])[0]
      if (floor?.material !== 'deck') throw Error('Clipped quarterdeck ' + JSON.stringify({ a, b, floor }))
    }
  return { origin, radius, cards, swept }
}
