// Assemble the private evidence set from the immutable source records.
// Names and SHA-256 fingerprints come from the capture scripts, not the page.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { replays } from './runtime-lenses.mjs'
import { landmarks } from './landmarks.mjs'
import { surfaceViews } from './surface-views.mjs'
import { performanceBook } from './lighting-performance.mjs'

const sites = {
  fast: 'Recessed heads',
  pairs: 'Fastener pairs',
  ends: 'Staggered butt joints',
  rake: 'Pitch in raking light',
  run: 'The lower battery',
  lane: 'Across the traffic lane',
  bay: 'Planks at a gun bay',
  other: 'Opposite aisle',
  middle: 'Middle deck control',
  upper: 'Upper deck control',
}
const night = {
  lunar: 'Under the moon',
  moonwake: 'Lanterns and stern lights',
  nightsea: 'The night watch',
  belltime: 'At the bell',
  gold: 'Gilding by day',
  daystar: 'Daylight control',
}
function run(name, args, expected = 0) {
  const command = process.platform === 'win32' ? 'python' : 'python3'
  const r = spawnSync(command, ['-B', fileURLToPath(new URL(name, import.meta.url)), ...args], {
    encoding: 'utf8',
    windowsHide: true,
  })
  if (r.error) throw r.error
  assert.equal(r.status, expected, r.stderr.slice(-700) || name)
  return JSON.parse(r.stdout)
}
function near(a, b, eps = 1e-5) {
  if (Array.isArray(a)) {
    assert.equal(a.length, b.length)
    a.forEach((v, i) => near(v, b[i], eps))
  } else assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < eps, a + ' vs ' + b)
}

