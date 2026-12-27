import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trial } from './sea-trials.mjs'
import { height, spec, spectrum } from '../src/spectrum.js'
import { ride } from '../src/hydro.js'
import { readFileSync } from 'node:fs'
const load = JSON.parse(readFileSync(new URL('../src/materials/load.json', import.meta.url)))
test('loaded equilibrium and signs of trim and heel in a planar sea', () => {
  const h = { x: 0, z: 0, u: 0, t: 0, heave: 0, roll: 0, pitch: 0, height: () => 0 }
  ride(h, load, 0.03, 0, 1, 0)
  assert.equal(h.heave, 0)
  h.height = (x, z) => 0.8 + 0.027 * (x - load.LCF) + 0.055 * z
  for (let i = 0; i < 720; i++) ride(h, load, 1 / 30, 0, 1, 0)
  assert.ok(
    Math.abs(h.heave - 0.8) < 0.002 && Math.abs(h.pitch - 0.027) < 0.001 && Math.abs(h.roll + 0.055) < 0.002
  )
})
test('gale energy stays bounded and dominant waves travel downwind', () => {
  Object.assign(spec, { U: 19.55, swell: 2.65, dir: 0 })
  spectrum()
  let along = 0,
    against = 0,
    energy = 0
  for (let i = 0; i < 700; i++) {
    const t = i * 0.33,
      h = height(0, 0, t)
    energy += h * h
    along += (height(8, 0, t + 0.8) - h) ** 2
    against += (height(-8, 0, t + 0.8) - h) ** 2
  }
  assert.ok(along < against && energy / 700 < 3 && energy / 700 > 0.35)
})
test('gangway replay and beam sea retain eye and weather deck clearance', () => {
  for (const h of [trial(38, 2.65, (398 * Math.PI) / 180, 0, 4.6), trial(29, 2.1, 0, Math.PI / 2, 3)]) {
    assert.ok(h.eye > 0.35 && h.deck > 1 && h.immersed === 0, JSON.stringify(h))
    assert.ok(h.maxRoll < 20 && h.maxPitch < 12 && h.maxHeave < 5)
  }
})
