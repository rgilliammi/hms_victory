// Run from web. Output is JSON so comparisons need no graphics hardware.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { eyeHeight } from '../src/walk.js'
import { Group } from 'three'
import { bowApertures } from '../src/bowPorts.js'
import { deckY } from '../src/deckLevel.js'
import { lidTravel, BatteryWater } from '../src/batteryWater.js'
import { ride } from '../src/hydro.js'
import { height, spectrum, spec } from '../src/spectrum.js'
const load = JSON.parse(readFileSync(new URL('../src/materials/load.json', import.meta.url)))
const { decks, lids } = JSON.parse(readFileSync(new URL('../public/ship/ship.json', import.meta.url)))
const sills = lids.filter((p) => p.t === 'LGD').map((p) => [p.h[0], p.h[2], p.h[1] - p.hh - 0.03])
assert.equal(sills.length, 30)
export function trial(wind, swell, dir, heading, speed, seconds = 60) {
  Object.assign(spec, { U: wind * 0.5144, swell, dir })
  spectrum()
  const c = Math.cos(heading),
    s = Math.sin(heading)
  const h = { height, x: 0, z: 0, t: 0, heave: 0, pitch: 0, roll: 0, u: speed }
  let cost = 0
  if (process.argv.includes('--coupled')) {
    h.ship = { root: new Group() }
    h.loading = load
    h.ports = h.portsWant = 1
    h.flood = new BatteryWater({ lids: lids.concat(bowApertures()), decks }, deckY)
  }
  const dt = 1 / 20
  const m = {
    wind,
    swell,
    dir,
    heading,
    speed,
    maxRoll: 0,
    maxPitch: 0,
    maxHeave: 0,
    eye: 99,
    deck: 99,
    portSill: 99,
    gangway: 99,
    immersed: 0,
  }
  for (let i = 0; i < seconds * 20 + 300; i++) {
    h.t += dt
    h.x += speed * c * dt
    h.z -= speed * s * dt
    ride(h, load, dt, Math.sin(dir + heading) * 0.08 * (wind / 38) ** 2, c, s)
    if (h.flood) {
      const root = h.ship.root
      root.position.set(h.x, load.rootY + h.heave - h.pitch * load.LCF, h.z)
      root.rotation.set(h.roll, heading, load.pitch + h.pitch, 'YZX')
      root.updateMatrixWorld()
      const start = performance.now()
      h.ports = lidTravel(h.ports, h.portsWant, dt)
      h.flood.step(dt, h, height)
      if (h.flood.secure(h.portsWant)) h.portsWant = 0
      cost += performance.now() - start
      const { entered, drained, pumped, bilge, onDeck } = h.flood
      assert(Math.abs(entered - drained - pumped - bilge - onDeck) < 1e-7)
      Object.assign(m, { entered, drained, pumped, bilge, onDeck, lids: h.ports, solverMs: cost / (i + 1) })
    }
    if (i < 300) continue
    m.maxRoll = Math.max(m.maxRoll, (Math.abs(h.roll) * 180) / Math.PI)
    m.maxPitch = Math.max(m.maxPitch, (Math.abs(h.pitch) * 180) / Math.PI)
    m.maxHeave = Math.max(m.maxHeave, Math.abs(h.heave))
    // Same YZX rotation as the rendered hull, including the observer's
    // horizontal offset at heel. The entry platform is raised above MGD.
    const free = (x, z, y) => {
      const up = y * Math.cos(h.roll) - z * Math.sin(h.roll)
      const sw = z * Math.cos(h.roll) + y * Math.sin(h.roll)
      const fore = x * Math.cos(h.pitch) - up * Math.sin(h.pitch)
      const top = h.heave - h.pitch * load.LCF + x * Math.sin(h.pitch) + up * Math.cos(h.pitch)
      return top - height(h.x + fore * c + sw * s, h.z - fore * s + sw * c, h.t)
    }
    for (const side of [-1, 1]) {
      const eye = free(3, 11.4 * side, 3.0625 + eyeHeight)
      if (eye < 0) m.immersed += dt
      m.eye = Math.min(m.eye, eye)
      m.gangway = Math.min(m.gangway, free(3, 11.4 * side, 3.0625))

      for (const x of [-14, 0, 21]) m.deck = Math.min(m.deck, free(x, side * 6, decks.QD))
    }
    for (const [x, z, y] of sills) m.portSill = Math.min(m.portSill, free(x, z, y))
  }
  return m
}
if (process.argv.includes('--matrix')) {
  const rows = []
  for (const [wind, swell] of [
    [12, 0.6],
    [22, 1.3],
    [29, 2.1],
    [38, 2.65],
  ]) {
    for (const heading of [0, Math.PI / 2, Math.PI])
      for (const speed of [0, 3, 6]) rows.push(trial(wind, swell, 0, heading, speed))
  }
  rows.push(trial(38, 2.65, (398 * Math.PI) / 180, 0, 4.6))
  for (const r of rows) {
    assert.ok(Object.values(r).every(Number.isFinite), JSON.stringify(r))
    assert.ok(
      r.deck > 0 && r.immersed === 0 && r.eye > 0 && r.maxRoll < 25 && r.maxPitch < 15,
      JSON.stringify(r)
    )
  }
  console.log(JSON.stringify(rows, (_, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x), 2))
}
