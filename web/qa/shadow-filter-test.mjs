import { test } from 'node:test'
import assert from 'node:assert/strict'
import { telemetry } from '../src/budget.js'

test('native skips supersampling and switching back restores High and Auto', (t) => {
  const globals = {
    innerWidth: 3840,
    innerHeight: 2160,
    devicePixelRatio: 1,
    document: { body: { classList: { contains: () => false } } },
  }
  for (const [name, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete globalThis[name]
    })
  }
  let ratio,
    width,
    height,
    changes = 0
  const domElement = {}
  const meter = telemetry(
    {
      backend: { device: { limits: { maxTextureDimension2D: 16384 } } },
      domElement,
      getSize: (target) => target.set(width, height),
      getPixelRatio: () => ratio,
      setDrawingBufferSize: (w, h, r) => {
        changes++
        width = w
        height = h
        domElement.width = Math.floor(w * r)
        domElement.height = Math.floor(h * r)
        ratio = r
      },
    },
    () => meter.fit()
  )
  meter.select(2, false, true)
  assert.equal(ratio, 1)
  meter.select(2, false)
  assert.equal(ratio, 1.18)
  meter.select(2, false, true)
  globalThis.devicePixelRatio = 1.5
  meter.fit()
  assert.equal(ratio, 1.5)
  globalThis.devicePixelRatio = 1
  meter.select(2, true)
  assert.equal(ratio, 1.18)
  assert.equal(meter.m.native, false)
  const before = changes
  meter.select(2, false)
  meter.fit()
  assert.equal(changes, before)
  domElement.width = 1440
  meter.fit()
  assert.equal(changes, before + 1)
  assert.equal(domElement.width, Math.floor(3840 * 1.18))
  globalThis.innerHeight = 1670
  meter.fit()
  assert.equal(changes, before + 2)
  assert.equal(domElement.height, Math.floor(1670 * 1.18))
})

// On either axis, a comparison sampler interpolates two binary depth
// comparisons. Exhaust the neighbourhoods and sub-texel offsets. Since the
// filter is separable, matching each axis also matches the 2D kernel.
test('paired comparisons reproduce the narrow interior shadow tent', () => {
  for (const width of [0, 0.1, 0.38, 0.5]) {
    for (let mask = 0; mask < 8; mask++) {
      const sample = (x) => {
        const i = Math.floor(x),
          t = x - i
        return ((mask >> (i + 1)) & 1) * (1 - t) + ((mask >> (i + 2)) & 1) * t
      }
      for (let j = -512; j <= 512; j++) {
        const x = j / 1024
        const old = (sample(x - width) + sample(x) * 2 + sample(x + width)) / 4
        const r = (Math.min(Math.abs(x), width) + width) * 0.5
        const paired = (sample(x - r) + sample(x + r)) / 2
        assert.ok(Math.abs(old - paired) < 1e-12)
      }
    }
  }
})
