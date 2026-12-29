import { BufferGeometry, BufferAttribute, Box3, Vector3 } from 'three/webgpu'

// Cull contiguous runs of complete triangles without changing vertex IDs,
// face order or draw count. The camera owns only a scratch index stream.
// Shadow volumes must use their own stream independent of the camera.
// A caster which can reach a visible receiver lies somewhere along
// receiver + t * light, t >= 0. Only clipping planes that keep the
// direction towards the sun are safe. Leave room for the comparison
// filter, shadow bias, and the receiving surface's normal offset.
export function casterVolume(volume, frustum, light) {
  volume.copy(frustum)
  for (const plane of volume.planes) {
    if (plane.normal.dot(light) < 0.0001) {
      // Replace the opening side with a tangent plane through a frustum
      // edge. A positive combination of two inside half-spaces is inside
      // for every receiver, and the sun direction cancels out.
      const dot = plane.normal.dot(light)
      let other = null,
        best = 0
      for (const q of frustum.planes) {
        const along = q.normal.dot(light)
        if (along <= 0 || plane.normal.dot(q.normal) < -0.9999) continue
        if (along > best) {
          best = along
          other = q
        }
      }
      if (other && dot < 0) {
        plane.normal.multiplyScalar(best).addScaledVector(other.normal, -dot)
        plane.constant = plane.constant * best - dot * other.constant
        plane.normalize()
        plane.constant += 0.3
      } else {
        plane.normal.set(0, 0, 0)
        plane.constant = 1e5
      }
    } else plane.constant += 0.3
  }
  return volume
}
export function clusterStream(source, block = 128) {
  const ids = source.index.array,
    p = source.attributes.position
  const stride = block * 3
  const chunks = [],
    v = new Vector3()
  const xyz = p.itemSize === 3 && !p.normalized && !p.isInterleavedBufferAttribute ? p.array : null
  for (let start = 0; start < ids.length; start += stride) {
    const bounds = new Box3()
    const end = Math.min(start + stride, ids.length)
    if (xyz) {
      let x = Infinity,
        y = Infinity,
        z = Infinity,
        X = -Infinity,
        Y = -Infinity,
        Z = -Infinity
      for (let k = start; k < end; k++) {
        const i = ids[k] * 3
        x = Math.min(x, xyz[i])
        X = Math.max(X, xyz[i])
        y = Math.min(y, xyz[i + 1])
        Y = Math.max(Y, xyz[i + 1])
        z = Math.min(z, xyz[i + 2])
        Z = Math.max(Z, xyz[i + 2])
      }
      bounds.min.set(x, y, z)
      bounds.max.set(X, Y, Z)
    } else for (let k = start; k < end; k++) bounds.expandByPoint(v.fromBufferAttribute(p, ids[k]))
    chunks.push(bounds.expandByScalar(0.16))
  }
  // During a turn trim contiguous invisible ends directly in drawRange.
  // Share the immutable index buffer. Checking coarse groups bounds the CPU
  // cost even for a whole battery behind the camera. Interior gaps stay drawn.
  const coarse = []
  for (let i = 0; i < chunks.length; i += 16) {
    const box = chunks[i].clone()
    for (let j = i + 1; j < Math.min(i + 16, chunks.length); j++) box.union(chunks[j])
    coarse.push(box)
  }
  let windowGeo
  function windowed(frustum) {
    let begin = 0,
      end = coarse.length
    while (begin < end && !frustum.intersectsBox(coarse[begin])) begin++
    if (begin === end) return null
    while (end > begin && !frustum.intersectsBox(coarse[end - 1])) end--
    begin *= 16
    end = Math.min(end * 16, chunks.length)
    while (begin < end && !frustum.intersectsBox(chunks[begin])) begin++
    if (begin === end) return null
    while (end > begin && !frustum.intersectsBox(chunks[end - 1])) end--
    const start = begin * stride,
      count = Math.min(ids.length, end * stride) - start
    if (ids.length - count < 3072) return source
    if (!windowGeo) {
      windowGeo = new BufferGeometry()
      windowGeo.attributes = { ...source.attributes }
      windowGeo.boundingSphere = source.boundingSphere
      windowGeo.boundingBox = source.boundingBox
      windowGeo.setIndex(source.index)
      windowGeo.userData.rangeOnly = true
    }
    windowGeo.setDrawRange(start, count)
    return windowGeo
  }
  const mask = new Uint8Array(chunks.length)
  let current = null,
    last = null,
    saved
  const origin = new Vector3()
  const { center, radius } = source.boundingSphere
  // Bound the change in signed plane distance everywhere in this sphere.
  // Small on-board motion then reuses the previous index stream safely.
  return (frustum, eye, blocked, budget) => {
    if (
      last &&
      (!blocked || origin.distanceToSquared(eye) < 0.0144) &&
      last.planes.every((plane, i) => {
        const next = frustum.planes[i]
        if (next.distanceToPoint(center) > radius && plane.distanceToPoint(center) > radius) return true
        return (
          Math.abs(next.distanceToPoint(center) - plane.distanceToPoint(center)) +
            radius * plane.normal.distanceTo(next.normal) <
          0.15
        )
      })
    )
      return saved
    // Rapid rotation can invalidate every cell at once. Submit the full
    // stream when the frame's rebuild allowance runs out, never a stale crop.
    if (budget) {
      if (budget.remaining <= 0) {
        const result = budget.trim ? windowed(frustum) : source
        budget.fallback =
          (budget.fallback || 0) + (result ? Math.min(result.drawRange.count, source.index.count) / 3 : 0)
        return result
      }
      budget.remaining -= chunks.length
    }
    if (!last) last = frustum.clone()
    else last.copy(frustum)
    if (eye) origin.copy(eye)
    let changed = false,
      count = 0
    for (let j = 0; j < chunks.length; j++) {
      const box = chunks[j],
        a = box.min,
        b = box.max
      const hit = +(
        frustum.intersectsBox(box) &&
        (!blocked ||
          !blocked(
            (a.x + b.x) * 0.5,
            (a.y + b.y) * 0.5,
            (a.z + b.z) * 0.5,
            (b.x - a.x) * 0.5,
            (b.y - a.y) * 0.5,
            (b.z - a.z) * 0.5,
            0.125
          ))
      )
      count += hit
      if (mask[j] !== hit) {
        mask[j] = hit
        changed = true
      }
    }
    if (!count) {
      saved = null
      return null
    }
    if (count === chunks.length) {
      saved = source
      return source
    }
    if (!changed) return current
    if (!current) {
      current = new BufferGeometry()
      current.attributes = { ...source.attributes }
      current.boundingBox = source.boundingBox
      current.boundingSphere = source.boundingSphere
      current.setIndex(new BufferAttribute(new ids.constructor(ids.length), 1))
    }
    const index = current.index
    let n = 0
    for (let j = 0; j < chunks.length; ) {
      if (!mask[j]) {
        j++
        continue
      }
      const start = j * stride
      while (j < chunks.length && mask[j]) j++
      const end = Math.min(ids.length, j * stride)
      index.array.set(ids.subarray(start, end), n)
      n += end - start
    }
    if (budget) budget.indices = (budget.indices || 0) + n
    current.setDrawRange(0, n)
    index.clearUpdateRanges()
    index.addUpdateRange(0, n)
    index.needsUpdate = true
    saved = current
    return current
  }
}
