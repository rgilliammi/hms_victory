import assert from 'node:assert/strict'
import { controller, stick } from '../src/gamepad.js'
import { acoustics } from '../src/soundscape.js'
const mix = (changes = {}) =>
  acoustics({ wind: 8, wz: 8, inside: 0, rollRate: 0.02, sea: 1, speed: 2, gust: 1, ...changes }, 3)
assert.equal(mix({ wind: 0, wz: 0 }).wind[0], 0)
assert(mix().wind[0] > 0.08)
assert(mix().wind[0] > 10 * mix({ inside: 1 }).wind[0])
assert(mix({ wind: 15 }).wire[0] > mix().wire[0])
assert(mix().wind[2] < 0 && mix({ right: { x: 0, z: -1 } }).wind[2] > 0)
assert(mix({ listener: { x: 25, y: 5, z: 0 } }).bow[0] > mix().bow[0])
assert.equal(mix({ speed: 0 }).wake[0], 0)
assert.equal(mix({ canvas: 0 }).canvas[0], 0)
assert(mix({ inside: 1, listener: { x: 17, y: 4, z: 0 } }).fire[0] > 0.05)
for (const side of [-1, 1]) {
  const at = (z) => mix({ inside: 1, listener: { x: 3, y: 4.5, z: side * z } })
  assert.equal(at(11.4).wind[0], mix().wind[0])
  assert(at(7).wind[0] > at(5).wind[0] && at(7).wind[0] < at(9).wind[0])
  assert(at(11.4).rush > at(5).rush * 5)
  assert(at(11.4).washPan * side < 0)
}
assert.equal(stick(0.02, 0.01)[0], 0)
assert(Math.hypot(...stick(1, 1)) <= 1)
const poll = controller(),
  pads = [
    { index: 0, mapping: 'standard', connected: true, axes: [0, -1, 0, 0], buttons: [{ pressed: true }] },
  ]
assert.equal(poll(true, pads).action, false)
assert.equal(poll(true, pads).forward, 1)
pads[0].buttons[0].pressed = false
poll(true, pads)
pads[0].buttons[0].pressed = true
assert(poll(true, pads).action)
assert(!poll(true, pads).action)
assert.equal(poll(false, pads).forward, 0)
assert.equal(poll(true, []).forward, 0)
console.log('Mix and controller checks passed')
