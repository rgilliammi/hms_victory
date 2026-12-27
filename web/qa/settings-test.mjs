import assert from 'node:assert/strict'
import { modes, selectMode, photoSize, presets, photos } from '../src/settings.js'

const desktop = { gpu: {}, userAgent: 'Chrome', platform: 'Win32' }
assert.equal(selectMode('', desktop), 'standard')
for (const platform of ['MacIntel', 'Linux x86_64', 'Win32']) {
  assert.equal(selectMode('', { ...desktop, platform }), 'standard')
  assert.equal(selectMode('', { ...desktop, platform, gpu: undefined }), 'aboard')
}
for (const userAgent of ['Android', 'iPhone', 'iPad', 'Quest'])
  assert.equal(selectMode('', { ...desktop, userAgent }), 'aboard')
assert.equal(selectMode('', {}), 'aboard')
assert.equal(selectMode('?render=mobile', desktop), 'aboard')
assert.equal(selectMode('?render=constructor', desktop), 'standard')
assert.equal(selectMode('', { ...desktop, platform: 'MacIntel', maxTouchPoints: 5 }), 'aboard')
for (const key of Object.keys(modes)) assert.equal(selectMode('?render=' + key, {}), key)
assert(modes.squall.temporal && modes.squall.reflect && modes.squall.storm)
assert.equal(presets.fair.wind, 13)
assert.equal(presets.squall.wind, 19)
const raking = presets.raking
const bearing = 13 + (180 * (raking.time / 60 - 6.35)) / 11.2 + raking.sunOffset
assert(Math.sin((bearing * Math.PI) / 180) < -0.9)
assert.equal(raking.wind, presets.fair.wind)
assert.equal(raking.swell, presets.fair.swell)
for (const { edges } of Object.values(photos)) {
  for (const edge of edges) {
    for (const [w, h] of [
      [390, 844],
      [1280, 720],
      [1, 1],
      [844, 390],
      [0, 0],
    ]) {
      const [x, y] = photoSize(w, h, edge, 2048)
      assert(x > 0 && y > 0 && x * y <= 8294400 && Math.max(x, y) <= Math.min(edge, 2048))
      assert.equal(x < y, w < h)
    }
  }
}
assert.deepEqual(photoSize(1920, 1080, 3840, 4096), [3840, 2160])
console.log('Renderer selection, weather presets and photo bounds passed')
