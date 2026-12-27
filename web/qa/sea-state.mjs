// Sea state from the spectrum bins. Run from web with `node qa/sea-state.mjs`.
// Prints significant height, mean-square slope and the energy peak for a
// range of winds beside the Beaufort targets in docs/sea-plan.md.
import { fileURLToPath } from 'node:url'
import { N, LS, h0A, kA, spec, spectrum } from '../src/spectrum.js'

// Wind in m/s at the top of each force, probable height in metres, whitecap
// fraction and Cox-Munk mean-square slope at the midpoint of the force.
export const beaufort = [
  [1, 1.5, 0.1, 0, 0.008],
  [2, 3.3, 0.2, 0.0001, 0.016],
  [3, 5.4, 0.6, 0.0006, 0.026],
  [4, 7.9, 1, 0.0025, 0.037],
  [5, 10.7, 2, 0.008, 0.051],
  [6, 13.8, 3, 0.02, 0.066],
  [7, 17.1, 4, 0.044, 0.082],
  [8, 20.7, 5.5, 0.09, 0.1],
  [9, 24.4, 7, 0.16, 0.119],
]
export function target(metresPerSecond) {
  const row = beaufort.find((r) => metresPerSecond <= r[1]) ?? beaufort.at(-1)
  return { force: row[0], height: row[2], whitecaps: row[3], slope: row[4] }
}

// Both members of each conjugate pair are stored, so twice the sum over bins
// is the variance of the surface. Slopes exclude the choppy displacement.
export function seaState(knots, swell = 0, dir = 0) {
  Object.assign(spec, { U: knots * 0.5144, swell, dir })
  spectrum()
  return { knots, wind: knots * 0.5144, swell, ...seaState.measure() }
}
// Measure whatever sea the spectrum module currently holds.
seaState.measure = () => {
  const bands = [0, 0, 0]
  let variance = 0,
    slope = 0,
    peak = 0,
    peakK = 0
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < N * N; i++) {
      const q = (c * N * N + i) * 4,
        e = 2 * (h0A[q] ** 2 + h0A[q + 1] ** 2),
        k = Math.hypot(kA[q], kA[q + 1])
      variance += e
      bands[c] += e
      slope += e * k * k
      if (e > peak) {
        peak = e
        peakK = k
      }
    }
  return {
    variance,
    height: 4 * Math.sqrt(variance),
    slope,
    peakLength: peakK ? (2 * Math.PI) / peakK : 0,
    bands: bands.map((b) => b / (variance || 1)),
    patches: LS,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = []
  for (const [knots, swell] of [
    [4, 0],
    [8, 0],
    [13, 0],
    [13, 1],
    [19, 0],
    [19, 0.68],
    [25, 0],
    [31, 0],
    [31, 2.4],
    [38, 0],
    [38, 2.65],
  ]) {
    const s = seaState(knots, swell),
      t = target(s.wind)
    rows.push({
      knots,
      'm/s': +s.wind.toFixed(1),
      swell,
      force: t.force,
      'Hs m': +s.height.toFixed(2),
      'target Hs': t.height,
      'resolved slope': +s.slope.toFixed(4),
      'target slope': t.slope,
      'peak m': +s.peakLength.toFixed(0),
      'bands %': s.bands.map((b) => Math.round(b * 100)).join('/'),
    })
  }
  console.table(rows)
}
