// Station, deck datum, clear length and beam. Used for both geometry and deck cutouts.
export const hatches = [
  [-11.6, 7.25, 1.5, 1.6],
  [-5.6, 7.25, 1.4, 1.8],
  [-1.2, 7.25, 1.2, 1.8],
  [15.2, 7.25, 1.5, 1.6],
  [23.6, 7.25, 1.2, 1.5],
  [5.6, 5.1, 3.2, 2.4],
  [9.6, 5.1, 2.2, 2.2],
]
export function buildGrate([x, deck, w, d], deckY, box) {
  const y = deckY(x, deck),
    top = y + 0.23,
    bottom = y - 0.115
  const oak = [0.172, 0.088, 0.042],
    end = [0.113, 0.055, 0.024]
  for (const sign of [-1, 1]) {
    box(x + sign * (w / 2 + 0.06), (bottom + top - 0.02) / 2, 0, 0.12, top - bottom - 0.02, d + 0.24, end)
    box(x, (bottom + top - 0.02) / 2, sign * (d / 2 + 0.06), w, top - bottom - 0.02, 0.12, end)
  }
  const nx = Math.round(w / 0.15),
    nz = Math.round(d / 0.15)
  for (let i = 1; i < nx; i++) box(x + w * (i / nx - 0.5), top - 0.053, 0, 0.062, 0.106, d, oak)
  for (let i = 1; i < nz; i++) box(x, top - 0.058, d * (i / nz - 0.5), w, 0.099, 0.061, oak)
  return { x, top, nx, nz }
}
