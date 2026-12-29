// Struck down from the walked surface to the underside of the planks.
export const plankDepth = 0.054

export const sheer = (x) => (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2)
const ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const deckY = (x, zz, z = 0) => zz + sheer(x) * ss(-2, 1.2, zz) + 0.16 * (1 - (z / 7.5) ** 2)
