import { eyeHeight } from './walk.js'
import { CatmullRomCurve3, Vector3 } from 'three'

// Offsets in metres fitted to the deck rail, shrouds and fighting top.
// The two sides mirror each other around the ship's centreline.
const routes = {
  fore: { foot: 0.1, rail: 0, inset: 0.55, aft: 2.85, span: 1.65 },
  main: { foot: -0.3, rail: 0.2, inset: 0.55, aft: 2.8, span: 1.8 },
  mizzen: { foot: -0.1, rail: -0.2, inset: 0.1, aft: 1.2, span: 3.25 },
}
export function shroudPath(mast, side, beam, y, start) {
  const x = mast.x - 2.4,
    r = routes[mast.name]
  // Both directions include the approach from the actual supported footing.
  const curve = new CatmullRomCurve3(
    [
      new Vector3().copy(start),
      new Vector3(x + r.foot, y + 0.36, side * (beam - 0.95)),
      new Vector3(x + r.rail, y + 1.5, side * (beam - r.inset)),
      new Vector3(mast.x - r.aft, mast.top - 1.4, side * r.span),
      new Vector3(mast.x - 1.7, mast.top + 0.26, side * 1.5),
    ],
    false,
    'chordal'
  )
  curve.arcLengthDivisions = 1024
  return curve
}

