import assert from 'node:assert/strict'
import test from 'node:test'
import { focus, performanceBook, timing } from './lighting-performance.mjs'

test('elapsed time covers queued GPU work and uneven passes', () => {
  const measured = timing([
    { pass: 0, frames: [5, 7], total: 20, gpuSamples: [10] },
    { pass: 1, frames: [10, 30], total: 60, gpuSamples: [15, 22] },
  ])
  assert.equal(measured.n, 4)
  assert.equal(measured.fps, 50)
  assert.deepEqual(measured.passes, [100, 1000 / 30])
  assert.equal(measured.submit95, 30)
  assert.equal(measured.gpu, 15)
  assert.equal(measured.gpu95, 22)
  assert.equal(timing([{ pass: 0, frames: [1], total: 10, gpuSamples: [] }]).gpu, null)
})

// No renderer, local images or real timings are required for the negative controls.
function run(change = () => {}) {
  const names = [...focus, 'Extra'],
    surface = ['Floor']
  const index = new Map()
  for (const [code, keys, width, count, passes] of [
    ['1080', focus, 1920, 180, 3],
    ['UHD', focus, 3840, 152, 3],
    ['All', names, 1920, 120, 1],
    ['Wide', names, 3840, 120, 1],
    ['SurfaceFPS', surface, 3840, 150, 1],
  ]) {
    for (const source of ['Before', 'After']) {
      const dir = source + code
      const height = (width * 9) / 16,
        buffer = [width, height],
        results = []
      const group = {
        shaders: [source],
        device: { buffer, quality: 2, auto: false, msaa: 4 },
        viewport: { width, height },
        chrome: 'test',
        mode: 'standard',
        watch: false,
        lenses: keys,
        dt: 1 / 60,
        count,
        depth: 3,
        passes,
        args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'],
        results,
      }
      index.set(dir + '/report.json', group)
      for (let pass = 0; pass < passes; pass++) {
        for (const name of pass % 2 ? [...keys].reverse() : keys) {
          const warm = results.length ? 36 : 90
          const interval = source === 'Before' ? 10 : 12
          const t0 = 1 + warm / 60,
            tail = 10,
            total = count * interval + tail
          const rec = {
            name,
            pass,
            warm,
            total,
            fps: (1000 * count) / total,
            ms: { p95: interval },
            measured: {
              quality: 2,
              ports: 1,
              positionError: 0,
              axisError: 0,
              fovError: 0,
              local: [1],
              sun: [0, 1, 0],
            },
            state: { buffer, world: [1, 0], weather: { time: 700 }, elapsed: 1, fov: 65 },
            motion: {
              t0,
              t1: t0 + count / 60,
              tail,
              triangles: 10,
              calls: 2,
              ports: 1,
              draw: buffer,
              final: [0, 1],
              camera: [1, 2],
            },
          }
          const file = (passes > 1 ? 'p' + pass + '_' : '') + name + '.json'
          index.set(dir + '/' + file, {
            ...structuredClone(rec),
            frames: Array(count).fill(interval),
            cpuSamples: Array(count).fill(3),
            gpuSamples: [],
          })
          results.push(rec)
        }
      }
    }
  }
  change(index)
  return performanceBook((...v) => index.get(v.join('/')), ['Before'], ['After'], names, surface)
}

test('matched runs include all passes in the requested order', () => {
  const values = run()
  assert.equal(values.UHD.total.after.n, 14 * 3 * 152)
  assert.equal(values.Wide.total.after.n, 15 * 120)
  assert.equal(values.SurfaceFPS.total.after.n, 150)
  assert.ok(Math.abs(values['1080'].total.ms - 2) < 1e-6)
})
test('reject unmatched lenses, settings, frames and stale captures', () => {
  const at = 'AfterUHD/report.json'
  for (const mutate of [
    (group) => {
      group.results[0].state.world[0] += 0.001
    },
    (group) => {
      group.results[0].state.weather.time++
    },
    (group) => {
      group.results[0].motion.camera[0]++
    },
    (group) => {
      group.results[0].motion.tail = 0
    },
    (group) => {
      group.device.auto = true
    },
    (group) => {
      group.shaders = ['Before']
    },
    (group) => {
      group.results.pop()
    },
    (group) => {
      group.results.reverse()
    },
  ])
    assert.throws(() => run((index) => mutate(index.get(at))), assert.AssertionError)
  assert.throws(
    () =>
      run((index) => {
        index.get('BeforeUHD/p1_' + focus[0] + '.json').frames[0]++
      }),
    assert.AssertionError
  )
})
