// Compare two fixed mixed maps directly from lighting-run.mjs. This reader
// needs no screenshots, earlier capture sets or predicted cell costs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { target } from './frame-target.mjs'

const sum = (a) => a.reduce((s, x) => s + x, 0)
function summarize(rows) {
  const frames = rows.flatMap((r) => r.frames)
  return {
    ...target(frames, sum(rows.map((r) => r.total))),
    count: frames.length,
    triangles: sum(rows.map((r) => r.motion.triangles)) / rows.length,
    calls: sum(rows.map((r) => r.motion.calls)) / rows.length,
  }
}
function describe(meta) {
  const { device, viewport, chrome, args, depth, mode, count, passes, lenses, dt, turn, display, watch } =
    meta
  assert(depth === 'animationLoop' && !turn && !display, 'Use a fixed live headless route')
  assert(
    args.includes('--disable-frame-rate-limit') && args.includes('--disable-gpu-vsync'),
    'Uncapped runs only'
  )
  assert(
    device.quality === 2 && device.auto === false && device.msaa === 4 && mode === 'standard',
    'Expected High with MSAA'
  )
  assert(Number.isInteger(passes) && passes >= 2 && new Set(lenses).size === lenses.length)
  assert.equal(meta.results.length, passes * lenses.length, 'Incomplete route')
  return { device, viewport, chrome, args, depth, mode, count, passes, lenses, dt, turn, display, watch }
}
function read(directory) {
  const json = (name) => JSON.parse(readFileSync(join(directory, name + '.json'), 'utf8'))
  const meta = json('report')
  const config = describe(meta)
  const rows = meta.results.map((r, i) => {
    assert.match(r.name, /^[a-zA-Z0-9_-]+$/)
    const pass = Math.floor(i / config.lenses.length),
      seq = i % config.lenses.length
    assert.equal(r.pass, pass)
    assert.equal(r.name, config.lenses.at(pass % 2 ? -1 - seq : seq), 'Camera order changed')
    const { frames, cpuSamples, gpuSamples, ...copy } = json('p' + pass + '_' + r.name)
    assert.deepEqual(copy, r, 'Raw trial does not match report for ' + r.name)
    assert.equal(frames.length, config.count)
    assert.equal(cpuSamples.length, config.count)
    assert.equal(gpuSamples.length, r.gpu?.n ?? 0)
    assert.equal(r.measured.quality, 2)
    assert.equal(r.motion.ports, 1)
    assert(r.motion.triangles > 0 && r.motion.calls > 0)
    assert.deepEqual(r.motion.draw, config.device.buffer)
    assert.deepEqual(r.state.buffer, config.device.buffer)
    assert(Math.abs(sum(frames) + r.motion.tail - r.total) < 0.001, 'Missing queue drain')
    return { ...copy, frames }
  })
  return { folder: basename(directory), revision: meta.baseline?.commit, config, rows }
}
function conditions({ name, pass, warm, measured, state, motion }) {
  const { world, weather, fov, elapsed, exposure } = state
  const { draw, camera, t0, t1, final } = motion
  return { name, pass, warm, measured, world, weather, fov, elapsed, exposure, draw, camera, t0, t1, final }
}
function report({ folder, revision, config, rows }) {
  const sites = config.lenses.map((name) => {
    const at = rows.filter((r) => r.name === name)
    const exterior = !!at[0].measured.exterior
    assert(at.every((r) => !!r.measured.exterior === exterior))
    const runs = at.map((r) => target(r.frames, r.total))
    return { name, ...summarize(at), exterior, runs, allPassed: runs.every((r) => r.pass) }
  })
  const group = (exterior) => {
    const chosen = sites.filter((s) => s.exterior === exterior)
    assert(chosen.length, 'Use --mixed with both onboard and sea cameras')
    return {
      ...summarize(rows.filter((r) => !!r.measured.exterior === exterior)),
      passed: chosen.filter((s) => s.allPassed).length,
      sites: chosen.length,
    }
  }
  return {
    folder,
    revision,
    config,
    sites,
    firstPerson: group(false),
    exterior: group(true),
    all: summarize(rows),
  }
}
export function compareMaps(before, after) {
  assert.deepEqual(before.config, after.config, 'Renderer configuration or route mismatch')
  for (let i = 0; i < before.rows.length; i++)
    assert.deepEqual(
      conditions(before.rows[i]),
      conditions(after.rows[i]),
      'Camera or lighting mismatch at ' + before.rows[i].name
    )
  return { before: report(before), after: report(after) }
}
export function compareFiles(a, b) {
  assert.notEqual(resolve(a), resolve(b), 'Supply two separate run folders')
  return compareMaps(read(a), read(b))
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 4, 'Pass the control and current output folders')
  console.log(JSON.stringify(compareFiles(...process.argv.slice(2)), null, 2))
}
