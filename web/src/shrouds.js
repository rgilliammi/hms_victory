import { Vector3 } from 'three'

// The channels can shift a deadeye. Read both ends of every shroud after
// that fitting, rather than looking up an approximate station on the hull.
export function shroudBanks(f) {
  const banks = new Map()
  for (let i = 0; i < f.length; i += 12) {
    if (
      f[i + 10] !== 1 ||
      f[i + 7] ||
      f[i + 8] ||
      f[i + 9] ||
      f[i + 1] < 8 ||
      f[i + 5] - f[i + 1] < 9 ||
      Math.abs(f[i + 2]) < 1.7 ||
      Math.abs(f[i + 6]) > 0.64
    )
      continue
    const top = f[i + 1] > 20
    const mast = f[i + 4] > 10 ? 'fore' : f[i + 4] < -10 ? 'mizzen' : 'main'
    const side = Math.sign(f[i + 2])
    const radius = top ? (mast === 'mizzen' ? 0.022 : 0.03) : mast === 'mizzen' ? 0.032 : 0.045
    if (Math.abs(f[i + 3] - radius) > 0.00001) continue
    const key = mast + '/' + side + (top ? '/top' : '')
    if (!banks.has(key)) banks.set(key, { mast, top, side, legs: [] })
    const a = new Vector3().fromArray(f, i),
      b = new Vector3().fromArray(f, i + 4)
    const delta = b.clone().sub(a)
    const at = (y) => a.clone().addScaledVector(delta, (y - a.y) / delta.y)
    banks.get(key).legs.push({ a, b, delta, radius, at })
  }
  if (banks.size !== 12) throw Error('Check standing rigging banks')
  for (const { mast, top, legs } of banks.values()) {
    legs.sort((a, b) => b.b.x - a.b.x)
    const count = top ? (mast === 'mizzen' ? 4 : 6) : { main: 11, fore: 10, mizzen: 7 }[mast]
    if (legs.length !== count) throw Error('Check ' + mast + ' shrouds')
  }
  return banks
}

// Steel, 1794, "RATLING THE SHROUDS". Hang the rows downwards
// from the futtock staff at 13 inches. The upper ladder continues
// across all the topmast shrouds. Lower ladders omit the two outer
// shrouds on the first and last six rows.
export const spacing = 13 * 0.0254
// 1 1/2 inches of circumference is about 12 mm of diameter.
export const rungRadius = (1.5 * 0.0254) / (2 * Math.PI)

export function ladder({ top, legs }, emit) {
  const staff = Math.min(...legs.map((l) => l.b.y)) - (top ? 1.7 : 1.95)
  const bottom = Math.max(...legs.map((l) => l.a.y)) + (top ? 0.35 : 0.23)
  const count = Math.floor((staff - bottom - 0.185) / spacing)
  for (let j = 0; j < count; j++) {
    const y = staff - (j + 1) * spacing
    const omit = !top && (j < 6 || j >= count - 6) ? 1 : 0
    let last
    for (let i = omit; i < legs.length - omit; i++) {
      const leg = legs[i],
        p = leg.at(y)
      if (y < 20) {
        const offset = leg.delta.clone().setLength(0.022)
        emit(p.clone().sub(offset), p.clone().add(offset), leg.radius + 0.009, 0, 1)
      }
      if (last) {
        const span = last.distanceTo(p)
        // Keep a slight independent sag, even near the narrow masthead.
        const slack = 0.052 + 0.014 * Math.sin(j * 2.64 + i * 6.43 + y)
        emit(last, p, rungRadius, Math.min(slack, 0.052 / span), y < 16 ? 4 : 2)
      }
      last = p
    }
  }
}
