// Display-paced comparisons. Keep browser callback intervals distinct from
// the uncapped frame budget in frame-target.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const warm = 36

// The ordinary route must start outside before anything has visited a
// hatchway. Missing telemetry cannot establish that work was deferred.
export function emptyOpeningHold(cargo) {
  return (
    cargo?.instances === 0 &&
    cargo.loaded === false &&
    cargo.casksLoaded === false &&
    cargo.stonesLoaded === false
  )
}
function mean(values) {
  return values.reduce((s, v) => s + v, 0) / values.length
}

function shape(trial) {
  const { agent, adapter, mode, viewport, buffer, dpr, mbps, runs } = trial
  return {
    agent,
    adapter,
    mode,
    viewport,
    buffer,
    dpr,
    mbps,
    route: runs.map((r) => ({
      view: r.view,
      turn: r.turn,
      salvo: !!r.salvo,
      count: r.times.length,
      pose: r.map && [r.map.pose, r.map.source, r.map.fov, !!r.map.exterior],
    })),
  }
}

function measure(rows) {
  if (!rows.length) return null
  const times = rows.flatMap((r) => r.times.slice(warm)).sort((a, b) => a - b)
  const initial = rows.flatMap((r) => r.times.slice(0, warm))
  const cost = (k) =>
    rows.every((r) => Number.isFinite(r[k]?.mean)) ? mean(rows.map((r) => r[k].mean)) : null
  return {
    frames: times.length,
    fps: 1000 / mean(times),
    p95: times[Math.ceil(times.length * 0.95) - 1],
    worst: times.at(-1),
    over25: times.filter((ms) => ms > 25).length,
    entryWorst: Math.max(...initial),
    cpu: cost('cpu'),
    draws: cost('draws'),
    triangles: cost('triangles'),
  }
}

function group(trials) {
  const rows = trials.flatMap((t) => t.runs)
  const average = (fn) => mean(trials.map(fn))
  const times = trials.map((t) => ({ ready: t.ready, first: t.first, busy: t.hostBusy }))
  return {
    trials: times,
    ready: average((t) => t.ready),
    first: average((t) => t.first),
    bytes: average((t) => t.resources.reduce((s, r) => s + r[3], 0)),
    all: measure(rows),
    firstPerson: measure(rows.filter((r) => r.map && !r.map.exterior)),
    exterior: measure(rows.filter((r) => r.map?.exterior)),
    cameras: trials[0].runs.map(({ view, map }, i) => ({
      view,
      kind: map ? (map.exterior ? 'exterior' : 'firstPerson') : 'route',
      entry: average((t) => Math.max(...t.runs[i].times.slice(0, warm))),
      ...measure(trials.map((t) => t.runs[i])),
    })),
  }
}

// Pair by route index. The broadside can occur on arrival, after a
// turn and again in the map. Pool time, not per-camera frame rates.
export function compareSails(trials) {
  const controls = trials.filter((t) => t.baseline),
    candidates = trials.filter((t) => !t.baseline)
  assert(controls.length && controls.length === candidates.length, 'Pair every baseline with a current trial')
  const config = shape(controls[0])
  const { commit, compatibility } = controls[0].baseline
  assert(commit, 'Missing revision')
  for (const trial of trials) {
    assert(!trial.instrumented, 'Cannot time an instrumented trial')
    assert.deepEqual(shape(trial), config, 'Browser, buffer, network or route mismatch')
    assert(trial.first >= trial.ready && trial.ready > 0, 'Missing launch clock')
    if (trial.baseline) {
      assert.equal(trial.baseline.commit, commit, 'Mixed revisions')
      assert.deepEqual(trial.baseline.compatibility, compatibility, 'Mixed compatibility controls')
    } else if (trial.mode !== '?render=aboard') {
      assert(emptyOpeningHold(trial.coldHold), 'Missing or warm hold on the opening exterior')
    }
    for (const r of trial.runs) {
      assert(
        r.times.length > warm &&
          r.times.every((t) => Number.isFinite(t) && t >= 0) &&
          r.times.slice(warm).some((t) => t > 0),
        'Invalid frame intervals'
      )
    }
  }
  return { commit, compatibility, config, before: group(controls), after: group(candidates) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folders = process.argv.slice(2).map((f) => resolve(f))
  assert.equal(new Set(folders).size, folders.length, 'Repeated trial directory')
  const result = compareSails(
    folders.map((dir) => JSON.parse(readFileSync(resolve(dir, 'first-sail.json'), 'utf8')))
  )
  console.log(JSON.stringify(result, null, 2))
}
