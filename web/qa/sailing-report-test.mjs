import assert from 'node:assert/strict'
import test from 'node:test'
import { compareSails } from './sailing-report.mjs'

function trip(control = false) {
  const leg = (ms, map) => ({ view: 'beam', times: [508, ...Array(35).fill(16), ms, ms], map })
  return {
    agent: 'Firefox',
    mode: '?render=standard',
    coldHold: control ? undefined : { instances: 0, loaded: false, casksLoaded: false, stonesLoaded: false },
    buffer: [2265, 1274],
    ready: 340,
    first: 470,
    resources: [['ship', 12, 163, 12000]],
    baseline: control ? { commit: 'abcd1234', compatibility: { water: 'fixed' } } : null,
    runs: [leg(10), leg(20, { pose: [1, 2, 3], source: { deck: 'UGD' } }), leg(30, { exterior: true })],
  }
}
test('moving trials preserve the repeated broadside and separate first visits', () => {
  const a = trip(true),
    b = trip()
  const { before, after } = compareSails([a, b])
  assert.equal(before.all.frames, 6)
  assert.equal(before.all.fps, 50)
  assert.equal(before.all.over25, 2)
  assert.equal(before.firstPerson.fps, 50)
  assert.equal(before.exterior.p95, 30)
  assert.equal(before.all.entryWorst, 508)
  assert.equal(before.cameras[0].fps, 100)
  assert.equal(before.cameras[2].kind, 'exterior')
  assert.deepEqual(before, after)
})
test('desktop startup rejects eager cargo even when the exterior still looks empty', () => {
  const current = trip()
  const empty = current.coldHold
  for (const state of [
    undefined,
    {},
    { ...empty, instances: 1 },
    { ...empty, loaded: true },
    { ...empty, casksLoaded: true },
    { ...empty, stonesLoaded: true },
  ]) {
    current.coldHold = state
    assert.throws(() => compareSails([trip(true), current]), /warm hold/)
  }
  const old = trip(true)
  old.mode = '?render=aboard'
  current.mode = '?render=aboard'
  delete current.coldHold
  assert.doesNotThrow(() => compareSails([old, current]))
})
test('startup-only trials cannot invent frame rates', () => {
  const trials = [trip(), trip(true)]
  for (const t of trials) t.runs = []
  const result = compareSails(trials)
  assert.equal(result.after.all, null)
  assert.equal(result.before.bytes, 12000)
  assert.equal(result.after.first, 470)
})
test('reject false comparisons on display, camera, instrumentation or compatibility changes', () => {
  for (const edit of [
    (t) => t.buffer[0]++,
    (t) => t.runs[1].map.pose[2]++,
    (t) => t.runs[1].times.pop(),
    (t) => t.runs[2].times.push(-1),
    (t) => {
      t.instrumented = true
    },
    (t) => {
      t.baseline.compatibility = {}
    },
  ]) {
    const t = trip(true)
    edit(t)
    assert.throws(() => compareSails([trip(true), trip(), trip(), t]))
  }
})
