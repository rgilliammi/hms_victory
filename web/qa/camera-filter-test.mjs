import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cameraFilter } from './camera-filter.mjs'

test('capture selectors support documented lists and reject expressions', () => {
  const keys = ['beam', 'MGD_peak', 'MGD_low', 'other_beam']
  const chosen = (pattern) => keys.filter(cameraFilter(pattern).test)
  for (const all of ['', '.', '.*']) assert.deepEqual(chosen(all), keys)
  assert.deepEqual(chosen('^(beam|MGD_peak)$'), keys.slice(0, 2))
  assert.deepEqual(chosen('^MGD_'), keys.slice(1, 3))
  assert.deepEqual(chosen('beam$'), ['beam', 'other_beam'])
  assert.deepEqual(chosen('peak|low'), keys.slice(1, 3))
  for (const bad of ['.*beam', '(a+)+', '^$', 'a||b']) assert.throws(() => chosen(bad))
})
