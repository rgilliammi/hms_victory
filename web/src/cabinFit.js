// Keep the original aft edge and move the forward end clear of the mizzen.
export const fitLeaf = (x) => (x <= -20.9 ? x : -20.9 + (x + 20.9) * 0.68)
export const leafEnd = fitLeaf(-19.7)
export const leafWidth = leafEnd + 23.3
export const leafCenter = leafEnd - leafWidth / 2
export const frameZ = -2.425

// Roll the cloth over a single closed perimeter. Using the Blender folds
// as a displacement field keeps all four corners and the woven hem joined.
export const diningSurface = 7.0415
export function diningLinen([n, m, points]) {
  const perimeter = []
  const extent = leafWidth / 2 - 0.026,
    half = 0.649
  for (const sign of [1, -1]) {
    for (let j = 0; j < n; j++)
      perimeter.push([sign * extent, sign * half * ((2 * j) / n - 1), sign, 0, j, 0])
    for (let j = 0; j < 12; j++) corner(sign, j / 12, 1)
    for (let j = 0; j < 2 * n; j++)
      perimeter.push([sign * extent * (1 - j / n), sign * half, 0, sign, Math.abs(n - j), 0])
    for (let j = 0; j < 12; j++) corner(sign, j / 12, -1)
  }
  function corner(sign, u, turn) {
    const v = turn > 0 ? u : 1 - u
    const phase = (v * Math.PI) / 2
    perimeter.push([
      sign * turn * extent,
      sign * half,
      sign * turn * Math.cos(phase),
      sign * Math.sin(phase),
      turn > 0 ? n : Math.round(n * v),
      Math.sin(v * Math.PI) ** 2,
    ])
  }
  const count = perimeter.length
  function point(i, j) {
    const [x, z, nx, nz, k, flare] = perimeter[i % count]
    const t = j / m
    const [, fold, drop] = points[j * (n + 1) + k]
    const phase = 31 * x + 24 * z + 0.32 * Math.cos(7 * x + 5 * z)
    const turn = 1 - Math.exp(-t * 24)
    const extra = 0.012 * Math.sin(phase + t) + 0.007 * Math.sin(1.71 * phase + 2 * t)
    const r =
      0.03 +
      0.012 * flare * (1 - t) +
      0.011 * turn +
      0.024 * t +
      1.6 * fold +
      extra * t +
      flare * t * (0.134 + 0.028 * Math.cos(phase * 3))
    return [
      leafCenter + x + r * nx,
      diningSurface + drop * (1 + 0.33 * flare) + 0.009 * t * Math.sin(phase * 0.31),
      z + r * nz,
    ]
  }
  return { point, count, rows: m }
}

// Use the simulated side seam as the common boundary of the canvas cradle.
// End panels have two extra rows to cover the batten above the long sides.
export function cotShell([cols, rows, points], x, y, z) {
  function side(s, i, j) {
    const [along, fold, drop] = points[j * (cols + 1) + i]
    return [x + along, y + 0.183 + drop, z + s * (0.36 + fold)]
  }
  function end(s, u, j) {
    const e = 2 * u - 1,
      i = s < 0 ? 0 : cols
    const w = Math.max(0, j - 2),
      k = Math.min(rows - 1, Math.floor(w))
    const next = side(1, i, k + 1)
    const [a, b, c] = side(1, i, k).map((v, n) => v + (next[n] - v) * (w - k))
    const h = Math.max(0, 2 - j) * 0.0345
    return [a + s * 0.008 * (1 - e * e) * Math.sin((Math.PI * j) / (rows + 2)), b + h, z + (c - z) * e]
  }
  function base(i, v) {
    const [a, b, c] = side(1, i, rows)
    return [a, b - 0.014 * Math.sin(Math.PI * v) * Math.sin((Math.PI * i) / cols), z + (c - z) * (2 * v - 1)]
  }
  return { cols, rows, side, end, base }
}

// Each original cot had three lines per end. The cloth pass builds a
// seven-part bridle on the fitted cot, including both relocated lower cots.
export function originalCotLine(f, i) {
  const dz = Math.abs(f[i + 6] - f[i + 2])
  return (
    Math.abs(f[i + 3] - 0.007) < 0.0001 &&
    Math.abs(Math.abs(f[i + 4] - f[i]) - 0.12) < 0.0001 &&
    Math.abs(f[i + 5] - f[i + 1] - 0.98) < 0.0001 &&
    (dz < 0.0001 || Math.abs(dz - 0.3) < 0.0001)
  )
}
