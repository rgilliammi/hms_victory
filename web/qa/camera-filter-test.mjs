import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { cameraFilter, mapCameras } from './camera-filter.mjs'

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

test('Recheck cameras carry their own lighting without depending on a gallery', () => {
  const shot = {
    name: 'MGD_peak',
    source: { deck: 'MGD', sun: [1, 0.3, 0] },
    pose: [1, 3, -2, 1.6, 0],
    fov: 65,
  }
  const rows = [shot]
  const route = mapCameras(rows, true)
  assert.deepEqual(
    route.map((r) => r.name),
    ['MGD_peak', 'beam', 'high', 'galleries', 'headwork', 'quarter', 'portrait']
  )
  assert.deepEqual(route.at(-1).source.sun, shot.source.sun)
  assert.deepEqual(
    mapCameras(rows, 'beam').map((r) => r.name),
    ['MGD_peak', 'beam']
  )
  assert.deepEqual(rows, [shot])
  assert.throws(() => mapCameras([]))
  assert.throws(() => mapCameras([shot, shot]))
  for (const patch of [
    { name: 'beam' },
    { name: '../beam' },
    { fov: NaN },
    { pose: [1, 2, 3, 4, Infinity] },
    { pose: [1, 2, 3, 4] },
    { exterior: true },
    { source: { deck: 'MGD', sun: [0, 0, 0] } },
  ])
    assert.throws(() => mapCameras([{ ...shot, ...patch }]))
})

test('the fixed performance route keeps two probes per level and six exterior cameras', () => {
  const rows = JSON.parse(readFileSync(new URL('./sailing-probes.json', import.meta.url), 'utf8'))
  const shots = mapCameras(rows, true)
  assert.equal(shots.length, 20)
  for (const deck of ['POOP', 'QD', 'UGD', 'MGD', 'LGD', 'ORL', 'HOLD']) {
    const points = shots.filter((p) => !p.exterior && p.source.deck === deck)
    assert.deepEqual(
      points.map((p) => p.name),
      [deck + '_cluster', deck + '_outlier']
    )
    assert.notDeepEqual(points[0].pose, points[1].pose)
    for (const p of points) assert.deepEqual(Object.keys(p).sort(), ['fov', 'name', 'pose', 'source'])
  }
  assert.equal(shots.filter((p) => p.exterior).length, 6)
})
