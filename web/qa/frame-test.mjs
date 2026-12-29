import assert from 'node:assert/strict'
import { checkFrame, readTiles } from './frame.mjs'
const deck = [158, 157, 127, 137, 156, 130, 143, 154, 88, 167, 89, 63]
checkFrame('QD', deck)
assert.throws(() => checkFrame('MGD', deck), /regression/)
for (const level of [0, 100, 255])
  assert.throws(() => checkFrame('cabin', Array(12).fill(level)), /regression/)
assert.throws(() => checkFrame('QD', [NaN]), /Invalid/)

const width = 391,
  height = 845
const data = new Uint8ClampedArray(width * height * 4).fill(180)
// A thin dark stay contributes in proportion to the area that it covers,
// even across the centre of a tile on an odd-sized framebuffer.
for (let y = 0; y < height; y++) data.fill(0, 4 * (y * width + 195), 4 * (y * width + 196))
assert.deepEqual(readTiles({ width, height, data }), Array(4).fill([180, 179, 180]).flat())
assert.throws(() => checkFrame('QD', [40, ...deck.slice(1)]), /regression/)
assert.throws(() => checkFrame('cabin', [101, 99, 99, 97, 106, 102, 68, 73, 77, 106, 95, 85]), /regression/)
