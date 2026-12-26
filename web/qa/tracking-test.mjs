// No headset or browser required. Exercise raw joint input and miniature transforms.
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { tracking, miniature } from '../src/tracking.js'
const scene = new Group(),
  tracker = tracking(scene),
  table = new Group()
const model = miniature(table)
table.position.set(0.1, -0.2, -1.4)
const keel = table.position.clone()
model.scale(0.01)
let gap = 0.018,
  span = 0.2,
  angle = 0
const sources = [-1, 1].map((side) => ({
  handedness: side < 0 ? 'left' : 'right',
  hand: { get: (name) => ({ side, name }) },
}))
const frame = {
  session: { inputSources: sources },
  getJointPose({ name, side }) {
    const point = new Vector3((side * span) / 2, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), angle)
    if (name === 'thumb-tip') point.y += gap
    return { transform: { position: point } }
  },
}
const read = (t) => {
  const hands = tracker.sample(frame, {})
  model.update(t, frame.session.inputSources, hands)
  assert(table.position.equals(keel))
  return hands
}
assert(read(1).every((h) => h.pressed))
gap = 0.028
span = 0.4
angle = 0.48
assert(read(17).every((h) => h.down && !h.pressed))
assert(Math.abs(table.scale.x - 0.02) < 1e-6)
assert(Math.abs(table.rotation.y - 0.48) < 1e-6)
gap = 0.05
assert(read(33).every((h) => !h.down))
frame.session.inputSources = []
read(49)
assert(!scene.children[0].visible)
frame.session.inputSources = [{ gamepad: { axes: [0, 0, 1, -1] } }]
read(65)
assert(table.rotation.y < 0.48 && table.scale.x > 0.02)
for (let n = 0; n < 200; n++) read(81 + n * 16)
assert.equal(table.scale.x, 0.033)
model.scale(0)
assert.equal(table.scale.x, 0.0025)
tracker.reset()
model.reset()
console.log('Pinch hysteresis, scale, yaw, fixed keel, tracking loss and controller bounds passed')