export function plates(root, suffix = '', library) {
  const json = (...path) => JSON.parse(readFileSync(join(root, ...path), 'utf8').replace(/^\uFEFF/, ''))
  const main = replays(root),
    floor = surfaceViews(main),
    survey = landmarks(main)
  const inputs = new Map()
  const path = (file, hash) => {
    assert.ok(!inputs.has(file), 'Duplicate evidence ' + file)
    const data = readFileSync(join(root, file))
    const digest = createHash('sha256').update(data).digest('hex')
    if (hash !== undefined) assert.equal(digest, hash, file)
    inputs.set(file, digest)
    return '../' + file
  }
  const earlier = json('LiveDesktop', 'report.json')
  const after = 'AfterDesktop' + suffix,
    old = 'LiveDesktop',
    app = json(after, 'report.json')
  const oldFloor = json('BeforeFloor', 'report.json'),
    newFloor = json('AfterFloor' + suffix, 'report.json')
  const settings = new Map()
  function cycles(folder, key, source) {
    if (!settings.has(folder)) settings.set(folder, json(folder, 'settings.json'))
    const cfg = settings.get(folder)
    const control = cfg.views[key]
    assert.ok(control, folder + '/' + key)
    if (source) {
      near(control.eye_m, source.eye)
      near(control.aim_m, source.aim)
      near(control.lens_mm, source.lens)
      if (source.sun) near(control.to_sun, source.sun)
    }
    return path(folder + '/' + key + '.png', control.sha256)
  }
  const report = (folder, studio = false) => {
    const r = json(folder, 'report.json')
    assert.equal(r.mode, 'standard', folder)
    assert.equal(r.chrome, earlier.chrome, folder)
    if (studio) {
      assert.deepEqual(r.shaders, app.shaders)
      assert.equal(r.device.auto, false)
      assert.equal(r.device.quality, 2)
      assert.equal(r.device.msaa, 4)
    }
    return r
  }
  function photo(folder, item, lit = true) {
    return path(
      folder + '/' + item.name + (lit ? '' : '-unlit') + '.jpg',
      lit ? item.sha256 : item.unlit.sha256
    )
  }
  function sameView(a, b, legacyTour = false) {
    assert.equal(a.name, b.name)
    near(a.fov, b.fov)
    near(a.world, b.world)
    near(a.elapsed, b.elapsed)
    // The original handheld tour saved the output viewport and camera matrix
    // but did not record its internal supersampled drawing buffer.
    if (legacyTour && a.buffer === undefined) near(a.pose, b.pose)
    else assert.deepEqual(a.buffer, b.buffer)
    assert.deepEqual(a.weather, b.weather)
  }
  function valid(item, shot) {
    assert.equal(item.name, shot.name)
    assert.deepEqual(item.source, shot.source)
    near(item.fov, shot.fov)
    near(item.pose, shot.pose)
    for (const key of ['positionError', 'axisError', 'fovError']) near(item.measured[key], 0)
    assert.equal(item.measured.quality, 2)
    assert.equal(item.measured.ports, 1)
    if (shot.source.sun) near(item.measured.sunError, 0, 0.01)
  }
  function descriptor(s) {
    return {
      key: s.name,
      zone: s.source.zone,
      deck: s.source.deck,
      lens: s.source.lens,
      eye: s.source.eye,
      fov: s.fov,
      sun: !!s.source.sun,
      panorama: s.source.pitch != null,
    }
  }
  const checkSet = (r, list, width, watch = false) => {
    assert.equal(r.mode, 'standard')
    assert.equal(r.chrome, earlier.chrome)
    assert.equal(!!r.watch, watch)
    assert.deepEqual(r.viewport, { width, height: (width * 9) / 16 })
    assert.deepEqual(
      r.results.map((s) => s.name),
      list.map((s) => s.name)
    )
  }
  checkSet(earlier, main, 3840)
  checkSet(app, main, 3840)
  assert.equal(main.length, 84)
  assert.equal(app.device.msaa, 4)
  assert.equal(app.device.auto, false)
  assert.equal(app.device.quality, 2)
  assert.deepEqual(earlier.device.slice(0, 2), [app.device.vendor, app.device.architecture])
  const sphere = json('SphereFronts', 'report.json').results
  const views = main.map((shot, i) => {
    const a = earlier.results[i],
      b = app.results[i]
    sameView(a, b)
    valid(a, shot)
    valid(b, shot)
    near(a.measured.local, b.measured.local)
    const { source: s, name } = shot
    let target = cycles(s.folder, s.key)
    assert.equal(inputs.get(target.slice(3)), s.sha256)
    if (s.pitch !== null) {
      const opening = sphere.find((row) => row.name === name)
      assert.deepEqual(opening.source, s)
      near(opening.fov, b.fov)
      near(opening.pose, b.pose)
      target = photo('SphereFronts', opening)
    }
    return {
      ...descriptor(shot),
      caption: s.caption,
      images: [photo(old, a), photo(after, b), target],
      time: a.weather.time,
    }
  })
  const deck = floor.map((shot) => {
    const images = []
    for (const [f, r] of [
      ['BeforeFloor', oldFloor],
      ['AfterFloor' + suffix, newFloor],
    ]) {
      const records = r.results.filter((x) => x.name === shot.name)
      assert.deepEqual(
        records.map((x) => x.channel),
        [0, 1, 2, 3]
      )
      assert.equal(r.watch, false)
      assert.equal(r.viewport.width, 2560)
      for (const item of records) {
        valid(item, shot)
        sameView(
          item,
          oldFloor.results.find((x) => x.name === shot.name && x.channel === item.channel)
        )
        images.push(path(f + '/' + item.file, item.sha256))
      }
    }
    const id = shot.name.slice(8)
    const updated = !['middle', 'upper'].includes(id)
    return {
      ...descriptor(shot),
      caption: sites[id],
      channels: images,
      old: updated ? cycles('FloorCycles', 'floor' + id, shot.source) : null,
      images: [images[0], images[4], ...(updated ? [cycles('PitchCycles', 'floor' + id, shot.source)] : [])],
    }
  })
  assert.deepEqual(newFloor.shaders, app.shaders)
  const work = 'Survey' + suffix
  const draw = report(work, true)
  checkSet(draw, survey, 2560, true)
  const fitting = survey.map((shot, i) => {
    const rec = draw.results[i]
    valid(rec, shot)
    const study = shot.source.zone === 'lower' ? 'PitchCycles' : 'CompanionCycles'
    const key = 'survey' + shot.name.slice(7)
    const images = [photo(work, rec)]
    if (settings.get(study)?.views[key] || json(study, 'settings.json').views[key])
      images.push(cycles(study, key, shot.source))
    return { ...descriptor(shot), images }
  })
  assert.equal(fitting.filter((f) => f.images.length > 1).length, 15)
  const midnight = 'NightFinal' + suffix,
    print = 'NightPrint' + suffix
  const dark = report('BeforeNight'),
    light = report(midnight)
  checkSet(light, dark.results, 3840, true)
  assert.equal(light.results.length, 6)
  const moon = light.results.map((b, i) => {
    const a = dark.results[i]
    sameView(a, b)
    const images = [photo('BeforeNight', a), photo(midnight, b), photo(midnight, b, false)]
    const previousOff = photo('BeforeNight', a, false)
    for (const v of [a, b]) {
      near(v.world, v.unlit.world)
      near(v.elapsed, v.unlit.t)
      near(v.exposure / v.unlit.exposure, 1, 0.003)
    }
    const large = []
    if (b.name === 'lunar') {
      for (const f of ['BlueWatch', print]) {
        const r = report(f)
        const x = r.results.find((x) => x.name === 'lunar')
        assert.equal(r.viewport.width, 7680)
        near(x.fov, b.fov)
        near(x.world, b.world)
        assert.deepEqual(x.weather, b.weather)
        large.push(photo(f, x))
      }
    }
    return {
      key: b.name,
      caption: night[b.name],
      time: b.weather.time,
      fov: b.fov,
      images,
      previousOff,
      large,
    }
  })
  const manual = json('Registration', 'report.json')
  const structure = json('Registration', 'structure.json')
  assert.ok(manual.passed && structure.current.passed && !structure.original.passed)
  assert.equal(structure.current.scene, manual.scene)
  const samples = json('Registration', 'aligned.json')
  const track = 'TrackFinal' + suffix,
    corrected = 'Aligned' + suffix
  const ref = report('Revisited'),
    tracked = report(track),
    aligned = report(corrected)
  assert.deepEqual(ref.viewport, tracked.viewport)
  assert.deepEqual(ref.device, tracked.device)
  checkSet(tracked, ref.results, 1920, true)
  checkSet(aligned, ref.results, 1920, true)
  const tour = tracked.results.map((b, i) => {
    const a = ref.results[i],
      c = aligned.results[i],
      t = samples[i]
    const marked = manual.views.find((v) => v.key === t.key)
    sameView(a, b, true)
    assert.equal(b.name, t.key)
    near(c.pose, t.pose)
    near(b.pose, t.rawPose ?? t.pose)
    near(b.fov, c.fov)
    assert.deepEqual(b.weather, c.weather)
    assert.match(t.photo, /^(2019|2022)_[\w.-]+\.jpg$/)
    if (!t.rawPose) sameView(c, b)
    const imgs = [photo('Revisited', a), photo(track, b), photo(corrected, c)]
    if (library) imgs.push(pathToFileURL(join(library, 'stills', t.photo)).href)
    return {
      key: t.key,
      number: i + 1,
      caption: t.section.replaceAll('_', ' '),
      images: imgs,
      measured: !!marked,
      shift: t.rawPose ? Math.hypot(...t.pose.slice(0, 3).map((v, j) => v - t.rawPose[j])) : 0,
    }
  })
  const phone = 'portableFitted/review'
  const portrait = json(phone, 'report.json')
  const way = report('Access')
  const walk = json('Access', 'route.json')
  assert.ok(walk.climbing && walk.end.y - walk.start.y > 2)
  const route = way.results.map((x) => ({ key: x.name, images: [photo('Access', x)] }))
  assert.equal(portrait.errors.length, 0)
  for (const { crossings: c } of [walk, portrait]) {
    assert.equal(c.doors.length, 2)
    assert.ok(c.doors.every((t) => t.head.x > 27 && Math.abs(t.start.y - t.end.y) < 0.08))
    assert.ok(c.doors[0].head.z * c.doors[1].head.z < 0)
    assert.ok(c.forecastle.rail.x >= 23.1 && c.forecastle.crest.y > 7.4)
  }
  const mobile = portrait.views
    .filter((v) => v.tier === 2)
    .map((v) => ({
      key: v.place,
      images: ['high', 'low'].map((q) => path(phone + '/' + q + '-' + v.place + '.jpg')),
    }))
  assert.equal(mobile.length, 9)
  const shots = run('light_review.py', [root, '--after', after, '--json'])
  const checks = run('night_watch.py', [join(root, 'BeforeNight'), join(root, midnight)])
  const surfaceTest = (f, baseline) =>
    run(
      'surface.py',
      [join(root, f), '--json', ...(library ? ['--reference', library] : [])],
      baseline ? 1 : 0
    )
  const floors = { old: surfaceTest('BeforeFloor', true), current: surfaceTest('AfterFloor' + suffix, false) }
  assert.ok(Object.values(floors.old.checks).every((s) => Object.values(s).includes(false)))
  assert.ok(Object.values(shots.checks.before).every((x) => !x))
  const repeat = existsSync(join(root, 'AfterRepeat' + suffix))
  const timing = performanceBook(
    json,
    oldFloor.shaders,
    app.shaders,
    main.map((s) => s.name),
    floor.map((s) => s.name),
    suffix,
    repeat
  )
  const first = structure.original,
    last = structure.current
  const joinery = {
    before: first.failed.length,
    total: Object.keys(last.tests).length,
    crossed: first.too_long_100mm,
    lined: last.lined,
    free: last.free,
    hangers: last.hangers,
  }
  return {
    views,
    deck,
    moon,
    tour,
    mobile,
    route,
    fitting,
    shots,
    checks,
    floors,
    joinery,
    timing,
    suffix,
    device: portrait.views[0].device,
    chrome: app.chrome,
    files: inputs.size,
    inputs: Object.fromEntries(inputs),
  }
}
