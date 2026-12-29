// One discharge is a train of entrained billows, not a new grid per
// gun. Motion and optical depth are appearance parameters in metres and
// seconds, shared by the two viewers. The air velocity can change in flight.
export const billows = 7
export const capacity = 2 * 104 * (billows + 1)

export function discharge(list, p, d, ship, wind, vent, random = Math.random) {
  const count = billows + (vent ? 1 : 0)
  if (list.length + count > capacity) list.splice(0, list.length + count - capacity)
  for (let i = 0; i < count; i++) {
    const lock = i === billows
    const f = (i + 0.35 * random()) / billows
    const angle = i * 2.4 + random() * 1.6
    const up = Math.sin(angle),
      lateral = Math.cos(angle)
    const center = lock ? vent.clone() : p.clone().addScaledVector(d, 0.09 + f * 0.54)
    const velocity = lock ? d.clone().set(0, 0.63, 0) : d.clone().multiplyScalar(3.45 + f * 26.5)
    if (!lock) {
      velocity.x += d.z * lateral * 1.78
      velocity.z -= d.x * lateral * 1.78
      velocity.y += 1.2 + up * 1.06
      velocity.add(ship)
    }
    list.push({
      center,
      velocity,
      sun: 1,
      target: 1,
      across: 0,
      high: 0,
      along: 0,
      shade: 0,
      wind,
      lock,
      age: 0,
      seed: random() * 7,
      drag: lock ? 3.4 : 2.27 + 0.16 * random(),
      rise: lock ? 0.33 : 0.18 + 0.43 * random(),
      scale: lock ? 0.135 : 0.97 + random() * 0.21,
      life: lock ? 1.85 : 9.2 + 4.3 * random(),
      mass: lock ? 0.76 : 2.25 + 0.76 * random(),
    })
  }
}

export function advance(list, dt) {
  let kept = 0
  for (let i = 0; i < list.length; i++) {
    const q = list[i]
    q.age += dt
    if (q.age >= q.life) continue
    const { age, drag, velocity: v, center: p, wind } = q
    // Solve linear drag exactly for this wind sample. An Euler position
    // step was giving the low-frame-rate shot a much shorter reach.
    const a = -Math.expm1(-drag * dt),
      t = a / drag
    const x = q.lock ? 0 : wind.x,
      z = q.lock ? 0 : wind.z
    p.x += x * dt + (v.x - x) * t
    p.y += q.rise * dt + (v.y - q.rise) * t
    p.z += z * dt + (v.z - z) * t
    v.x += a * (x - v.x)
    v.y += a * (q.rise - v.y)
    v.z += a * (z - v.z)
    q.radius = q.scale * (0.43 + 1.74 * Math.log1p(age * 1.43))
    q.density = (q.mass * Math.min(1, age * 11) * (1 - age / q.life) ** 1.65) / (1 + 0.39 * age)
    list[kept++] = q
  }
  list.length = kept
  return kept
}

// Low-frequency shadows cast by neighbouring billows. Sweep across a
// plane normal to the sun. Small overlapping disks shed light gradually
// as the line of sight to the sun clears, even when their centres cross.
// Include off-screen casters, exclude the small ship-relative vent wisps.
export function shadeCloud(list, sun, sweep) {
  const h = Math.hypot(sun.x, sun.z)
  const x = h > 1e-6 ? sun.x / h : 1,
    z = h > 1e-6 ? sun.z / h : 0
  sweep.length = 0
  let maximum = 0
  for (const q of list) {
    if (q.lock) continue
    const p = q.center
    q.across = p.x * z - p.z * x
    q.high = h * p.y - sun.y * (p.x * x + p.z * z)
    q.along = p.dot(sun)
    q.shade = 0
    maximum = Math.max(maximum, q.radius)
    sweep.push(q)
  }
  sweep.sort((a, b) => a.across - b.across)
  for (let i = 0; i < sweep.length; i++) {
    const a = sweep[i],
      r2 = a.radius ** 2
    for (let j = i + 1; j < sweep.length; j++) {
      const b = sweep[j],
        dx = b.across - a.across
      if (dx > a.radius + maximum) break
      const distance = dx * dx + (b.high - a.high) ** 2
      const s2 = b.radius ** 2
      if (distance >= r2 + s2) continue
      // Integrate over the projected footprint of the receiver.
      const area = r2 + s2
      const amount = (1 - distance / area) ** 2 / area
      const towards = Math.max(0, Math.min(1, 0.5 + (b.along - a.along) / (a.radius + b.radius)))
      a.shade += amount * s2 * b.density * towards
      b.shade += amount * r2 * a.density * (1 - towards)
    }
    a.target = Math.exp(-0.59 * a.shade)
  }
}
