import { stampHelm } from './helmLayout.js'
import { piles } from './caskStations.js'
import { pillarStations } from './pillarStations.js'
import { bittStations, standardProfile } from './bittStations.js'
import { deskCentre } from './cockpitDesk.js'
import { stampDoors, stampRoundhouses } from './thresholds.js'
import { stampGalley } from './pantry.js'
import { stampBeds } from './capstanBeds.js'
// Hull and fitted-out mesh are baked on 1/16 m centres. Moving guns stay in local coordinates.
const R = 0.166,
  ring = [
    [0, 0],
    ...Array.from({ length: 8 }, (_, i) => [
      Math.cos((i * Math.PI) / 4) * R,
      Math.sin((i * Math.PI) / 4) * R,
    ]),
  ]
const rise = 0.32,
  drop = 0.4
export const capstanReach = 1.72
// 1.68 m stature less 0.11 m from crown to eyes.
export const eyeHeight = 1.57
export class Walker {
  constructor(bits, upper, fitted = true, roundhouses = true, helm = roundhouses) {
    stampFittings(bits, fitted, roundhouses, helm)
    this.g = bits
    this.upper = upper
    this.p = { x: 0, y: 0, z: 0 }
    this.eye = eyeHeight
    this.vx = this.vz = this.vy = this.dist = this.landed = 0
    this.crouch = this.air = false
    this.guns = []
  }
  outside() {
    const { x, y, z } = this.p
    if (!Number.isFinite(x + y + z) || y < -6.72 || y > 14 || Math.abs(x) > 34) return true
    if (Math.abs(z) > 8.02 && !(Math.abs(x - 3) < 0.53 && Math.abs(z) < 12.16 && y >= 3 && y < 4.2))
      return true
    // The highest footprint sample can sit a whole step above the centre
    // on cambered planking. Recheck the full accepted step interval.
    return !this.air && this.floor(x, y, z, rise, rise + drop) === null
  }
  at(x, y, z) {
    if (Math.abs(z) > 7.86 && Math.abs(z) < 12.2 && Math.abs(x - 3) < 0.54) {
      if (y > 2.94 && y < 3.0625) return 1
      if (y >= 3.0625 && y < 4.06 && Math.abs(z) > 8.22 && (Math.abs(x - 3) > 0.45 || Math.abs(z) > 12.04))
        return 1
    }
    if (
      x > 22.66 &&
      x < 26.55 &&
      ((y > -1.96 && y < 1.36) ||
        (x > 24.98 && y >= 1.36 && y < 3.73) ||
        (x > 25.76 && y >= 3.73 && y < 5.99))
    )
      return 1
    if (x > -19.72 && x < -16.65 && y > -1.58 && y < -0.33 && Math.abs(z) < 0.68) {
      if (Math.abs(x + 18.3) < 0.12 && Math.abs(z + 0.54) < 0.13) return 1
      if (Math.abs(x - deskCentre) < 0.96 && Math.abs(z) < 0.409 && y < -0.803) return 1
    }
    if (this.furniture?.contains(x, y, z)) return 1
    if (y < 0.18 && y > -0.64 && x < -13.3 && x > -15.16 && this.press?.contains(x, y, z)) return 1
    if (y >= 14 && this.upper) {
      const i = Math.floor((x + 33) * 8),
        j = Math.floor((y + 6.75) * 8),
        k = Math.floor((z + 8) * 8)
      if (i < 0 || i >= 544 || j >= 288 || k < 0 || k >= 128) return 0
      const q = (j * 128 + k) * 544 + i
      return (this.upper[q >> 3] >> (q & 7)) & 1
    }
    const i = Math.floor((x + 33) * 16),
      j = Math.floor((y + 6.75) * 16),
      k = Math.floor((z + 8) * 16)
    if (i < 0 || i >= 1088 || j < 0 || j >= 336 || k < 0 || k >= 256) return 0
    const q = (j * 256 + k) * 1088 + i
    return (this.g[q >> 3] >> (q & 7)) & 1
  }
  gun(x, y, z, h) {
    if (y < -0.75 || y > 10) return false
    for (const g of this.guns) {
      const e = g.live.elements,
        dx = x - e[12],
        dy = y - e[13],
        dz = z - e[14]
      if (Math.abs(dx) > 2.1 || Math.abs(dz) > 5 || dy > 0.4 || dy + h < -1.2) continue
      const s = g.base.scale,
        u = (dx * e[0] + dy * e[1] + dz * e[2]) / s,
        v = (dx * e[4] + dy * e[5] + dz * e[6]) / s,
        w = Math.abs(dx * e[8] + dz * e[10]) / s
      const short = g.k === 'carronade'
      if (short && v < -0.4 * s && v + h > -1.03 * s) {
        const { x: bx, z: bz, dx: fx, dz: fz } = g.base
        const a = (x - bx) * fx + (z - bz) * fz
        if (a > -1.79 * s - R && a < 0.924 * s + R && w < 0.435 * s + R) return true
      }
      if (
        u > -0.4 * s - R &&
        u < (short ? 0.85 : 1.56) * s + R &&
        w < 0.56 * s + R &&
        v < -0.09 * s &&
        v + h > -1.08 * s
      )
        return true
      if (
        u > -0.36 * s - R &&
        u < (short ? 1.56 : 2.93 + g.shift) * s + R &&
        w < 0.245 * s + R &&
        v < 0.27 * s &&
        v + h > -0.27 * s
      )
        return true
    }
    return false
  }
  free(x, y, z, h = this.crouch ? 0.96 : 1.34) {
    if (this.gun(x, y, z, h)) return false
    for (const [a, b] of ring)
      for (let j = 3; j < h * 16; j++) if (this.at(x + a, y + j / 16 + 0.001, z + b)) return false
    return true
  }
  roof(x, y, z) {
    let room = 2.1
    for (const [a, b] of ring)
      for (let j = 9; j < room * 16; j++)
        if (this.at(x + a, y + j / 16 + 0.001, z + b)) {
          room = Math.floor(y * 16 + j + 0.016) / 16 - y
          break
        }
    return room
  }
  floor(x, y, z, up = rise, down = drop) {
    let best = null,
      center = false
    for (const [a, b] of ring) {
      for (let j = Math.floor((y + up) * 16) - 1; j >= Math.floor((y - down) * 16) - 1; j--) {
        if (this.at(x + a, (j + 0.5) / 16, z + b)) {
          const f = (j + 1) / 16
          if (!a && !b) center = true
          if (best === null || f > best) best = f
          break
        }
      }
    }
    return center ? best : null
  }
  stable(x, y, z, h) {
    const f = this.floor(x, y, z)
    return f !== null && this.free(x, f, z, h) ? f : null
  }
  landing(x, y, z, radius = 1.65) {
    for (let r = 0; r <= radius; r += 0.085) {
      const n = r ? Math.ceil(r * 62) : 1
      for (let k = 0; k < n; k++) {
        const a = (k * 2 * Math.PI) / n,
          u = x + Math.cos(a) * r,
          v = z + Math.sin(a) * r
        const f = this.stable(u, y, v, 1.34)
        if (f !== null) return { x: u, y: f, z: v }
      }
    }
    return null
  }
  put(x, y, z) {
    const p = this.landing(x, y, z, 2.36)
    if (!p) return false
    Object.assign(this.p, p)
    this.vx = this.vz = this.vy = 0
    this.air = false
    this.eye = Math.min(eyeHeight, this.roof(p.x, p.y, p.z) - 0.135)
    return true
  }
  recover(origin = this.p) {
    // Prefer the closest walkable patch with a clear exit, not merely an empty voxel.
    for (let ring = 1; ring <= 42; ring++) {
      const r = ring * 0.125,
        n = Math.ceil(r * 40)
      for (let i = 0; i < n; i++) {
        const angle = (i * 2 * Math.PI) / n,
          x = origin.x + r * Math.cos(angle),
          z = origin.z + r * Math.sin(angle)
        const y = this.stable(x, origin.y, z, 1.34)
        if (y === null || this.roof(x, y, z) < 1.45) continue
        for (let j = 0; j < 8; j++) {
          const dx = 0.13 * Math.cos((j * Math.PI) / 4),
            dz = 0.13 * Math.sin((j * Math.PI) / 4)
          let f = y
          for (let k = 1; k <= 5 && f !== null; k++) f = this.stable(x + dx * k, f, z + dz * k, 1.34)
          if (f !== null && this.put(x, y, z)) {
            this.crouch = false
            this.landed = 0
            return true
          }
        }
      }
    }
    return false
  }
  evade() {
    // A carriage can run in on a stationary visitor. Only step onto nearby
    // supported planks, checking the intervening hull as well as the landing.
    const { x, y, z } = this.p
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      for (let j = 1; j < 22; j++) {
        const u = x + j * 0.064 * Math.cos(a),
          v = z + j * 0.064 * Math.sin(a)
        const f = this.floor(u, y, v)
        if (f === null || this.at(u, f + 0.71, v) || this.at(u, f + 1.23, v)) break
        if (this.free(u, f, v, 1.34)) {
          Object.assign(this.p, { x: u, y: f, z: v })
          this.vx = this.vz = 0
          return
        }
      }
    }
  }
  step(dt, wx, wz, jump) {
    if (!(dt > 0)) return 0
    const p = this.p,
      x0 = p.x,
      z0 = p.z
    const k = 1 - Math.exp(-dt * (this.air ? 3 : 14))
    this.vx += (wx - this.vx) * k
    this.vz += (wz - this.vz) * k
    // Releasing crouch under a berth must still allow backing out. Keep the
    // requested stance separate so standing resumes as soon as there is room.
    const low = this.crouch || this.roof(p.x, p.y, p.z) < 1.34
    const height = low ? 0.96 : 1.34
    if (jump && !this.air && !low) {
      this.air = true
      this.vy = 2.86
      this.startY = p.y
    }
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 0.034))
    const move = (dx, dz) => {
      const x = p.x + dx,
        z = p.z + dz
      const f = this.air ? this.floor(x, p.y, z, 0.09, 0.84) : this.floor(x, p.y, z)
      if (f === null || !this.free(x, this.air ? Math.max(p.y, f) : f, z, height)) return false
      if (!this.air) {
        // A rounded cask can raise the outer ring on successive probes while
        // the centre still hangs over the deck. Accept only reversible steps.
        if (f !== p.y) {
          if (this.floor(p.x, f, p.z) !== p.y || this.floor(x, f, z) !== f) return false
          if (f > p.y && f < -2.4 && f > -5.75) return false
        }
        this.eye += p.y - f
        p.y = f
      }
      p.x = x
      p.z = z
      return true
    }
    for (let i = 0; i < n; i++) {
      const dx = (this.vx * dt) / n,
        dz = (this.vz * dt) / n
      if (!move(dx, dz) && !(Math.abs(dx) > 1e-6 && move(dx, 0)) && !(Math.abs(dz) > 1e-6 && move(0, dz)))
        break
    }
    if (this.air) {
      const f = this.floor(p.x, p.y, p.z, 0.09, 1.1)
      this.vy -= 9.81 * dt
      if (this.vy > 0 && this.roof(p.x, p.y, p.z) < this.eye + 0.16) this.vy = 0
      p.y += this.vy * dt
      if (this.vy <= 0 && p.y <= (f ?? this.startY)) {
        p.y = f ?? this.startY
        this.landed = Math.min(1, -this.vy / 5)
        this.air = false
        this.vy = 0
      }
    }
    const dist = Math.hypot(p.x - x0, p.z - z0)
    if (!this.air) this.dist += dist
    const cap = Math.max(0.72, this.roof(p.x, p.y, p.z) - 0.135)
    this.eye = Math.min(
      cap,
      this.eye + (Math.min(this.crouch ? 0.84 : eyeHeight, cap) - this.eye) * (1 - Math.exp(-dt * 14))
    )
    return dist / dt
  }
}
export async function loadSolid(url) {
  const r = await fetch(url)
  if (!r.ok) throw Error('Missing walking data ' + url)
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
// The walk grid predates the suspended gear. Drive collision and rendering from the same stations.
export function fittings(level, rail, bucket) {
  for (const s of [-1, 1]) {
    for (const d of [7.25, 5.1, 2.9, 0.62, -1.75]) {
      rail(-9.37, -7.13, d, s * 0.97)
      if (d < 5) rail(12.83, 14.97, d, s * 0.97)
    }
    for (const [top, a, b, z] of [
      [2.9, 7.85, 11.68, 3.95],
      [2.9, -6.8, -4.4, 4.07],
      [5.1, 1.1, 5.6, 4.13],
      [7.25, -12.8, -8.3, 4.36],
    ]) {
      const y = (x) => level(x, top, z) - 0.362
      bucket(a, b, y, s * z, top === 2.9 ? 0.545 : 1.68)
    }
  }
}
function stampFittings(bits, fitted, roundhouses, helm) {
  const deck = (x, h, z) => {
    const f = Math.min(1, Math.max(0, (h + 2) / 3.2))
    return (
      h +
      (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2) * f * f * (3 - 2 * f) +
      0.16 * (1 - (z / 7.5) ** 2)
    )
  }
  const block = (x, y, z, w, h, d) => {
    for (let i = Math.floor((x - w + 33) * 16); i <= (x + w + 33) * 16; i++)
      for (let j = Math.floor((y + 6.75) * 16); j <= (y + h + 6.75) * 16; j++)
        for (let k = Math.floor((z - d + 8) * 16); k <= (z + d + 8) * 16; k++) {
          const q = (j * 256 + k) * 1088 + i
          bits[q >> 3] |= 1 << (q & 7)
        }
  }
  if (fitted) {
    for (const pile of piles) {
      const half = (pile.count - 1) * 0.27
      const x = pile.x + pile.start + half,
        z = pile.z - (pile.length < 0.7 ? 0.06 : 0)
      block(x, deck(x, pile.level, z) - 0.06, z, half + 0.255, 1.08, pile.length / 2)
    }
    for (const s of [-1, 1]) block(0.36, deck(0.36, 7.25, 1.1) - 0.05, s * 1.1, 0.129, 1.34, 0.14)
    if (helm) stampHelm(bits, block)
    if (roundhouses) {
      stampRoundhouses(bits, block)
      block(22.5, 5.84, 0.85, 0.11, 1.84, 0.11)
      block(22.81, 5.84, 0, 0.86, 0.6, 0.575)
    }
    stampDoors(bits, block)
    stampGalley(bits, block, deck)
  }
  bittStations((x, z) => {
    for (let i = 1; i < standardProfile.length; i++) {
      const [a, h] = standardProfile[i - 1],
        [b, k] = standardProfile[i]
      block(x + (a + b) / 2, deck(x + a, 0.62, z) - 0.03, z, (b - a) / 2, Math.max(h, k) + 0.05, 0.135)
    }
  })
  // Carpenter's bench under the tool rack, including the chest at its end.
  block(18.245, deck(18, -1.75, 0), -0.377, 0.704, 0.825, 0.225)
  block(18.62, deck(18, -1.75, 0) + 0.825, -0.35, 0.283, 0.314, 0.21)
  // Rear cask removed from the path of the P05 carriage.
  for (let i = 356; i < 369; i++)
    for (let k = 69; k < 84; k++) {
      const x = (i + 0.5) / 16 - 33,
        z = (k + 0.5) / 16 - 8
      if (x <= -10.74 || x >= -9.99 || z <= -3.64 || z >= -2.76) continue
      const base = deck(x, 5.1, z) + 6.75
      for (let j = Math.ceil((base + 0.065) * 16 - 0.5); j + 0.5 < (base + 1.2) * 16; j++) {
        const q = (j * 256 + k) * 1088 + i
        bits[q >> 3] &= ~(1 << (q & 7))
      }
    }
  // Remove only the old screen voxels outside the two door jambs.
  for (let k = 40; k < 216; k++) {
    const z = (k + 0.5) / 16 - 8
    if (Math.abs(z) < 1.88) continue
    const floor = deck(-24.1, 5.1, z)
    for (let j = Math.ceil((floor + 6.8) * 16); j < (floor + 8.54) * 16; j++)
      for (let i = 141; i <= 143; i++) {
        const q = (j * 256 + k) * 1088 + i
        bits[q >> 3] &= ~(1 << (q & 7))
      }
  }
  for (const s of [-1, 1]) {
    for (const [x, z, w, d, h] of [
      [-23.6, s * 2.8, 0.3, 0.68, 0.95],
      ...(s === 1 ? [[-24.6, 3.7, 0.19, 0.19, 0.9]] : []),
    ]) {
      const floor = deck(x, 5.1, z)
      for (let i = Math.floor((x - w + 33) * 16); i <= (x + w + 33) * 16; i++)
        for (let k = Math.floor((z - d + 8) * 16); k <= (z + d + 8) * 16; k++)
          for (let j = Math.ceil((floor + 6.8) * 16); j <= (floor + h + 6.75) * 16; j++) {
            const q = (j * 256 + k) * 1088 + i
            bits[q >> 3] &= ~(1 << (q & 7))
          }
    }
    block(-23, deck(-23, 5.1, 2.8), s * 2.8, 0.3, 0.95, 0.68)
  }
  block(-25.2, deck(-25.2, 5.1, 4.05), 4.05, 0.19, 0.83, 0.19)
  // Clear the old sweep of the middle battery capstan. stampBeds
  // reinstates the fixed drum, bearings and raised grating below.
  // Only clear cells bounded by air above and below, retaining posts.
  for (let i = 278; i < 382; i++)
    for (let k = 76; k < 180; k++) {
      const dx = (i + 0.5) / 16 - 33 + 12.4,
        dz = (k + 0.5) / 16 - 8,
        r = Math.hypot(dx, dz)
      if (r > 3.14) continue
      const q = (j) => (j * 256 + k) * 1088 + i
      const set = (j) => bits[q(j) >> 3] & (1 << (q(j) & 7))
      const drum = r < 0.74
      if (!drum && (set(178) || set(181))) continue
      for (let j = drum ? 164 : 179; j <= (drum ? 190 : 180); j++) {
        const bit = q(j)
        bits[bit >> 3] &= ~(1 << (bit & 7))
      }
    }
  if (fitted) stampBeds(block)
  // Aft margin boards return to the lower transom.
  for (let z = -4.48; z <= 4.48; z += 0.056) {
    const h = deck(-31.6, 9.45, z),
      end = -32.554 + 0.0046 * z * z + 0.026 * Math.max(0, Math.abs(z) - 2) ** 2
    block((end - 31.56) * 0.5, h - 0.065, z, (-31.56 - end) * 0.5, 0.071, 0.039)
    block(end + 0.036, h, z, 0.08, 0.933, 0.039)
  }
  // The sides of the weather hood extend to head height. Keep the two ends open.
  for (const s of [-1, 1])
    for (let x = -9.41; x <= -7.08; x += 0.05) block(x, deck(x, 7.25, s), s * 1.055, 0.031, 1.85, 0.04)
  pillarStations((x, z, floor, overhead) => {
    const y = deck(x, floor, z)
    block(x, y, z, 0.105, deck(x, overhead, z) - y - 0.2, 0.105)
  }, fitted)
  fittings(
    deck,
    (a, b, d, z) => {
      for (let x = a; x <= b; x += 0.06) block(x, deck(x, d, z), z, 0.034, 0.952, 0.036)
    },
    (a, b, y, z, step) => {
      for (let x = a + 0.32; x < b - 0.2; x += step) block(x, y(x) - 0.434, z, 0.124, 0.434, 0.124)
    }
  )
  for (const [x, d] of [
    [-16.9, 5.1],
    [-22, 7.25],
  ]) {
    const z = d === 5.1 ? 3.4 : 3.2
    for (const s of [-1, 1])
      for (const q of [-1, 1]) block(x + 0.791 * s, deck(x, d, z) + 0.47, z + 0.425 * q, 0.19, 1.245, 0.044)
  }
}
