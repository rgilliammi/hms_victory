import assert from 'node:assert/strict'
import { hatches, buildGrate } from '../src/hatches.js'
import { fitLeaf, leafCenter, leafWidth, frameZ } from '../src/cabinFit.js'
for (const spec of hatches) {
  const [x, , w, d] = spec
  const boxes = []
  const { nx, nz, top } = buildGrate(
    spec,
    (_, y) => y,
    (...box) => boxes.push(box)
  )
  const solid = (a, b) =>
    boxes.some(([cx, , cz, width, , depth]) => Math.abs(a - cx) <= width / 2 && Math.abs(b - cz) <= depth / 2)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = x + w * ((i + 0.5) / nx - 0.5),
        b = d * ((j + 0.5) / nz - 0.5)
      assert(!solid(a, b), 'Blind hatch at ' + x)
      if (i) assert(solid(a - w / (2 * nx), b))
      if (j) assert(solid(a, b - d / (2 * nz)))
    }
  for (const [, y, , , h] of boxes) assert(y + h / 2 <= top + 0.00001)
}
assert(Math.abs(leafCenter + leafWidth / 2 - fitLeaf(-19.7)) < 1e-6)
assert(leafCenter + leafWidth / 2 < -19.6 - 0.45, 'Forward table edge overlaps mizzen')
assert(fitLeaf(-19.952) + 0.052 < leafCenter + leafWidth / 2, 'Front leg must bear on leaf')
assert(Math.abs(frameZ) > 0.45 + 0.41, 'Picture obscured by mizzen')
console.log('Hatch apertures, timber grid and cabin clearances passed')
