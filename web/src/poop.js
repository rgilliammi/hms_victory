import * as T from 'three/webgpu'
import { components } from './components.js'

const V = (...v) => new T.Vector3(...v)
const tau = 2 * Math.PI
const tar = [0.027, 0.019, 0.012]
const cord = [0.485, 0.386, 0.259]

// The museum's nets are empty. Keep the daytime stowage, pinch the canvas
// at the lashings and fit each cord to a slice of its own leaning bundle.
export function bindRolls(g, add) {
  const p = g.attributes.position
  const color = g.attributes.color
  const rolls = components(
    g,
    (_r, _g, _b, i) => p.getX(i) < -16.6 && p.getY(i) > 10.6 && Math.abs(p.getZ(i)) > 4
  ).filter((b) => b.faces.length === 156 && b.size[1] > 0.62 && b.size[1] < 0.86)
  for (const b of rolls) {
    const ids = new Set()
    for (const j of b.faces) for (let k = 0; k < 3; k++) ids.add(g.index.getX(j + k))
    const tint = 1.12 + 0.057 * Math.cos(4.28 * b.mid[0] + b.mid[2])
    for (const i of ids) {
      const h = (p.getY(i) - b.lo[1]) / b.size[1]
      const crease = 0.12 * Math.exp(-(((h - 0.85) / 0.064) ** 2))
      p.setX(i, T.MathUtils.lerp(p.getX(i), b.mid[0], crease))
      p.setZ(i, T.MathUtils.lerp(p.getZ(i), b.mid[2], crease))
      const value = tint * (1 - crease)
      color.setXYZ(i, color.getX(i) * value, color.getY(i) * value, color.getZ(i) * value)
    }
    const y = b.lo[1] + 0.85 * b.size[1]
    const section = []
    for (const f of b.faces) {
      for (let k = 0; k < 3; k++) {
        const i = g.index.getX(f + k)
        const j = g.index.getX(f + ((k + 1) % 3))
        if (p.getY(i) > y || p.getY(j) <= y) continue
        const t = (y - p.getY(i)) / (p.getY(j) - p.getY(i))
        section.push(V().fromBufferAttribute(p, i).lerp(V().fromBufferAttribute(p, j), t))
      }
    }
    if (section.length < 3) continue
    const center = new T.Box3().setFromPoints(section).getCenter(V())
    const angle = (v) => Math.atan2(v.z - center.z, v.x - center.x)
    section.sort((a, b) => angle(a) - angle(b))
    const path = new T.CatmullRomCurve3(section, true)
    add(new T.TubeGeometry(path, 14, 0.009, 5, true), [0.183, 0.114, 0.061], 'cloth')
  }
  p.needsUpdate = color.needsUpdate = true
  return rolls.length
}

// Identify a complete pin coil and its short tail from hull.py hang_coil().
// Never renumber the packed rope array. A missing match leaves the line alone.
function coilLength(f, i) {
  for (const n of [88, 110, 132]) {
    const end = i + n * 12
    if (end + 36 > f.length) continue
    if (Math.abs(f[end + 1] - f[i + 1] - 0.05) > 0.001 || Math.abs(f[end] - f[i]) > 0.004) continue
    if (Math.abs(Math.abs(f[end + 2] - f[i + 2]) - 0.02) > 0.001) continue
    for (let j = i; j < end + 36; j += 12) {
      if (Math.abs(f[j + 3] - 0.016) > 1e-5 || f[j + 8] || f[j + 9] || f[j + 10]) return 0
    }
    return n
  }
  return 0
}

