// Portable Chrome, 390 × 844, baseline weather. A 3 × 4 luma grid is
// deliberately insensitive to small wave, shadow and driver differences.
const frames = {
  QD: [121, 156, 155, 171, 172, 86, 164, 158, 110, 176, 48, 60],
  gangway: [171, 170, 57, 120, 47, 46, 134, 36, 35, 88, 85, 134],
  cabin: [92, 93, 86, 154, 158, 163, 63, 61, 69, 57, 51, 153],
  MGD: [55, 50, 58, 26, 99, 91, 26, 46, 58, 119, 98, 94],
}
export function checkFrame(place, grid) {
  const expected = frames[place]
  if (!expected || grid.length !== expected.length || !grid.every(Number.isFinite))
    throw Error('Invalid frame')
  const error = grid.reduce((sum, x, i) => sum + Math.abs(x - expected[i]), 0) / grid.length
  if (error > 27 || Math.max(...grid) - Math.min(...grid) < 32)
    throw Error(`Rendering regression at ${place}, mean error ${error.toFixed(1)}, tiles ${grid}`)
}
