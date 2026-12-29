// A visitor can brush a pendant with either shoulder. Use hull coordinates
// throughout so pitching the ship does not produce spurious collisions.
export function swing(a, dt, grav, visitor) {
  const reach = a.hook.position.y - a.y
  const steps = Math.ceil(dt * 120)
  if (!steps) return
  const h = dt / steps
  a.roll ??= 0
  a.pitch ??= 0
  a.vRoll ??= 0
  a.vPitch ??= 0
  const hit = visitor && a.y > visitor.p.y + 0.25 && a.y < visitor.p.y + visitor.eye + 0.16
  for (let j = 0; j < steps; j++) {
    let x = 0,
      z = 0
    if (hit) {
      const dx = a.x + reach * Math.sin(a.pitch) - visitor.p.x,
        dz = a.z - reach * Math.sin(a.roll) - visitor.p.z
      const dist = Math.hypot(dx, dz)
      const push = (Math.max(0, 0.28 - dist) * 110) / Math.max(0.01, dist)
      x = dx * push
      z = dz * push
    }
    const k = 9.81 / Math.max(0.21, reach)
    a.vRoll += ((-grav.z * 0.7 - a.roll) * k - a.vRoll * 3 - z) * h
    a.vPitch += ((grav.x * 0.7 - a.pitch) * k - a.vPitch * 3 + x) * h
    a.roll = Math.max(-0.38, Math.min(0.38, a.roll + h * a.vRoll))
    a.pitch = Math.max(-0.38, Math.min(0.38, a.pitch + h * a.vPitch))
  }
  a.hook.rotation.x = a.roll
  a.hook.rotation.z = a.pitch
}

// Inject short-range warm return at the new wicks in the existing 20 cm
// probe grid. Keep the signed directional field and shadow atlas intact.
export function lampReturn(field, sources) {
  const { data, width, height } = field.image
  for (const [x, y, z] of sources) {
    const cx = (x + 33) * 5 - 0.5,
      cy = (y + 7) * 5 - 0.5,
      cz = (z + 8) * 5 - 0.5
    for (let j = Math.max(0, Math.floor(cy) - 8); j <= Math.min(99, cy + 2); j++)
      for (let i = Math.max(0, Math.floor(cx) - 7); i <= Math.min(width - 1, cx + 7); i++)
        for (let k = Math.max(0, Math.floor(cz) - 7); k <= Math.min(height - 1, cz + 7); k++) {
          const d2 = ((i - cx) ** 2 + (j - cy) ** 2 * 0.65 + (k - cz) ** 2) / 25
          if (d2 > 1.96) continue
          const offset = 4 * ((380 + j) * width * height + k * width + i) + 3
          const energy = ((1 - d2 / 1.96) ** 2 * 0.5) / (0.32 + d2)
          data[offset] = Math.min(255, Math.round(Math.sqrt(data[offset] ** 2 + (energy * 255 ** 2) / 2)))
        }
  }
  field.needsUpdate = true
}
