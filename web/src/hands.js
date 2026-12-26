import * as T from 'three/webgpu'
const V = (...a) => new T.Vector3(...a)
export function hands(ship, walker, camera, snd) {
  const { props, tables } = ship.desk,
    active = new Set(),
    ray = new T.Ray(),
    hit = V()
  let held = null,
    reach = 0.5
  const boxes = [
    [-25.862, 9.69, -0.312, 0.12, 0.058, 0.118],
    [-27.304, 9.86, 0.3, 0.126, 0.226, 0.126],
  ]
  function floor(x, y, z) {
    for (const [a, h, b, w, d] of tables)
      if (Math.abs(x - a) < w / 2 && Math.abs(z - b) < d / 2 && y > h - 0.05 && y < h + 0.78) {
        if (h === 7.4756 && Math.hypot(x - a, z - b) > 0.63) continue
        const onPaper =
          h === 9.6313
            ? Math.abs(x + 26.585) < 0.461 && Math.abs(z + 0.042) < 0.328
            : h === 7.4756 && Math.abs(x + 26.726) < 0.366 && Math.abs(z - 1.65) < 0.26
        return h + (onPaper ? 0.00135 : -0.0001)
      }
  }
  function solid(q) {
    const h = floor(q.x, q.y, q.z)
    if (h !== undefined) return q.y < h || !!walker.furniture?.contains(q.x, q.y, q.z)
    return walker.at(q.x, q.y, q.z)
  }
  function bound(p) {
    const a = p.group.rotation.y,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a)),
      h = p.half
    return V(c * h.x + s * h.z, h.y, s * h.x + c * h.z)
  }
  function clear(p, q) {
    const h = bound(p)
    const overlap = (x, y, z, a, b, c) =>
      Math.abs(q.x - x) < h.x + a && Math.abs(q.y - y) < h.y + b && Math.abs(q.z - z) < h.z + c
    for (const b of boxes) if (overlap(...b)) return false
    for (const o of props)
      if (o !== p && q.distanceToSquared(o.group.position) < 0.75) {
        const a = o.group.position,
          b = bound(o)
        if (overlap(a.x, a.y, a.z, b.x, b.y, b.z)) return false
      }
    const bottom = q.y - h.y
    if (walker.gun(q.x, bottom, q.z, h.y * 2)) return false
    for (const dx of [-h.x, 0, h.x])
      for (const dz of [-h.z, 0, h.z])
        for (const dy of [-h.y, 0, h.y]) if (solid(V(q.x + dx, q.y + dy, q.z + dz))) return false
    return true
  }
  function aim() {
    const inv = ship.root.matrixWorld.clone().invert()
    ray.origin.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv)
    camera.getWorldDirection(ray.direction).transformDirection(inv)
    return ray
  }
  function pick(r) {
    if (held)
      return {
        t:
          held.name +
          (held.turn ? ' · T pages' : '') +
          ' · drop · click to throw · R / Shift+R rotate · scroll',
        f: () => release(),
      }
    let best = null,
      d = 1.95
    for (const p of props) {
      const h = bound(p).addScalar(0.008),
        a = p.group.position
      if (
        a.distanceToSquared(r.origin) > 5 ||
        !r.intersectBox(new T.Box3(a.clone().sub(h), a.clone().add(h)), hit)
      )
        continue
      const t = r.origin.distanceTo(hit)
      if (t < d) {
        d = t
        best = p
      }
    }
    if (!best) return
    for (let t = 0.06; t < d - 0.025; t += 0.032) if (solid(r.at(t, hit))) return
    return {
      t: 'Pick up ' + best.name,
      f: () => {
        if (held || best.group.position.distanceTo(aim().origin) > 2.25) return
        held = best
        snd?.handle(best.name)
        active.delete(best)
        best.v.setScalar(0)
        reach = Math.min(0.76, Math.max(0.28, d * 0.64, best.half.length() * 1.11))
      },
    }
  }
  function release(push = false) {
    if (!held) return
    if (!push) held.v.multiplyScalar(0.08)
    if (push)
      held.v
        .multiplyScalar(0.31)
        .addScaledVector(aim().direction, T.MathUtils.clamp(4.1 - held.half.length() * 2.8, 2.65, 3.84))
    active.add(held)
    held = null
  }
  function restore(p) {
    p.group.position.copy(p.home)
    p.group.rotation.set(0, 0, 0)
    p.v.setScalar(0)
    active.delete(p)
  }
  function reset() {
    held = null
    props.forEach(restore)
  }
  function step(dt, keys) {
    if (!held && !active.size) return
    // Inspect the whole reach segment before moving the held object. A closed
    // door or a bulkhead between hand and object breaks the grip.
    let target
    const n = Math.max(1, Math.ceil(dt * 225)),
      h = dt / n
    if (held) {
      aim()
      if (keys.has('r')) {
        const a = held.group.rotation.y
        held.group.rotation.y += dt * (keys.has('shift') ? -1 : 1) * 1.82
        if (!clear(held, held.group.position)) held.group.rotation.y = a
      }
    }
    if (held) {
      const reachRay = new T.Ray(ray.origin, held.group.position.clone().sub(ray.origin).normalize())
      const d = ray.origin.distanceTo(held.group.position),
        sample = V()
      for (let t = 0.055; t < d - 0.045; t += 0.035)
        if (solid(reachRay.at(t, sample))) {
          release()
          break
        }
      if (held) {
        let length = reach
        for (let t = 0.055; t < reach; t += 0.035)
          if (solid(ray.at(t, sample))) {
            length = Math.max(0.08, t - 0.035)
            break
          }
        target = ray.at(length, V())
      }
    }
    for (let i = 0; i < n; i++)
      for (const p of held ? [held, ...active] : active) {
        const a = p.group.position,
          v = p.v
        if (p === held) {
          const to = target.clone().sub(a)
          // Lift clear of the lip before moving across the table.
          const surface = floor(a.x, a.y, a.z)
          if (surface !== undefined && a.y - p.half.y < surface + 0.018 && to.y > 0) {
            to.x *= 0.12
            to.z *= 0.12
          }
          if (to.length() > 2.5) {
            release()
            continue
          }
          v.addScaledVector(to, 260 * h)
            .multiplyScalar(Math.exp(-26 * h))
            .clampLength(0, 3.8)
        } else v.y = Math.max(-4, v.y - h * 9.81)
        let grounded = false
        for (const key of ['y', 'x', 'z']) {
          if (!v[key]) continue
          const dest = a.clone()
          dest[key] += v[key] * h
          if (clear(p, dest)) a.copy(dest)
          else {
            if (key === 'y' && v.y < 0) {
              grounded = true
              if (p !== held && v.y < -0.28) snd?.handle(p.name, -v.y)
              for (let j = 0; j < 6; j++) {
                const m = a.clone().lerp(dest, 0.5)
                if (clear(p, m)) a.copy(m)
                else dest.copy(m)
              }
              const drag = Math.exp(-31 * h)
              v.x *= drag
              v.z *= drag
            }
            v[key] *= p === held ? 0 : -0.09
          }
        }
        if (grounded && v.length() < 0.035) active.delete(p)
        if (a.y < -7 || Math.abs(a.z) > 12) {
          restore(p)
          if (p === held) held = null
        }
      }
  }
  return {
    step,
    pick,
    reset,
    release,
    get held() {
      return held
    },
    zoom(d) {
      reach = T.MathUtils.clamp(reach + d * 0.0005, 0.26, 1.32)
    },
    clear,
  }
}