// Explicit aisles and companionways. Deck heights use the same sheer as the fitted floor.
export function companionways(w, J, deckY) {
  const names = {
    HOLD: 'hold',
    ORL: 'orlop',
    LGD: 'lower gun deck',
    MGD: 'middle gun deck',
    UGD: 'upper gun deck',
    QD: 'quarterdeck',
    POOP: 'poop deck',
  }
  const links = []
  function end(deck, x, z) {
    if (deck === 'MGD' && x === 12.39) {
      x = 12.75
      z = -1.25
    }
    const y = deck === 'HOLD' ? -6.12 : deckY(x, J.decks[deck], z)
    const p = w.landing(x, y, z, 1.32)
    if (!p) throw Error('No landing on ' + deck + ' at ' + x)
    return { ...p, deck }
  }
  function add(
    lo,
    hi,
    x0,
    x1,
    z,
    bottom = x0 - Math.sign(x1 - x0) * 0.54,
    top = x1 + Math.sign(x1 - x0) * 0.54,
    bz = z
  ) {
    const a = end(lo, bottom, bz),
      b = end(hi, top, z)
    links.push({ a, b, x0, x1, z })
  }
  const levels = Object.keys(names)
  for (let i = 0; i < 5; i++) {
    add(levels[i], levels[i + 1], -9.15, -7.25, 0)
    if (i < 4) add(levels[i], levels[i + 1], 14.75, 12.95, 0, i ? 15.34 : 14.43, 12.39, i ? 0 : -1.21)
  }
  add('UGD', 'QD', 2.4, 0.6, -2.6)
  add('UGD', 'QD', 10.6, 12.4, 2.6)
  for (const z of [-3.9, 3.9]) add('QD', 'POOP', -15, -16.5, z)
  function choose(p, yaw) {
    let best = 2.0,
      pick = null
    for (const link of links)
      for (const down of [false, true]) {
        const { a, b } = link,
          from = down ? b : a,
          to = down ? a : b
        if (Math.abs(from.y - p.y) > 0.55) continue
        const distance = Math.hypot(from.x - p.x, from.z - p.z)
        const along = Math.sign(to.x - from.x) * Math.cos(yaw)
        if (distance > 1.24 || along < 0.12) continue
        const score = distance + 0.4 * (1 - along)
        if (score < best) {
          best = score
          pick = { link, down, from, to, t: (down ? 'Descend to ' : 'Climb to ') + names[to.deck] }
        }
      }
    return pick
  }
  function approach(p, dx, dz) {
    const mag = Math.hypot(dx, dz)
    if (mag < 0.24 || w.air) return
    let best = null,
      score = Infinity
    for (const link of links)
      for (const down of [true, false]) {
        const from = down ? link.b : link.a,
          to = down ? link.a : link.b
        const sign = Math.sign(to.x - from.x),
          ahead = (from.x - p.x) * sign,
          side = Math.abs(from.z - p.z)
        if (
          (dx * sign) / mag < 0.59 ||
          Math.abs(from.y - p.y) > 0.46 ||
          ahead > 1.06 ||
          ahead < -0.76 ||
          side > (Math.abs(link.z - from.z) > 0.5 ? 0.74 : 0.52)
        )
          continue
        const d = Math.abs(ahead) + side
        if (d < score) {
          score = d
          best = { from, to, down, link }
        }
      }
    return best
  }
  function begin(p, pick) {
    const start = { ...p },
      { link, down, to } = pick
    if (!w.free(to.x, to.y, to.z, 1.28)) return null
    return { start, link, down, to, u: 0, duration: 1.18 + Math.abs(link.a.y - link.b.y) * 0.32 }
  }
  function step(trip, dt, lateral = 0) {
    trip.u = Math.max(0, Math.min(1, trip.u + dt / trip.duration))
    const {
      u,
      link: { a, b, x0, x1, z },
      down,
      start,
      to,
    } = trip
    const t = u,
      f = down ? 1 - t : t
    const mix = (x, y, k) => x + (y - x) * k
    const left = down ? to : start,
      right = down ? start : to
    const k = Math.min(1, Math.max(0, (f - 0.15) / 0.7))
    const p = w.p
    p.x =
      f < 0.15 ? mix(left.x, x0, f / 0.15) : f > 0.85 ? mix(x1, right.x, (f - 0.85) / 0.15) : mix(x0, x1, k)
    p.z = f < 0.15 ? mix(left.z, z, f / 0.15) : f > 0.85 ? mix(z, right.z, (f - 0.85) / 0.15) : z
    p.y = mix(left.y, right.y, k)
    const side = Math.max(-0.28, Math.min(0.28, (trip.side ?? 0) + lateral))
    const width = Math.min(1, u * 8, (1 - u) * 8)
    const clear = (offset) => ![0.55, 0.96, 1.21].some((h) => w.at(p.x, p.y + h, p.z + offset))
    if (clear(side * width)) trip.side = side
    if (clear((trip.side ?? 0) * width)) p.z += (trip.side ?? 0) * width
    w.vx = w.vz = w.vy = 0
    w.air = false
    w.eye =
      mix(
        Math.min(eyeHeight, w.roof(left.x, left.y, left.z) - 0.14),
        Math.min(eyeHeight, w.roof(right.x, right.y, right.z) - 0.14),
        f
      ) -
      0.31 * Math.sin(Math.PI * f)
    if (u === 0 && dt < 0) {
      Object.assign(p, start)
      return true
    }
    if (u === 1) {
      Object.assign(p, { x: to.x, y: to.y, z: to.z })
      return true
    }
    return false
  }
  return { links, choose, begin, step, approach }
}

