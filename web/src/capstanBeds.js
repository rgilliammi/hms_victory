import { deckY } from './deckLevel.js'
// The bearing and its sleeves stay horizontal. Recess the four surrounding
// panels into the sloping deck. Leave a clear approach to each stair.
export const beds = [
  [-12.4, -2.147, 1.674],
  [10, -1.935, 1.802],
]
// Ventilation beside the mainmast. Stay between the surviving standards
// at -6.40 and -4.70 and leave the aft stair clear on both landings.
export const mastWays = [2.9, 5.1].map((deck) => ({
  deck,
  x: -5.55,
  w: 1.286,
  d: 1.868,
  lift: deck === 2.9 ? 0.107 : 0.077,
}))
export const bearingHeight = 0.137
export function bedY(x, u) {
  return deckY(x, 2.9) + bearingHeight + (deckY(u, 2.9) - deckY(x, 2.9)) * 0.78
}
export function stampBeds(block) {
  for (const { deck, x, w, d, lift } of mastWays) {
    for (let i = -w / 2 - 0.061; i <= w / 2 + 0.072; i += 0.049) {
      const top = deckY(x + i, deck) + lift
      block(x + i, top - 0.111, 0, 0.03, 0.11, d / 2 + 0.055)
      if (deck === 2.9)
        for (const s of [-1, 1]) block(x + i, top - 0.1, s * (d / 2 + 0.139), 0.03, 0.176, 0.091)
    }
  }
  for (const s of [-1, 1]) block(-10.91, 4.824, s * 1.105, 0.073, 0.454, 0.074)
  for (const [x, l, h] of beds) {
    for (let a = x + l - 0.083; a <= x + h + 0.084; a += 0.049) {
      const y = bedY(x, a)
      block(a, y - 0.168, 0, 0.031, 0.161, 1.208)
      for (const s of [-1, 1]) block(a, y - 0.116, s * 1.253, 0.031, 0.189, 0.082)
    }
    // Spindle is solid even with the bars shipped. Do not fill its sweep.
    for (let i = -9; i <= 9; i++) {
      const r = Math.sqrt(0.596 ** 2 - (i / 16) ** 2)
      block(x + i / 16, bedY(x, x) - 0.047, 0, 0.032, 1.286, r)
    }
  }
}
