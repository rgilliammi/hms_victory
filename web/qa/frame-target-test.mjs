import { test } from 'node:test'
import assert from 'node:assert/strict'
import { target } from './frame-target.mjs'
test('100 FPS is exclusive, 95 percent inclusive, stalls and GPU drain count', () => {
  assert.equal(target(Array(100).fill(10), 1000).pass, false)
  const fast = Array(99).fill(8)
  assert.equal(target([...fast, 41], 833).pass, true)
  assert.equal(target([...fast, 42], 834).pass, false)
  assert.equal(target([...fast, 8], 1000).pass, false)
  assert.equal(target([...Array(190).fill(9), 90], 1800).pass, true)
  assert.throws(() => target([0, 1], 1))
})
