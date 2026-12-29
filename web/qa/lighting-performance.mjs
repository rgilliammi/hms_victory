// Pair the original and current animated runs. A still or a short rAF counter
// cannot establish an FPS difference. Include queued GPU work in each total.
import assert from 'node:assert/strict'

export const focus = [
  'Skylight_vault',
  'Skylight_avast',
  'ChartLight_crosslight',
  'ChartLight_meridian',
  'GunStudy_coil',
  'GunStudy_falls',
  'Battery_mess',
  'Copper_coppers',
  'Riding_cable',
  'Below_lights',
  'Below_tools',
  'Shingle_dunnage',
  'SickBerth_daycot',
  'Forecastle_carriage',
]

function near(a, b, eps = 1e-5) {
  if (Array.isArray(a)) {
    assert.equal(b.length, a.length)
    a.forEach((v, i) => near(v, b[i], eps))
  } else assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < eps, a + ' vs ' + b)
}
const sum = (data) => data.reduce((a, b) => a + b, 0)
function quantile(data, q) {
  const a = data.slice().sort((a, b) => a - b)
  return a.length ? a[Math.round((a.length - 1) * q)] : null
}
export function timing(rows) {
  assert.ok(rows.length)
  const frames = rows.flatMap((r) => r.frames)
  const total = sum(rows.map((r) => r.total))
  const samples = rows.flatMap((r) => r.gpuSamples)
  const passes = Array.from(new Set(rows.map((r) => r.pass)), (p) => {
    const trial = rows.filter((r) => r.pass === p)
    return (sum(trial.map((r) => r.frames.length)) * 1000) / sum(trial.map((r) => r.total))
  })
  return {
    n: frames.length,
    total,
    fps: (frames.length * 1000) / total,
    ms: total / frames.length,
    submit95: quantile(frames, 0.95),
    gpu: quantile(samples, 0.5),
    gpu95: quantile(samples, 0.95),
    passes,
  }
}

function rawTrial(json, folder, group, rec) {
  const key = (group.passes > 1 ? 'p' + rec.pass + '_' : '') + rec.name
  const trial = json(folder, key + '.json')
  const { frames, cpuSamples, gpuSamples, ...copy } = trial
  assert.deepEqual(copy, rec, folder + '/' + key)
  assert.equal(frames.length, group.count)
  assert.equal(cpuSamples.length, group.count)
  assert.equal(gpuSamples.length, rec.gpu?.n ?? 0)
  assert.ok(rec.motion.triangles > 0 && rec.motion.calls > 0 && rec.motion.ports === 1)
  assert.equal(rec.measured.quality, 2)
  assert.equal(rec.measured.ports, 1)
  for (const k of ['positionError', 'axisError', 'fovError']) near(rec.measured[k], 0)
  near(rec.motion.t1 - rec.motion.t0, group.count / 60)
  near(rec.motion.t0 - rec.state.elapsed, rec.warm / 60)
  near(sum(frames) + rec.motion.tail, rec.total)
  assert.ok(rec.motion.tail >= 0 && frames.every((x) => x >= 0 && Number.isFinite(x)))
  near((1000 * frames.length) / rec.total, rec.fps)
  near(quantile(frames, 0.95), rec.ms.p95)
  if (gpuSamples.length) near(quantile(gpuSamples, 0.5), rec.gpu.median)
  assert.deepEqual(rec.state.buffer, group.device.buffer)
  assert.deepEqual(rec.motion.draw, group.device.buffer)
  return trial
}

export function performanceBook(
  json,
  beforeShaders,
  afterShaders,
  names,
  sites,
  suffix = '',
  repeat = false
) {
  const reports = {}
  for (const [id, keys, width, count, passes] of [
    ['1080', names.filter((n) => focus.includes(n)), 1920, 180, 3],
    ...(repeat ? [['Repeat', names.filter((n) => focus.includes(n)), 1920, 180, 3]] : []),
    ['UHD', names.filter((n) => focus.includes(n)), 3840, 152, 3],
    ['All', names, 1920, 120, 1],
    ['Wide', names, 3840, 120, 1],
    ['SurfaceFPS', sites, 3840, 150, 1],
  ]) {
    const folders = ['Before' + (id === 'Repeat' ? '1080' : id), 'After' + id + suffix]
    const [old, cur] = folders.map((f) => json(f, 'report.json'))
    assert.deepEqual(old.shaders, beforeShaders)
    assert.deepEqual(cur.shaders, afterShaders)
    assert.notDeepEqual(old.shaders, cur.shaders)
    for (const k of [
      'device',
      'viewport',
      'chrome',
      'mode',
      'watch',
      'lenses',
      'dt',
      'count',
      'depth',
      'passes',
      'args',
    ])
      assert.deepEqual(old[k], cur[k], id + ' ' + k)
    assert.deepEqual(cur.lenses, keys)
    assert.equal(cur.mode, 'standard')
    assert.equal(cur.watch, false)
    assert.equal(cur.device.quality, 2)
    assert.equal(cur.device.auto, false)
    assert.equal(cur.device.msaa, 4)
    assert.equal(cur.viewport.width, width)
    assert.equal(cur.viewport.height, (width * 9) / 16)
    assert.equal(cur.count, count)
    assert.equal(cur.passes, passes)
    assert.equal(cur.depth, 3)
    assert.ok(cur.args.includes('--disable-frame-rate-limit'))
    assert.ok(cur.args.includes('--disable-gpu-vsync'))
    near(cur.dt, 1 / 60)
    assert.equal(cur.results.length, keys.length * passes)
    assert.equal(old.results.length, cur.results.length)
    if (passes === 3) assert.equal(keys.length, 14)
    const prior = [],
      latest = []
    for (const [i, b] of cur.results.entries()) {
      const a = old.results[i]
      const pass = Math.floor(i / keys.length)
      const pos = i % keys.length
      assert.equal(a.name, keys[pass % 2 ? keys.length - pos - 1 : pos])
      assert.equal(a.pass, pass)
      assert.equal(a.warm, i ? 36 : 90)
      for (const k of ['name', 'pass', 'warm']) assert.equal(a[k], b[k])
      assert.deepEqual(a.state.weather, b.state.weather)
      for (const k of ['local', 'sun']) near(a.measured[k], b.measured[k])
      for (const k of ['world', 'elapsed', 'fov']) near(a.state[k], b.state[k])
      for (const k of ['t0', 't1', 'final', 'camera']) near(a.motion[k], b.motion[k])
      prior.push(rawTrial(json, folders[0], old, a))
      latest.push(rawTrial(json, folders[1], cur, b))
    }
    const pair = (name) => {
      const [before, after] = [prior, latest].map((data) =>
        timing(name ? data.filter((t) => t.name === name) : data)
      )
      return {
        before,
        after,
        delta: after.fps - before.fps,
        percent: (after.fps / before.fps - 1) * 100,
        ms: after.ms - before.ms,
      }
    }
    reports[id] = {
      folders,
      passes,
      count,
      width,
      buffer: cur.device.buffer,
      chrome: cur.chrome,
      total: pair(),
      views: Object.fromEntries(keys.map((key) => [key, pair(key)])),
    }
  }
  return reports
}
