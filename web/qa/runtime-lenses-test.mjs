import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { lens, stationsFor } from './runtime-lenses.mjs'
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' != ' + b)
const camera = { eye_m: [-13.55, 6.83, -2.47], aim_m: [-6.74, 6.41, -1.4], lens_mm: 29 }

test('Blender 36 mm gate gives the same vertical and horizontal fields as the paused viewer', () => {
  const { fov } = lens(camera)
  close(fov, 38.492063602975115)
  close((29 * Math.tan((fov * Math.PI) / 360) * 16) / 9, 18)
})
test('The camera stays upright in ship space through all four quadrants', () => {
  for (const x of [-3, 0, 3])
    for (const z of [-5, 5])
      for (const y of [-1, 2]) {
        const { pose } = lens({ eye_m: [1, 2, 3], aim_m: [x + 1, y + 2, z + 3], lens_mm: 52 })
        const [a, b, c, yaw, pitch] = pose
        const world = new Matrix4()
          .makeRotationY(yaw - Math.PI / 2)
          .multiply(new Matrix4().makeRotationX(pitch))
          .setPosition(a, b, c)
        const forward = new Vector3(0, 0, -1).transformDirection(world)
        close(forward.distanceTo(new Vector3(x, y, z).normalize()), 0)
        close(new Vector3(1, 0, 0).transformDirection(world).y, 0)
        assert.ok(new Vector3(0, 1, 0).transformDirection(world).y > 0)
        assert.deepEqual(pose.slice(0, 3), [1, 2, 3])
      }
})
test('The opening direction uses the reader pitch and its horizontal tangent', () => {
  const sphere = { eye_m: [0, 1, 0], aim_m: [0, 1, -1], lens_mm: null }
  const { pose, fov } = lens(sphere, -0.19)
  close(pose[3], Math.PI / 2)
  close(pose[4], -0.19)
  close((Math.tan((fov * Math.PI) / 360) * 16) / 9, 0.97)
  assert.throws(() => lens(sphere))
  assert.throws(() => lens({ ...sphere, aim_m: [0, 1.2, -1] }, -0.19))
  assert.throws(() => lens(sphere, Infinity))
})
test('Degenerate and nonfinite lenses cannot become matched comparisons', () => {
  for (const bad of [
    { lens_mm: 0 },
    { lens_mm: Infinity },
    { eye_m: [1, 2] },
    { aim_m: [1, NaN, 1] },
    { aim_m: camera.eye_m },
    { aim_m: [-13.55, 9, -2.47] },
  ])
    assert.throws(() => lens({ ...camera, ...bad }))
})
test('Panoramas and perspective controls share the same stations and starting pitch', () => {
  const entries = stationsFor('cabin', 'upper', 'battery', 'orlop')
  assert.equal(entries.length, 8)
  assert.equal(new Set(entries.map((e) => e[1])).size, 8)
  const small = stationsFor('cabin', 'upper')
  assert.deepEqual(
    small,
    entries.filter(([d]) => d === 'upper' || d === 'cabin')
  )
  assert.equal(entries.find((e) => e[1] === 'train')[3], -0.31)
})