// 015888 and 004909. Cleats seized to the mizzen shrouds carry some
// of the falls above the net. Use the three unchanged channel stations.
export function poopFalls(f, wood, deckY, { rod, line, ring }) {
  const pins = wood.filter(
    (b) =>
      b.mid[0] < -17 &&
      Math.abs(b.mid[2]) > 4 &&
      b.mid[1] > 10 &&
      b.faces.length === 20 &&
      Math.abs(b.size[1] - 0.26) < 0.002
  )
  const cleats = []
  for (let j = 0; j < f.length; j += 12) {
    if (f[j + 10] !== 1 || Math.abs(f[j + 3] - 0.032) > 1e-5 || f[j + 5] - f[j + 1] < 15) continue
    const index = [-20.056, -21.38, -24.586].findIndex((x) => Math.abs(f[j] - x) < 0.002)
    if (index < 0) continue
    const base = V().fromArray(f, j)
    const axis = V()
      .fromArray(f, j + 4)
      .sub(base)
      .normalize()
    const s = Math.sign(base.z)
    const height = deckY(base.x, 9.45, base.z) + [1.96, 1.82, 2.05][index] + 0.047 * s
    const center = base.addScaledVector(axis, (height - base.y) / axis.y)
    const normal = V(0, 0, -s).projectOnPlane(axis).normalize()
    const at = (t, d) => center.clone().addScaledVector(axis, t).addScaledVector(normal, d)
    rod(at(-0.108, 0.046), at(0.108, 0.046), 0.026, tar, 'wood')
    for (const sign of [-1, 1]) {
      line([at(0, 0.064), at(0.092 * sign, 0.096), at(0.23 * sign, 0.126)], 0.027, tar, 'wood', 9)
      for (const d of [0.052, 0.068, 0.084]) ring(at(sign * d, 0.018), axis, 0.053, 0.009, tar, 'cloth', 12)
    }
    cleats.push({ x: f[j], s, hook: at(0.094, 0.06) })
  }
  let occupied = 0
  let cleared = 0
  for (let i = 0; i < f.length; i += 12) {
    if (f[i] > -17.4 || f[i] < -28.2 || f[i + 1] < 10 || Math.abs(f[i + 2]) < 4.3 || f[i + 10]) continue
    const s = Math.sign(f[i + 2])
    const pin = pins.find(
      ({ mid: [x, y, z] }) =>
        Math.abs(f[i] - x) < 0.008 &&
        Math.abs(f[i + 1] - y - 0.02) < 0.002 &&
        Math.abs(f[i + 2] - z + s * 0.05) < 0.002
    )
    if (!pin) continue
    const n = coilLength(f, i)
    if (!n) continue
    const x = pin.mid[0]
    const cleat = cleats.find((c) => c.s === s && !c.used && Math.abs(c.x - x) < 0.48)
    if (cleat) cleat.used = true
    const phase = x * 7.1 + s * 0.91
    if (!cleat && Math.sin(phase) > 0.08) {
      for (let k = 0; k < n + 3; k++) f[i + 12 * k + 3] = 0
      cleared++
      i += (n + 2) * 12
      continue
    }
    const top = cleat?.hook ?? V(...pin.mid).add(V(0, 0.076, -s * 0.033))
    const length = Math.min(
      top.y - deckY(top.x, 9.45, top.z) - 0.066,
      (cleat ? 0.46 : 0.36) + 0.06 * Math.cos(phase)
    )
    const width = 0.121 + 0.021 * Math.sin(phase * 1.49)
    const swing = (cleat ? 1.09 : 0.58) + 0.19 * Math.sin(3 * phase)
    const at = (u, v, w) => V(top.x + u, top.y - v, top.z - s * w)
    let last = top
    const write = (k, p) => {
      const j = i + k * 12
      last.toArray(f, j)
      p.toArray(f, j + 4)
      f[j + 3] = 0.012
      last = p
    }
    for (let k = 1; k <= n; k++) {
      const a = (tau * k) / 22
      const h = 0.5 - 0.5 * Math.cos(a)
      // Keep the seized neck tight. The open bights below it can twist
      // away from the bulwark, particularly at a projecting shroud cleat.
      const angle = swing * T.MathUtils.smoothstep(h, 0.1, 0.55)
      const u = width * Math.sin(a) * (0.31 + 1.18 * h)
      const w = 0.122 * (k / n - 0.5)
      write(
        k - 1,
        at(
          u * Math.cos(angle) - w * Math.sin(angle) + 0.033 * h * Math.sin(phase),
          h * (length - (0.026 * k) / n),
          0.061 + u * Math.sin(angle) + w * Math.cos(angle) + (cleat ? 0.12 : 0.095) * h
        )
      )
    }
    write(n, at(0.02, 0.047, 0.146))
    write(n + 1, at(0.025, 0.104, 0.13))
    write(n + 2, at(0.093, length * 0.47, 0.192))
    // A sling over the pin supports the outer bights of the hank.
    line(
      [at(0, -0.014, -0.024), at(0, -0.021, 0.091), at(0, 0.037, 0.152), at(0, 0.063, 0.097)],
      0.013,
      cord,
      'cloth',
      12
    )
    for (const h of [0.046, 0.062]) {
      ring(at(0, h, 0.069), V(0, 1, 0), 0.077, 0.009, cord, 'cloth', 16)
    }
    occupied++
    i += (n + 2) * 12
  }
  return { occupied, cleared, cleats: cleats.filter((c) => c.used).length }
}
