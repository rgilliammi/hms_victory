import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { packTransport } from '../src/probeLayout.js'
import { finishes, stock } from '../src/finishes.js'

test('every ship finish has bounded scattering parameters', () => {
  for (const name of Object.values(stock)) assert.ok(finishes[name])
  for (const [rough, contrast, relief, gain] of Object.values(finishes)) {
    assert.ok(rough > 0 && rough <= 1 && contrast >= 0 && contrast <= 1)
    assert.ok(relief > 0 && relief <= 2 && gain >= 0 && gain <= 3)
  }
})

test('diffuse, sharp and blurred transport include daylight and lamp responses', () => {
  const packed = readFileSync(new URL('../src/materials/transport.bin', import.meta.url))
  const bytes = gunzipSync(packed)
  const start = 128 * 32 * 80 * 4
  const band = 448 * 4096
  assert.equal(bytes.length, start + band * 2)
  const levels = [bytes.subarray(0, start), bytes.subarray(start, start + band), bytes.subarray(start + band)]
  const variation = levels.map((level) => {
    let variation = 0,
      lamp = 0
    for (let i = 4; i < level.length; i += 4) {
      lamp += level[i + 3]
      variation += Math.abs(level[i] - level[i - 4])
    }
    assert.ok(lamp > 0 && variation > 0)
    return variation
  })
  assert.ok(variation[2] < variation[1])
})

test('each of 448 room probes in both bands survives desktop packing across the mid-deck split', () => {
  const atlas = new Uint8Array(896 * 4096)
  for (let i = 0; i < 896; i++) {
    const row = Math.floor(i / 224)
    const offset = ((i % 224) * 128 + row * 32) * 32 * 4
    atlas.fill(i % 251, offset, offset + 4096)
  }
  const data = packTransport(new Uint8Array(320 * 80 * 100 * 4).fill(21), {
    bounceGrid: { image: { data: new Uint8Array(128 * 32 * 80 * 4).fill(29) } },
    rooms: { image: { data: atlas } },
  })
  const sample = (x, y, z) => data[4 * (x + 320 * (y + 80 * z))]
  assert.equal(sample(319, 79, 99), 21)
  assert.equal(sample(127, 31, 179), 29)
  for (let i = 0; i < 896; i++) {
    const tile = i >> 2
    const x = 128 + 32 * (tile % 6),
      y = 32 * (Math.floor(tile / 6) % 2),
      z = 100 + 4 * Math.floor(tile / 12) + (i % 4)
    assert.equal(sample(x, y, z), i % 251)
    assert.equal(sample(x + 31, y + 31, z), i % 251)
  }
})
