import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'

// The portable bake removes the eased edges of small boards. It once left a
// shared diagonal normal on the corners, so flat boards shaded like cushions,
// and sank corners of the 12 mm shutter boards behind their black backing.
const data = gunzipSync(readFileSync(new URL('../src/materials/walkship.bin', import.meta.url)))
const size = data.readUInt32LE(0)
const { parts, kinds } = JSON.parse(data.subarray(4, 4 + size))

function* batches() {
  let offset = 4 + ((size + 3) & ~3)
  for (const [name, n, count, far] of parts) {
    offset += 2 * (n % 2)
    const xyz = offset,
      normal = xyz + n * 6,
      color = normal + n * 4,
      index = xyz + n * 18,
      wide = n > 65535 ? 4 : 2
    offset = index + (((count + far) * wide + 3) & ~3)
    const id = (i) => (wide === 4 ? data.readUInt32LE(index + i * 4) : data.readUInt16LE(index + i * 2))
    yield {
      name,
      count,
      corner(i) {
        const j = id(i)
        return {
          p: [0, 1, 2].map((a) => data.readInt16LE(xyz + j * 6 + a * 2) / 450),
          n: [0, 1, 2].map((a) => data.readInt8(normal + j * 4 + a) / 127),
          kind: kinds[data.readInt8(normal + j * 4 + 3)],
          rgb: [0, 1, 2].map((a) => data[color + j * 4 + a]),
        }
      },
    }
  }
}

function plane([a, b, c]) {
  const u = b.p.map((x, i) => x - a.p[i]),
    v = c.p.map((x, i) => x - a.p[i])
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const length = Math.hypot(...n)
  return { area: length / 2, n: n.map((x) => x / length) }
}
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0)

test('flat timber and ironwork keep flat shading in the portable bake', () => {
  const rigid = new Set(['paint', 'wood', 'metal', 'gold', 'deck'])
  let area = 0,
    puffed = 0
  for (const { count, corner } of batches()) {
    for (let i = 0; i < count; i += 3) {
      const face = [corner(i), corner(i + 1), corner(i + 2)]
      if (!rigid.has(face[0].kind)) continue
      const flat = plane(face)
      if (!(flat.area > 0.001)) continue
      area += flat.area
      if (face.some((c) => Math.abs(dot(c.n, flat.n)) < 0.75)) puffed += flat.area
    }
  }
  assert(area > 10000, 'Decoded ' + area)
  assert(puffed / area < 0.002, `${puffed.toFixed(1)} of ${area.toFixed(0)} square metres`)
})

test('red boards cover the bow shutters without sinking into the backing', () => {
  const { count, corner } = [...batches()].find((b) => b.name === 'lid/3')
  let red = 0
  for (let i = 0; i < count; i += 3) {
    const face = [corner(i), corner(i + 1), corner(i + 2)]
    const flat = plane(face)
    if (face[0].rgb[0] < 60 || flat.area < 0.01 || flat.n[0] > -0.9) continue
    assert(
      face.every((c) => c.p[0] < -0.0945),
      'Board corner behind the backing ' + JSON.stringify(face.map((c) => c.p))
    )
    assert(face.every((c) => dot(c.n, flat.n) > 0.95))
    red += flat.area
  }
  // Two boards, each 217 by 730 mm less the eased edge.
  assert(red > 0.29 && red < 0.32, 'Red area ' + red)
})
