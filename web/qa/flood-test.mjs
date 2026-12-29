import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Group } from 'three'
import { bowApertures } from '../src/bowPorts.js'
import { lidTravel, BatteryWater, discharge } from '../src/batteryWater.js'
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const J = read('../public/ship/ship.json')
function setup() {
  const sim = { ports: 1, t: 0, loading: read('../src/materials/load.json'), ship: { root: new Group() } }
  const water = new BatteryWater({ ...J, lids: J.lids.concat(bowApertures()) }, (_, y) => y)
  function run(seconds, sea, dt = 1 / 24) {
    sim.ship.root.updateMatrixWorld()
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      sim.t += dt
      water.step(dt, sim, sea)
    }
    const accounted = water.onDeck + water.bilge + water.drained + water.pumped
    assert(Math.abs(water.entered - accounted) < 1e-8)
    assert(water.ports.every((p) => p.volume >= 0))
  }
  return { sim, water, run }
}
test('Dry sills, closed lids and pause never admit water', () => {
  const { sim, water, run } = setup()
  assert.equal(water.ports.length, 90)
  run(1, () => 0)
  sim.ports = 0
  run(1, () => 9)
  sim.ports = 1
  assert.equal(
    water.step(0, sim, () => 9),
    false
  )
  assert.equal(water.entered, 0)
  assert(discharge(1, 1, 2, 1) > discharge(1, 1, 2, 0.3))
  assert.equal(discharge(1, 1, -1, 1), 0)
})
test('One-sided breaker loads the low battery then drains and dries', () => {
  const { water, run, sim } = setup()
  run(1, (_, z) => (z > 0 ? 2 : 0))
  assert(water.entered > 0 && water.list > 0 && water.sink > 0)
  assert(water.ports.every((p) => !p.flow || (p.side === 1 && p.tier === 0 && !p.drain)))
  const input = water.entered
  sim.ports = 0
  run(5, () => 0)
  assert.equal(water.entered, input)
  assert(water.drained > 0 && water.pumped > 0 && water.onDeck < input)
  run(220, () => 0)
  assert(water.onDeck < 0.001 && water.ports.every((p) => p.wet < 0.01))
})
test('Crew secure the battery, then allow reopening', () => {
  const { water, run, sim } = setup()
  run(1, () => 2)
  assert(water.secure(1))
  for (let frame = 0; frame < 36; frame++) {
    sim.ports = lidTravel(sim.ports, 0, 1 / 24)
    run(1 / 24, () => 2)
    assert(!water.secure(0))
  }
  assert.equal(sim.ports, 0)
  assert(!water.secure(1))
})
test('Heel exposes only the lowered side and high heads bound the motion response', () => {
  const { sim, water, run } = setup()
  sim.ship.root.rotation.x = 0.19
  run(1, () => 0.25, 1 / 60)
  assert(water.list > 0 && water.ports.every((p) => !p.flow || p.z > 0))
  run(6, () => 9)
  assert(water.ports.every((p) => p.wet > 0))
  assert(water.sink <= 0.45 && Math.abs(water.list) <= 0.09)
})
test('A breaker at the unarmed bow port wets one bay per pair of shutters', () => {
  const { sim, water, run } = setup()
  const wave = (x, z) => (x > 24 && z > 0 ? 4.82 : 0)
  sim.ports = 0
  run(1, wave)
  assert.equal(water.entered, 0)
  sim.ports = 1
  run(1 / 24, wave)
  const wet = water.ports.filter((p) => p.flow)
  assert.equal(wet.length, 1)
  assert.equal(wet[0].tier, 1)
  assert(Math.abs(water.entered * 24 - discharge(0.818, 0.706, 4.82 - (4.848 - 0.353), 1)) < 1e-6)
})
