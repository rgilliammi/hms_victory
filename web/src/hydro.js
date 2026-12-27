// Two Gauss points per station integrate waterplane area and its second moment.
// Pressure is relative to the loaded equilibrium, with added mass and damping.
export function ride(hull, load, dt, heel, c, s) {
  const { height, x, z, t, pitch, roll, heave } = hull
  const hv = hull.hv ?? 0,
    pv = hull.pv ?? 0,
    rv = hull.rv ?? 0
  let lift = 0,
    trim = 0,
    list = 0,
    I = 0,
    J = 0
  const gain = load.rho * 9.81,
    draft = load.keelDraftM
  for (const [lx, area, r] of load.waterSamples) {
    const arm = lx - load.LCF
    I += area * arm * arm
    J += area * r * r
    const py = heave + pitch * arm
    for (let side = -1; side <= 1; side += 2) {
      const lz = side * r
      const sea = height(x + lx * c + lz * s, z - lx * s + lz * c, t)
      // Integrate finite immersion. A station emerging cannot lose more than its draft.
      const depth = Math.max(-draft, sea - py + roll * lz)
      const pressure = area * 0.5 * gain * depth
      lift += pressure
      trim += arm * pressure
      list -= lz * pressure
    }
  }
  const speed = Math.min(1, Math.abs(hull.u) / 6)
  // Tune the effective inertia to this hull. Roll has a lower restoring
  // coefficient because of the high centre of gravity. Resist large excursions.
  const rollError = list / (gain * J) + heel + (hull.flood?.list ?? 0)
  const rollDrag = 0.52 + speed * 0.14 + Math.abs(rv) * 1.7
  hull.hv =
    hv +
    dt *
      ((lift - gain * load.waterplaneM2 * (hull.flood?.sink ?? 0)) / (load.loadT * 1.32) -
        hv * (1.34 + Math.abs(hv) * 0.09))
  hull.pv = pv + dt * ((trim / (gain * I)) * 1.32 - pv * (1.17 + speed * 0.24))
  hull.rv = rv + dt * (0.54 * rollError - rv * rollDrag - 1.5 * roll ** 3)
  hull.heave += hull.hv * dt
  hull.pitch += hull.pv * dt
  hull.roll += hull.rv * dt
}
