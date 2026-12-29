// Drop trajectories are integrated over elapsed simulation time. A spray
// packet falls under gravity while a hot jet relaxes towards the air speed.
export function movePacket(q, dt) {
  const { p, v, wind, drag } = q
  const f = -Math.expm1(-drag * dt)
  const elapsed = drag ? f / drag : dt
  const air = wind ?? q.breeze
  const x = air?.x ?? 0,
    z = air?.z ?? 0
  p.x += x * dt + (v.x - x) * elapsed
  p.z += z * dt + (v.z - z) * elapsed
  v.x += (x - v.x) * f
  v.z += (z - v.z) * f
  if (wind) {
    const terminal = q.rise ?? 0
    p.y += terminal * dt + (v.y - terminal) * elapsed
    v.y += (terminal - v.y) * f
    q.size += (q.grow * Math.log1p((dt * 0.35) / (1 + (q.age - dt) * 0.35))) / 0.35
  } else {
    p.y += (v.y - 0.5 * q.g * dt) * dt
    v.y -= q.g * dt
    q.size += q.grow * dt
  }
}

// A low crown expands around the contact, a narrow jet carries through
// in the shot direction and detached droplets arc back into the sea.
// This is an art-directed effect within the shared spray instance budget.
export function impactSpray(p, d, breeze, emit, random = Math.random) {
  for (let i = 0; i < 24; i++) {
    const crown = i < 8,
      beads = i >= 16
    const angle = i * 2.39996 + random() * 0.47
    const radius = crown ? 3.7 + random() * 1.8 : 0.7 + random() * (beads ? 3 : 1.5)
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const along = crown ? 1.25 : 2.5 + random() * 3
    const up = crown ? 2.4 + random() * 2.6 : 6.7 + random() * 5
    const at = p.clone()
    at.x += dx * 0.11
    at.z += dz * 0.11
    emit({
      p: at,
      v: d.clone().set(dx * radius + along * d.x, up, dz * radius + along * d.z),
      k: beads ? 3 : 1,
      a: beads ? 0.9 : crown ? 0.72 : 0.95,
      size: beads ? 0.12 + random() * 0.16 : 0.55 + random() * 0.42,
      grow: beads ? 0.29 : crown ? 0.77 : 0.94,
      g: 9.81,
      drag: beads ? 0.4 : 0.67,
      breeze,
      life: (2 * up) / 9.81,
    })
  }
}
