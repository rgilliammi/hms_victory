import assert from 'node:assert/strict'

// Strictly above 100 FPS. Keep separate frame and wall-time fractions so
// a few long stalls cannot be hidden by a burst of very short submissions.
export function target(frames, total) {
  assert.ok(frames.length && frames.every((ms) => Number.isFinite(ms) && ms > 0))
  const span = frames.reduce((a, b) => a + b, 0)
  assert.ok(Number.isFinite(total) && total >= span - 0.1)
  const good = frames.filter((ms) => ms < 10)
  const fraction = good.length / frames.length
  const time = good.reduce((a, b) => a + b, 0) / span
  const fps = (1000 * frames.length) / total
  const p95 = frames.slice().sort((a, b) => a - b)[Math.ceil(0.95 * frames.length) - 1]
  return { fps, time, fraction, p95, pass: time >= 0.95 && fraction >= 0.95 && fps > 100 }
}
