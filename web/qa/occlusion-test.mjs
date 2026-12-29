import assert from 'node:assert/strict'
import test from 'node:test'
import { observeOcclusion } from '../src/sectors.js'

test('A queued GPU result cannot hide a ship section after turning the camera', () => {
  const cell = { proxy: {}, score: 0 }
  const context = { camera: {} }
  const data = { occluded: new WeakSet([cell.proxy]) }
  const renderer = {
    _currentRenderContext: context,
    backend: {
      getOcclusionData(c) {
        assert.equal(c, context)
        return data
      },
    },
    isOccluded: (o) => data.occluded.has(o),
  }
  function sample(fresh = false, visible = false) {
    if (fresh) data.occluded = new WeakSet(visible ? [] : [cell.proxy])
    observeOcclusion(cell, renderer)
    return cell.score
  }

  // A fit camera renders 26 times in one task. All read the last pose.
  for (let i = 0; i < 26; i++) assert.equal(sample(), 0)
  for (let i = 1; i <= 4; i++) {
    assert.equal(sample(true), i)
    assert.equal(sample(), i)
  }
  assert.equal(sample(true, true), 0)
  for (let i = 1; i <= 4; i++) assert.equal(sample(true), i)
  for (let i = 0; i < 4; i++) sample()
  assert.equal(cell.score, 0)

  for (let i = 1; i <= 4; i++) assert.equal(sample(true), i)
  context.camera = {}
  assert.equal(sample(true), 0)
  assert.equal(sample(true), 1)
  cell.generation = null
  assert.equal(sample(true), 0)
  assert.equal(sample(true), 1)
  renderer.backend = {}
  assert.equal(sample(), 0)
  renderer._currentRenderContext = null
  assert.equal(sample(), 0)
})
