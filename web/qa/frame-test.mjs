import assert from 'node:assert/strict'
import { checkFrame } from './frame.mjs'
const deck = [120, 155, 156, 170, 175, 89, 160, 157, 108, 175, 50, 60]
checkFrame('QD', deck)
assert.throws(() => checkFrame('MGD', deck), /regression/)
for (const level of [0, 100, 255])
  assert.throws(() => checkFrame('cabin', Array(12).fill(level)), /regression/)
assert.throws(() => checkFrame('QD', [NaN]), /Invalid/)
