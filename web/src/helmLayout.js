import { deckY } from './deckLevel.js'

// The quarterdeck helm lies between the first two beams under the poop.
// Take the published 5 ft 9½ in diameter over the handgrips. The exact
// station and axle height are fitted to this hull, not survey dimensions.
export const wheelRadius = (69.5 * 0.0254) / 2
export const wheelX = -18.12
export const wheelPivot = [wheelX, deckY(wheelX, 7.25) + 1.04, 0]
export const binnacleX = -16.55
export const binnacleBase = deckY(binnacleX, 7.25) + 0.044
export const bowlY = binnacleBase + 1.272

// Carry the centre pair of lights and the two passage doors aft of the
// mizzen. Keep the outboard cabin fronts by the break of the poop.
export const screenX = -20.32
// Open each companion door forward onto its stop. Swinging aft would
// put the leaf and its handle in the passage beside the cabin wall.
export const doorX = screenX + 0.42
export const doorZ = 1.977
export const doorY = deckY(screenX, 7.25, doorZ) + 0.925
export const screenDX = screenX + 16.95
export const screenDY = deckY(screenX, 7.25) - deckY(-16.95, 7.25)

export function stampHelm(bits, block) {
  // Withdraw only the original furniture and centre screen. Follow the
  // local deck at each station. Preserve the planking, beams and mast.
  const withdraw = (x0, x1, zMax, h) => {
    for (let i = Math.floor((x0 + 33) * 16); i < (x1 + 33) * 16; i++) {
      const x = (i + 0.5) / 16 - 33
      for (let k = 0; k < 256; k++) {
        const z = (k + 0.5) / 16 - 8
        if (Math.abs(z) > zMax) continue
        const floor = deckY(x, 7.25, z)
        for (let j = Math.ceil((floor + 6.75) * 16); j < (floor + h + 6.75) * 16; j++) {
          const q = (j * 256 + k) * 1088 + i
          bits[q >> 3] &= ~(1 << (q & 7))
        }
      }
    }
  }
  withdraw(-13.53, -12.68, 0.95, 1.68)
  withdraw(-15.94, -14.27, 1.1, 2.32)
  withdraw(-17.07, -16.716, 1.832, 1.96)
  block(screenX, deckY(screenX, 7.25) - 0.06, 0, 0.087, 2.08, 1.04)
  block(binnacleX, binnacleBase - 0.09, 0, 0.363, 1.43, 0.907)
  for (const side of [-1, 1]) {
    block(-17.067, deckY(-17.067, 7.25) - 0.04, side * 1.9, 0.147, 2.14, 0.047)
    block(screenX - 0.038, deckY(screenX, 7.25) - 0.04, side * doorZ, 0.11, 2.14, 0.085)
    block(screenX, deckY(screenX, 7.25) + 1.82, side * 1.466, 0.063, 0.19, 0.42)
    block(doorX, doorY - 0.89, side * doorZ, 0.391, 1.78, 0.055)
    block(wheelX + side * 0.42, wheelPivot[1] - wheelRadius, 0, 0.065, wheelRadius * 2, wheelRadius)
    block(wheelX + side * 0.609, deckY(wheelX + side * 0.609, 7.25) - 0.04, 0, 0.081, 1.21, 0.203)
  }
  block(wheelX, wheelPivot[1] - 0.24, 0, 0.712, 0.47, 0.22)
}