// The curve supplies the rake of the rig. Ratlines span a tapering surface.
// On the fighting top the controls switch to free movement within the deck.
const tops = { fore: [0.418, 2.3, 3.2], main: [0.053, 2.5, 3.58], mizzen: [-0.258, 1.8, 2.5] }
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
// The spline is only the vertical profile. Grip is a separate coordinate
// across the fan. Keep the approach lane, even after stopping or reversing.
export function moveRig(c, forward, side, dt, speed, yaw) {
  const { m, C, L } = c,
    [center, rx, rz] = tops[m.name],
    end = C.getPointAt(1)
  const span = m.name === 'mizzen' ? 1.18 : 1.75
  const foot = C.points[0],
    lane = clamp(foot.x - (m.x - 2.4), 0.35 - span, span - 0.35)
  const position = (d, grip) => {
    const u = d / L,
      p = C.getPointAt(u)
    p.x += grip * (1 - 0.57 * u) - lane * Math.max(0, 1 - d / 1.55)
    return p
  }
  if (c.drop) {
    const fall = c.drop
    fall.t += dt
    const t = clamp(fall.t / fall.duration, 0, 1)
    const p = fall.from.clone().lerp(foot, 1 - (1 - t) ** 3)
    p.y = fall.from.y + (foot.y - fall.from.y) * t * t + 0.45 * Math.sin(Math.PI * t)
    if (t >= 1) {
      c.done = true
      c.d = 0
    }
    return p
  }
  if (c.platform) {
    const p = c.platform
    const dx = Math.cos(yaw) * forward + Math.sin(yaw) * side
    const dz = Math.cos(yaw) * side - Math.sin(yaw) * forward
    // Either rim allows descent. A backing step also releases the entry grip.
    const edge = Math.sign(p.z) || c.s
    const near = Math.hypot(p.x - end.x, Math.abs(p.z) - Math.abs(end.z)) < 1.06
    if (near && forward < -0.2) {
      if (edge !== c.s) {
        // Mirror the shroud profile. The approach must land on clear planking.
        const other = c.landing?.(foot.x, foot.y, -foot.z)
        if (!other) return p
        for (const point of C.points) point.z *= -1
        foot.copy(other)
        C.updateArcLengths()
        c.s = edge
        c.L = c.d = C.getLength()
        c.start = { ...other }
        c.platform = null
        c.exit = p.clone()
        c.grip = clamp((p.x - end.x) / 0.43, -span, span)
        c.d -= 0.02
        return p
      }
      c.platform = null
      c.grip = clamp((p.x - end.x) / 0.43, -span, span)
      c.hintUntil = performance.now() + 2500
      c.exit = p.clone()
      forward = -Math.max(0.28, Math.abs(forward))
    } else {
      const valid = (x, z) =>
        Math.hypot((x - m.x - center) / (rx - 0.12), z / (rz - 0.12)) <= 1 && Math.hypot(x - m.x, z) > 0.54
      const step = (dt * 1.85) / Math.max(1, Math.hypot(dx, dz))
      if (valid(p.x + dx * step, p.z)) p.x += dx * step
      if (valid(p.x, p.z + dz * step)) p.z += dz * step
      return p
    }
  }
  const amount = dt / Math.max(1, Math.hypot(forward, side))
  const right = Math.abs(Math.sin(yaw)) > 0.08 ? Math.sign(Math.sin(yaw)) : -c.s
  c.d = clamp(c.d + forward * speed * amount, 0, L)
  const width = 1 - (0.57 * c.d) / L
  c.grip = clamp((c.grip ?? lane) + (side * right * amount * 2.08) / width, -span, span)
  const p = position(c.d, c.grip)
  if (c.exit) {
    const blend = clamp(1 - (L - c.d) / 1.3, 0, 1)
    p.lerp(c.exit, blend * blend)
    if (!blend) c.exit = null
  }
  if (c.d === L) {
    const margin = (rx - 0.12) * Math.sqrt(Math.max(0, 1 - (p.z / (rz - 0.12)) ** 2))
    p.x = clamp(p.x, m.x + center - margin, m.x + center + margin)
    c.platform = p
    c.exit = null
    c.hintUntil = performance.now() + 3300
  }
  return p
}
export function jumpFromRig(c, p, instant = false) {
  if (c.drop) return
  c.drop = {
    from: new Vector3().copy(p),
    t: 0,
    duration: instant ? 0.001 : clamp(Math.sqrt(Math.max(0, p.y - c.C.points[0].y) * 0.14), 0.32, 1.55),
  }
  c.platform = null
}
export function rigHint(c) {
  if (!c || c.drop) return ''
  if (!c.hintUntil) c.hintUntil = performance.now() + 3500
  if (performance.now() > c.hintUntil) return ''
  return c.platform
    ? 'Walk on the top · Back up at the ropes to descend'
    : 'W/S climb · A/D traverse · Space to jump down'
}
