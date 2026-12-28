import assert from 'node:assert/strict'
import { timing } from './lighting-performance.mjs'

export function groupDraws(draws) {
  const work = { camera: 0, depthOnly: 0, sun: 0, calls: 0, groups: {} }
  for (const { key, tri, n } of draws) {
    const [projection, mesh, , material] = key.split('/')
    const pass = projection === 'ortho' ? 'sun' : 'camera'
    assert.ok(['ortho', 'persp'].includes(projection))
    assert.ok(Number.isFinite(tri) && tri >= 0)
    const name = pass + ' / ' + mesh.replace(/^Section \d+$/, 'Sections') + ' / ' + material
    work[pass] += tri
    if (pass === 'camera' && ['Depth surfaces', 'Depth shell', 'Depth batch'].includes(mesh))
      work.depthOnly += tri
    work.calls += n
    work.groups[name] = (work.groups[name] ?? 0) + tri
  }
  return work
}

export function compareRuns(load, old, current) {
  const [a, b] = [old, current].map((f) => load(f, 'report.json'))
  for (const key of [
    'device',
    'viewport',
    'lenses',
    'mode',
    'watch',
    'args',
    'count',
    'passes',
    'chrome',
    'dt',
    'depth',
  ])
    assert.deepEqual(a[key], b[key], key)
  assert.equal(b.mode, 'standard')
  assert.equal(!!a.turn, !!b.turn)
  assert.equal(b.device.auto, false)
  assert.equal(b.device.quality, 2)
  assert.equal(b.device.msaa, 4)
  assert.deepEqual(b.device.buffer, [4531, 2548])
  assert.ok(b.count >= 120 && b.passes >= 2)
  assert.equal(b.results.length, b.lenses.length * b.passes)
  assert.equal(a.results.length, b.results.length)
  const runs = [old, current].map((f, index) =>
    (index ? b : a).results.map((r, i) => {
      const ref = a.results[i]
      for (const k of ['name', 'pass', 'warm']) assert.equal(r[k], ref[k])
      for (const k of ['local', 'sun', 'ports']) assert.deepEqual(r.measured[k], ref.measured[k])
      for (const k of ['fov', 'weather', 'world']) assert.deepEqual(r.state[k], ref.state[k])
      for (const k of ['t0', 't1', 'camera', 'draw', 'final']) assert.deepEqual(r.motion[k], ref.motion[k])
      const file = 'p' + r.pass + '_' + r.name
      const raw = load(f, file + '.json')
      const { frames, cpuSamples, gpuSamples, ...metadata } = raw
      assert.deepEqual(metadata, r, file)
      assert.equal(frames.length, b.count)
      assert.equal(cpuSamples.length, b.count)
      assert.ok(gpuSamples.length > 0 && gpuSamples.length === r.gpu.n)
      assert.equal(r.measured.quality, 2)
      assert.deepEqual(r.motion.draw, b.device.buffer)
      assert.equal(r.measured.exterior, ref.measured.exterior)
      if (r.measured.exterior) {
        for (const k of ['from', 'target']) {
          assert.equal(r.measured[k].length, 3)
          assert.deepEqual(r.measured[k], ref.measured[k])
        }
        assert.equal(r.measured.local.length, 16)
        assert.equal(r.motion.ports, 1)
      } else {
        for (const k of ['positionError', 'axisError', 'fovError', 'sunError'])
          assert.ok(Math.abs(r.measured[k]) < 1e-5, k)
      }
      const work = groupDraws(load(f, file + '_draws.json'))
      // A separately sampled frame can differ slightly as GPU occlusion settles.
      assert.ok(
        Math.abs(work.camera + work.sun - r.motion.triangles) < 0.02 * r.motion.triangles,
        'Unaccounted geometry ' + file
      )
      return { ...raw, work }
    })
  )
  function summary(all, key) {
    const rows = key ? all.filter((r) => r.name === key) : all
    const groups = {}
    for (const r of rows)
      for (const [name, count] of Object.entries(r.work.groups))
        groups[name] = (groups[name] ?? 0) + count / rows.length
    const mean = (k) => rows.reduce((s, r) => s + r.work[k], 0) / rows.length
    const camera = mean('camera'),
      sun = mean('sun')
    return {
      ...timing(rows),
      camera,
      sun,
      depthOnly: mean('depthOnly'),
      totalTriangles: camera + sun,
      calls: mean('calls'),
      groups,
      peak: Math.max(...rows.map((r) => r.motion.triangles)),
    }
  }
  return ['', ...b.lenses].map((key) => {
    const [before, after] = runs.map((r) => summary(r, key))
    return { key, before, after }
  })
}

export function flags({ before: a, after: b, pixels: p }) {
  const alerts = []
  if (b.totalTriangles > a.totalTriangles * 1.03) alerts.push('triangle growth')
  if (b.calls > a.calls * 1.05) alerts.push('draw growth')
  if (b.fps < a.fps * 0.95 || b.gpu > a.gpu * 1.05) alerts.push('timing regression')
  if (b.submit95 > a.submit95 * 1.1) alerts.push('frame pacing')
  if (p && (p.worst > 4 || p.mean > 1 || p.changed > 16)) alerts.push('image mismatch')
  return alerts
}
