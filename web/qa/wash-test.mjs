import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareWash } from '../src/audio.js'
import { bubbles, washRate } from '../src/wash.js'

function noise() {
  let state = 1805
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

test('cooperative wash synthesis preserves both channels, grain order and sample rate', async () => {
  const reference = await bubbles(null, noise())
  let yields = 0
  const channels = await bubbles(() => yields++, noise())
  assert.equal(washRate, 24000)
  assert.equal(channels.length, 2)
  assert(yields >= 72)
  assert.deepEqual(channels, reference)
  assert.notDeepEqual(channels[0], channels[1])
  for (const samples of channels) {
    assert.equal(samples.length, 11 * washRate)
    assert(samples.every(Number.isFinite))
    assert(samples.some((v) => Math.abs(v) > 0.05))
  }
})

test('a completed sea wash is delivered once and its worker released', async () => {
  let ended = 0
  const channels = [new Float32Array([0.1]), new Float32Array([0.2])]
  const worker = { terminate: () => ended++ }
  const result = prepareWash(() => worker)
  worker.onmessage({ data: channels })
  assert.equal(await result, channels)
  assert.equal(ended, 1)
})

test('a failed wash worker cannot block the click or leave the sea quiet', async () => {
  let ended = 0
  const worker = { terminate: () => ended++ }
  const result = prepareWash(() => worker)
  worker.onerror({ preventDefault() {} })
  const [left, right] = await result
  assert.equal(left.length, 11 * washRate)
  assert.equal(right.length, left.length)
  assert.equal(ended, 1)
})
