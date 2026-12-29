// The upper deck, beakhead sill and grating sit at three different levels.
// In particular the two doors belong below the forecastle planking.
export const doors = [-1.48, 1.48]
export const boomkin = [
  [26.2, 8.25, 1.5],
  [27.5, 8.42, 2.7],
  [28.75, 8.38, 3.85],
]
export const seats = [[25.854, 8.878, 1.935], [27.5, 8.625, 2.86], boomkin[2]]
export const treadEnds = [
  [25.38, 26.07, 6.19],
  [26.07, 26.34, 6.39],
  [26.34, 26.61, 6.59],
  [26.61, 26.88, 6.79],
]

export function stampDoors(bits, block) {
  for (const z of doors) {
    const side = Math.sign(z)
    // Only withdraw the old boomkin heel. Keep the head rail and the
    // roundhouse outboard of the plankway solid.
    for (let i = 945; i < 962; i++)
      for (let k = 0; k < 256; k++) {
        const x = (i + 0.5) / 16 - 33,
          r = (k + 0.5) / 16 - 8
        if (Math.abs(r - side * (1.5 + ((x - 26.2) * 1.2) / 1.3)) > 0.32 || Math.abs(r) > 2.42 || x < 26)
          continue
        for (let j = 236; j < 246; j++) {
          const y = (j + 0.5) / 16 - 6.75
          if (Math.abs(y - (8.25 + ((x - 26.2) * 0.17) / 1.3)) > 0.24) continue
          const q = (j * 256 + k) * 1088 + i
          bits[q >> 3] &= ~(1 << (q & 7))
        }
      }
    block(25.847, 8.65, side * 1.935, 0.15, 0.442, 0.21)
    for (let n = 0; n <= 24; n++) {
      const mix = (a) => seats[0][a] + (n / 24) * (seats[1][a] - seats[0][a])
      block(mix(0), mix(1) - 0.158, side * mix(2), 0.121, 0.316, 0.121)
    }
    // Remove precisely the bulkhead & the well in the old grating. Keep
    // the deck beams, forecastle floor, crossing spar and raised head rails.
    for (let i = Math.floor((25.36 + 33) * 16); i / 16 - 33 < 26.89; i++)
      for (let k = 0; k < 256; k++) {
        if (Math.abs((k + 0.5) / 16 - 8 - z) > 0.444) continue
        for (let j = 0; j < 240; j++) {
          const y = (j + 0.5) / 16 - 6.75
          if (y < 6.135 || y > 7.945) continue
          const q = (j * 256 + k) * 1088 + i
          bits[q >> 3] &= ~(1 << (q & 7))
        }
      }
    for (const [from, to, top] of treadEnds) block((from + to) / 2, 6.1, z, (to - from) / 2, top - 6.1, 0.428)
    for (const dir of [-1, 1]) {
      block(25.632, 6.06, z + dir * 0.471, 0.095, 1.94, 0.046)
      block(26.28, 6.08, z + dir * 0.472, 0.64, 0.93, 0.046)
    }
    block(25.632, 7.936, z, 0.11, 0.11, 0.46)
    block(25.09, 6.2, z + side * 0.461, 0.433, 1.68, 0.04)
  }
}

// Interpretive access from the upper battery to the raised roundhouse soles.
export const roundSteps = [
  [24.32, 24.57, 6.19],
  [24.57, 24.82, 6.39],
  [24.82, 25.07, 6.59],
  [25.07, 25.32, 6.77],
  [25.32, 26.12, 6.95],
]
export function stampRoundhouses(bits, block) {
  for (const z of [-3.15, 3.15]) {
    for (let i = 916; i < 947; i++)
      for (let k = 0; k < 256; k++) {
        if (Math.abs((k + 0.5) / 16 - 8 - z) > 0.365) continue
        for (let j = 207; j < (i < 940 ? 236 : 248); j++) {
          const q = (j * 256 + k) * 1088 + i
          bits[q >> 3] &= ~(1 << (q & 7))
        }
      }
    for (const [a, b, h] of roundSteps) block((a + b) / 2, 6.05, z, (b - a) / 2, h - 6.05, 0.36)
    for (const side of [-1, 1]) block(25.54, 6.19, z + side * 0.407, 0.438, 1.69, 0.05)
    block(26.14, 6.8, z, 0.1, 1.9, 0.39)
  }
}
