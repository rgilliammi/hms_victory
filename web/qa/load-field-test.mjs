import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estimator, viewAt, validate } from './load-field.mjs'

test('ship headings, behind-eye rejection and shadow reach use the same coordinate system', () => {
  const estimate = estimator([
    [5, 1, 0, 0.5, 0.5, 0.5, 80, 0],
    [-5, 1, 0, 0.5, 0.5, 0.5, 70, 0],
    [-5, 1, 0, 0.5, 0.5, 0.5, 60, 1],
    [0, 1, -6, 0.5, 0.5, 0.5, 20, 0],
  ])
  const eye = [0, 1, 0]
  assert.deepEqual(estimate(viewAt(eye, 0, 0), 65, [-1, 0, 0]), [80, 60])
  assert.deepEqual(estimate(viewAt(eye, 0, 0), 65, [1, 0, 0]), [80, 0])
  assert.deepEqual(estimate(viewAt(eye, Math.PI, 0), 65, [-1, 0, 0]), [70, 60])
  assert.deepEqual(estimate(viewAt(eye, Math.PI / 2, 0), 65, [0, 0, -1]), [20, 0])
})
test('hold out every sibling of the target camera and preserve signed excess work', () => {
  const data = Array.from({ length: 12 }, (_, i) => ({
    family: Math.floor(i / 3),
    camera: 2 * i + 1,
    sun: 3 * i + 5,
    raw: [i, i],
  }))
  const stats = validate(data)
  assert.equal(stats.mae, 0)
  assert.equal(stats.hits, 10)
  const first = data[0].predicted
  data[1].camera += 200
  validate(data)
  assert.equal(data[0].predicted, first)
  assert.equal(data[1].error, 200)
  assert.throws(() => validate(data.slice(0, 3)), /independent/)
})
