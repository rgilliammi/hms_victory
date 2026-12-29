// The sea wash uses its own 24 kHz loop, independent of the output
// sample rate. Generate the grains without touching the audio device.
export const washRate = 24000
export async function bubbles(yieldWork, random = Math.random) {
  const channels = [new Float32Array(11 * washRate), new Float32Array(11 * washRate)]
  for (const samples of channels) {
    for (let i = 0; i < 5800; i++) {
      if (yieldWork && i % 160 === 0) await yieldWork()
      const start = Math.floor(random() * samples.length)
      const f = 320 + random() ** 2 * 3200,
        rate = (2 * Math.PI * f) / washRate
      const duration = Math.floor(90 + 130000 / f + random() * 220)
      const gain =
        (0.008 + random() ** 3 * 0.105) * (0.75 + 0.25 * Math.sin((6 * Math.PI * start) / samples.length))
      for (let j = 0; j < duration; j++) {
        const t = j / duration
        samples[(start + j) % samples.length] +=
          gain * Math.sin(rate * j * (1 + 0.065 * t)) * Math.min(1, t * 20) * (1 - t) ** 3
      }
    }
  }
  return channels
}
