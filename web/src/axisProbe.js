import { Ray, Vector3 } from 'three'

// Fitted timbers and sewn trim use axis-aligned probes. Bucket triangles
// in the plane normal to the ray. Preserve the original two-sided triangle
// test and include the shared boundaries of neighbouring bins.
export function axisProbe(geometry, across, density, end = Infinity) {
  const along = 2 - across
  const { position } = geometry.attributes
  const index = geometry.index.array
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  const hit = new Vector3(),
    ray = new Ray()
  ray.direction.set(0, 0, 0)
  const cell = (x) => Math.floor(x * density)
  const rows = new Map()
  function face(i) {
    a.fromBufferAttribute(position, index[i])
    b.fromBufferAttribute(position, index[i + 1])
    c.fromBufferAttribute(position, index[i + 2])
  }
  for (let i = 0; i < index.length; i += 3) {
    face(i)
    const u = a.getComponent(along),
      v = b.getComponent(along),
      w = c.getComponent(along)
    if (Math.min(u, v, w) >= end) continue
    const x0 = cell(Math.min(u, v, w) - 1e-7),
      x1 = cell(Math.max(u, v, w) + 1e-7)
    const y0 = cell(Math.min(a.y, b.y, c.y) - 1e-7),
      y1 = cell(Math.max(a.y, b.y, c.y) + 1e-7)
    for (let y = y0; y <= y1; y++) {
      let row = rows.get(y)
      if (!row) rows.set(y, (row = new Map()))
      for (let x = x0; x <= x1; x++) {
        let bin = row.get(x)
        if (!bin) row.set(x, (bin = []))
        bin.push(i)
      }
    }
  }
  return (point, sign) => {
    const bin = rows.get(cell(point[1]))?.get(cell(point[along]))
    if (!bin) return Infinity
    ray.origin.fromArray(point)
    ray.direction.setComponent(across, sign)
    let best = Infinity
    for (const i of bin) {
      face(i)
      if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin))
    }
    return best
  }
}

export function clothProbe(geometry, across, direction) {
  const distance = axisProbe(geometry, across, 32)
  return (point, lift) => {
    const best = distance(point, -direction)
    if (best === Infinity) return null
    const at = point.slice()
    at[across] -= direction * best
    at[across] += direction * lift
    return at
  }
}
