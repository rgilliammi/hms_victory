import { deckY } from './deckLevel.js'

// Keep the original stove's internal coordinates. The new placement turns
// the spit to face aft and puts the preparation room against the fore stair.
export const turnRange = 35.24,
  riseRange = deckY(turnRange - 16.9, 2.9) - deckY(16.9, 2.9)
export const turnRoom = 36.22,
  back = 20.44,
  ledge = 19.775,
  width = 1.595
export const roomX = turnRoom - back
export const riseRoom = deckY(roomX, 2.9) - deckY(back, 2.9)
// Flank the centre pillar. Keep the tread below the existing forecastle
// grille and the fore ladder, and clear the flue beside the next beam.
export const skylights = [-0.565, 0.565].map((z) => [15.821, z, 1.092, 0.708])
export const pipe = [
  [17.99, 5.48, 0],
  [17.99, 5.91, 0],
  [17.837, 6.276, -0.399],
  [17.38, 6.72, -0.602],
  [17.059, 7.149, -0.477],
  [16.91, 7.485, -0.127],
  [16.9, 7.831, 0],
]
export function sources([x, y, z]) {
  if (Math.abs(z) < 0.001 && Math.abs(x - 18.15) < 0.001 && Math.abs(y - 3.9537) < 0.01)
    return [turnRange - x, y + riseRange, 0]
  if (Math.abs(z) < 0.001 && Math.abs(x - 20.2) < 0.001 && Math.abs(y - 5.0497) < 0.01)
    return [turnRoom - x, y + riseRoom, 0]
  return [x, y, z]
}

export function stampGalley(bits, block, deck) {
  // Remove just the original range and flue occupancy. The ladder, stove
  // planking, foremast, old deck beams and work tables stay in the field.
  for (let i = 773; i < 835; i++)
    for (let k = 103; k < 153; k++) {
      const x = (i + 0.5) / 16 - 33,
        z = (k + 0.5) / 16 - 8
      const bed = x > 15.398 && x < 18.81 && Math.abs(z) < 1.375
      const foot = deck(x, 2.9, z)
      for (let j = 158; j < 231; j++) {
        const y = (j + 0.5) / 16 - 6.75
        const uptake =
          y > deck(x, 5.1, z) + 0.094 &&
          y < deck(x, 7.25, z) - 0.12 &&
          Math.hypot(x - 17.1 + (y - 5.25) * 0.08, z) < 0.37 &&
          Math.abs(x - 17.4) > 0.145
        if (!uptake && !(bed && y > foot + 0.059 && y < foot + 1.864)) continue
        const q = (j * 256 + k) * 1088 + i
        bits[q >> 3] &= ~(1 << (q & 7))
      }
    }
  const sx = turnRange - 16.9,
    sy = deck(sx, 2.9, 0)
  block(sx, sy - 0.094, 0, 1.459, 0.288, 1.248)
  block(sx, sy + 0.151, 0, 1.042, 1.356, 0.859)
  block(sx - 1.133, sy + 0.471, 0, 0.171, 0.672, 0.919)
  block(sx + 1.214, sy + 0.164, -0.395, 0.247, 0.684, 0.471)
  block(turnRange - 18.6, deck(turnRange - 18.6, 2.9, -1.2), -1.2, 0.165, 0.331, 0.165)
  for (let i = 1; i < pipe.length; i++)
    for (let j = 0; j <= 8; j++) {
      const [x, y, z] = pipe[i].map((v, k) => pipe[i - 1][k] + ((v - pipe[i - 1][k]) * j) / 8)
      block(x, y - 0.066, z, 0.268, 0.134, 0.268)
    }
  const y = deck(roomX, 2.9, 0)
  block(turnRoom - (ledge + back) / 2, y - 0.09, 0, (back - ledge) / 2, 0.952, width)
  block(roomX, y, 0, 0.066, 2.12, width + 0.05)
  for (const s of [-1, 1]) {
    block(turnRoom - 19.946, y - 0.08, s * width, 0.563, 2.21, 0.058)
    block(turnRoom - 18.551, y - 0.1, s * width, 0.065, 2.08, 0.065)
    block(turnRoom - 18.984, y + 1.892, s * width, 0.49, 0.21, 0.081)
  }
  for (const [x, z, w, d] of skylights)
    block(x, deck(x, 5.1, z) - 0.055, z, w * 0.5 + 0.06, 0.115, d * 0.5 + 0.06)
}
