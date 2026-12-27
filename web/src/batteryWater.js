// Volumes in cubic metres, local elevations in metres. Each gunport feeds
// one bay beside the hull. This is a shallow storage model, not damage physics.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const decks = ['LGD', 'MGD', 'UGD']
const g = 9.81
export function discharge(width, opening, depth, aperture) {
  // Integrate sqrt(2gh) over the wetted opening. Reduce the effective
  // width for the gun, port tackle and contraction around the sill.
  const h = Math.max(0, depth)
  return (
    0.52 *
    width *
    clamp(aperture, 0, 1) *
    (2 / 3) *
    Math.sqrt(2 * g) *
    (h ** 1.5 - Math.max(0, h - opening) ** 1.5)
  )
}
export function lidTravel(current, target, dt) {
  return current + clamp(target - current, -0.7 * dt, 0.7 * dt)
}
export class BatteryWater {
  constructor(ship, floor) {
    this.ports = ship.lids.map((l) => {
      const [x, top, z] = l.h
      const tier = decks.indexOf(l.t),
        side = Math.sign(z)
      const sill = top - l.hh - 0.03
      const deck = floor(x, ship.decks[l.t], z)
      return {
        x,
        z,
        side,
        deck,
        sill,
        tier,
        width: l.w,
        opening: l.hh,
        angle: l.open,
        volume: 0,
        wet: 0,
        head: 0,
        flow: 0,
        drain: 0,
        credit: 0,
        froth: 0,
        delta: 0,
      }
    })
    this.links = []
    for (const a of this.ports)
      for (const b of this.ports) {
        if (a.tier !== b.tier) continue
        if (a.side === b.side && b.x > a.x && b.x - a.x < 3.6) this.links.push([a, b, false])
        if (a.side === 1 && b.side === -1 && Math.abs(b.x - a.x) < 0.1) this.links.push([a, b, true])
      }
    this.elapsed = this.entered = this.drained = this.onDeck = this.bilge = this.pumped = 0
    this.list = this.sink = 0
    this.lastSecured = 0
  }
  // Crew response, separate from flow so the forced-open test can hold
  // the lids up. Reopening buys another intake interval before securing.
  secure(portsWant) {
    if (!portsWant) this.lastSecured = this.entered
    return !!portsWant && this.entered - this.lastSecured >= 4 && this.onDeck > 2
  }
  step(dt, sim, height) {
    if (!(dt > 0)) return false
    this.elapsed += dt
    if (this.elapsed < 1 / 24 - 1e-8) return false
    const d = this.elapsed
    this.elapsed = 0
    const e = sim.ship.root.matrixWorld.elements
    const aperture = clamp(sim.ports, 0, 1)
    if (!aperture && !this.entered) return false
    // Evaluate the outside head in the moving frame. The main deck and
    // upper ports are usually dry. Reuse the sample for scupper backflow.
    for (const a of this.ports) {
      const { x, z, sill } = a
      const y = e[1] * x + e[5] * sill + e[9] * z + e[13]
      // Bound the displacement by the sum of the retained wave
      // amplitudes. Skip only when both sill and drain must be dry.
      const sea =
        y - (sill - a.deck) * e[5] > height.ceiling
          ? y - 10
          : height(
              e[0] * x + e[4] * sill + e[8] * z + e[12],
              e[2] * x + e[6] * sill + e[10] * z + e[14],
              sim.t
            )
      a.head = (sea - y) / Math.max(0.75, e[5])
      const back = Math.max(0, a.volume / 8 - (sill - a.deck))
      a.flow = discharge(a.width, a.opening, a.head - back, Math.sin(a.angle * aperture))
      a.volume += a.flow * d
      this.entered += a.flow * d
      a.froth = Math.max(Math.min(1, a.flow), a.froth * Math.exp(-d / 1.6))
      a.delta = 0
    }
    // Transfer simultaneously. Deck camber delays cross-deck wash until
    // heel or local depth can carry it over the crown.
    for (const [a, b, cross] of this.links) {
      if (a.volume + b.volume < 1e-8) continue
      const gradient =
        (a.volume - b.volume) / 8 + (a.deck - b.deck) * e[5] + (a.x - b.x) * e[1] + (a.z - b.z) * e[9]
      const src = gradient > 0 ? a : b
      const amount = Math.max(0, Math.abs(gradient) - (cross ? 0.24 : 0))
      const q = Math.sign(gradient) * Math.min(src.volume * 0.22, amount * d * (cross ? 0.12 : 0.55))
      a.delta -= q
      b.delta += q
    }
    this.onDeck = this.list = 0
    for (const a of this.ports) {
      a.volume += a.delta
      const depth = a.volume / 8
      // Non-return scuppers close under external pressure. Water also
      // trickles through seams to the bilge where it can be pumped away.
      const head = depth - Math.max(0, a.head + a.sill - a.deck)
      a.drain = Math.min(a.volume / d, 0.012 * Math.sqrt(2 * g * Math.max(0, head)))
      this.drained += a.drain * d
      a.volume -= a.drain * d
      const leakage = a.volume * -Math.expm1(-d / 48)
      this.bilge += leakage
      a.volume -= leakage
      this.onDeck += a.volume
      this.list += a.volume * a.z * (sim.loading.rho ?? 1)
      a.wet = Math.max(Math.min(1, depth * 90), a.wet * Math.exp(-d / 14))
    }
    const pumped = Math.min(this.bilge, d * 0.047)
    this.pumped += pumped
    this.bilge -= pumped
    // Limit motion feedback to the small-angle stability regime. The
    // simulation tracks excess water but does not sink or capsize the ship.
    this.sink = Math.min(0.45, (this.bilge + this.onDeck) / sim.loading.waterplaneM2)
    this.list = clamp(this.list / (sim.loading.loadT * 1.8), -0.09, 0.09)
    return true
  }
}
