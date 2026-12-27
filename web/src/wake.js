// Local wake history follows the stern in world metres, even while steering.
export class SternTrack {
  points = []
  update(x, z, yaw) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const p = [x - 29 * c, z + 29 * s]
    const last = this.points[0]
    const gap = last ? Math.hypot(p[0] - last[0], p[1] - last[1]) : Infinity
    if (gap > 12) this.points.length = 0
    if (gap >= 1) this.points.unshift(p)
    this.points.length = Math.min(100, this.points.length)
    const offsets = [0, 0, 0]
    let i = 0,
      prev = p,
      span = 0
    for (const q of this.points) {
      const d = Math.hypot(prev[0] - q[0], prev[1] - q[1])
      const target = [12, 36, 80][i]
      if (d && span + d >= target) {
        const t = (target - span) / d
        offsets[i++] =
          (prev[0] + (q[0] - prev[0]) * t - p[0]) * s + (prev[1] + (q[1] - prev[1]) * t - p[1]) * c
        if (i === 3) break
      }
      span += d
      prev = q
    }
    for (; i < 3; i++) offsets[i] = offsets[i - 1] ?? 0
    return offsets
  }
}

export function wakeRates(dt, near, chop = 1) {
  // Per-axis diffusion remains bounded even after a long frame.
  return [
    Math.min(0.23, dt * (near ? 2.2 : 0.52)),
    Math.exp(-dt * (0.083 + 0.013 * chop)),
    Math.exp(-dt * (0.035 + 0.008 * chop)),
    -Math.expm1(-dt * 8),
  ]
}

// Keep the 2D wave Courant number below 0.5 and bound work after stalls.
export function patchStep(dt, cell) {
  const duration = Math.min(0.1, Math.max(0, dt))
  const steps = Math.max(1, Math.ceil((duration * 3.2) / (cell * 0.46)))
  const t = duration / steps
  return [steps, t, (3.2 * t) / (2 * cell), t / (2 * cell)]
}

// Wet timber takes a new high-water mark instantly, then drains towards
// the current surface. Use ship space so the stain survives a change of heel.
export function waterMark(previous, level, dt) {
  return dt <= 0 ? previous : level + Math.max(0, previous - level) * Math.exp(-dt / 7)
}

// Adjacent spray bands share a boundary. Keep the isolated stern
// emitter out of the bow interpolation and inside the hull table.
export const stations = [27.85, 27.36, 26.8, 26, 25, 23.85, 22.5, 20.5, 18]
export function sprayBand(i) {
  const x = stations[i]
  return [i + 1 < stations.length ? (x + stations[i + 1]) / 2 : 16, i ? (x + stations[i - 1]) / 2 : 27.86]
}
export function hullWidth(table, x, y) {
  const u = (x + 33) * 4 - 0.5,
    v = Math.min(62.999, Math.max(0, (y + 8) * 3.2 - 0.5))
  const j = Math.floor(v),
    i = Math.floor(u),
    k = 256 * j + i
  const low = table[k] + (table[k + 1] - table[k]) * (u - i)
  const high = table[k + 256] + (table[k + 257] - table[k + 256]) * (u - i)
  return low + (high - low) * (v - j)
}

// Initial vertical velocity in m/s before individual drops scatter.
export function sprayLaunch(speed, rise) {
  return Math.min(4.9, 1.75 + 0.26 * Math.max(0, speed) + 0.67 * Math.min(2.6, Math.max(0, rise)))
}

export function impactRate(speed, rise, immersion) {
  const wet = Math.max(0, Math.min(1, (immersion + 0.4) * 2.5))
  return wet * Math.min(45, Math.max(0, speed - 0.8) * (2.2 + Math.max(0, rise) * 8))
}
