// Released viewer 835f632, portable Chrome 390 × 844, baseline weather.
// Actual pixel means across a 3 × 4 grid, verified at all three tiers.
const frames = {
  QD: [157, 156, 127, 137, 156, 130, 143, 154, 88, 167, 90, 62],
  gangway: [172, 151, 91, 140, 60, 56, 126, 48, 40, 90, 106, 70],
  cabin: [103, 94, 84, 135, 132, 130, 86, 86, 85, 49, 50, 50],
  MGD: [101, 99, 99, 97, 106, 102, 68, 73, 77, 106, 95, 85],
}
export function checkFrame(place, grid) {
  const expected = frames[place]
  if (!expected || grid.length !== expected.length || !grid.every(Number.isFinite))
    throw Error('Invalid frame')
  const error = grid.reduce((sum, x, i) => sum + Math.abs(x - expected[i]), 0) / grid.length
  if (
    error > 14 ||
    grid.some((x, i) => Math.abs(x - expected[i]) > 44) ||
    Math.max(...grid) - Math.min(...grid) < 22
  )
    throw Error(`Rendering regression at ${place}, mean error ${error.toFixed(1)}, tiles ${grid}`)
}

// Average the actual raster. A single downscale to 3x4 can sample a
// single pixel of rigging as the colour of the entire tile on some GPUs.
export function readTiles(sample) {
  if (!sample) {
    const { renderer, scene, camera } = window.aboard
    renderer.render(scene, camera)
    const { width, height } = renderer.domElement
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(renderer.domElement, 0, 0)
    sample = ctx.getImageData(0, 0, width, height)
  }
  const { width, height, data } = sample
  if (width < 3 || height < 4 || data.length !== width * height * 4) throw Error('Invalid framebuffer')
  const sums = new Float64Array(12),
    counts = new Uint32Array(12)
  for (let y = 0, i = 0; y < height; y++) {
    const start = 3 * Math.floor((y * 4) / height)
    for (let x = 0; x < width; x++, i += 4) {
      const n = start + Math.floor((x * 3) / width)
      sums[n] += data[i] + 2 * data[i + 1] + data[i + 2]
      counts[n]++
    }
  }
  return Array.from(sums, (value, i) => Math.round(value / (4 * counts[i])))
}
