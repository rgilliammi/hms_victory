// Use the production animation callback and drain only at the measurement
// boundaries. Submission timestamps are not presentation timestamps.
export async function liveTrial({ count, warm, turn, reverse = false }) {
  const a = window.victory
  const renderer = a.renderer
  const queue = renderer.backend.device.queue
  const up = a.camera.position.clone().set(0, 1, 0)
  const delta = ((reverse ? -1 : 1) * Math.PI * 2) / count
  const times = new Float64Array(count)
  const cpu = new Float64Array(count)
  const gaps = new Float64Array(count)
  const callsMs = new Float64Array(count)
  const tris = new Float64Array(count)
  const calls = new Float64Array(count)
  // A few multi-megabyte shadow rewrites can ruin pacing even with
  // stable triangle counts. Track changed indices after the warmup.
  const casterUpdates = { indices: 0, peak: 0, frames: 0 }
  const work = turn ? new Float64Array(count * 8) : null
  const gpu = []
  const gpuIds = []
  const run = (size, step) =>
    new Promise((resolve, reject) => {
      let i = 0
      renderer
        .setAnimationLoop(() => {
          try {
            if (window.lost || document.hidden || a.metrics.auto || a.q !== 2)
              throw Error(window.lost || 'Invalid live workload')
            step(i)
            if (++i === size) {
              renderer.setAnimationLoop(null)
              resolve()
            }
          } catch (e) {
            renderer.setAnimationLoop(null)
            reject(e)
          }
        })
        .catch(reject)
    })
  a.fixed = 1 / 60
  a.paused = false
  await run(warm, () => a.frame())
  await queue.onSubmittedWorkDone()
  const t0 = a.sim.t
  const first = a.metrics.frame + 1
  let n = a.metrics.samples
  const sample = () => {
    if (n !== a.metrics.samples && a.metrics.sampleFrame >= first) {
      gpu.push(a.metrics.gpu)
      gpuIds.push(a.metrics.sampleFrame - first)
    }
    n = a.metrics.samples
  }
  const start = performance.now()
  let last = start
  await run(count, (i) => {
    const begin = performance.now()
    if (turn) {
      if (a.fp.on) a.fp.y += delta
      else a.camera.position.sub(a.ctl.target).applyAxisAngle(up, delta).add(a.ctl.target)
    }
    a.frame()
    const end = performance.now()
    if (!a.metrics.shadow || a.metrics.frame !== first + i) throw Error('Missing live frame')
    times[i] = end - last
    gaps[i] = begin - last
    callsMs[i] = end - begin
    cpu[i] = a.metrics.cpu
    tris[i] = renderer.info.render.triangles
    calls[i] = renderer.info.render.drawCalls
    const s = a.ship.yard.stats.sectors
    if (s.sunIndices > 0) {
      casterUpdates.indices += s.sunIndices
      casterUpdates.peak = Math.max(casterUpdates.peak, s.sunIndices)
      casterUpdates.frames++
    }
    if (work) {
      work.set(
        [
          calls[i],
          s.cameraIndices,
          s.sunIndices,
          s.batchIndices,
          s.deferred,
          s.batched,
          s.cameraFallback,
          s.sunFallback,
        ],
        i * 8
      )
    }
    last = end
    sample()
  })
  await queue.onSubmittedWorkDone()
  const total = performance.now() - start
  sample()
  a.paused = true
  if (Math.abs(a.sim.t - t0 - count / 60) > 1e-5 || !tris[count - 1] || window.lost)
    throw Error(window.lost || 'Incomplete animation')
  return {
    t0,
    t1: a.sim.t,
    total,
    tail: total - (last - start),
    beginUTC: performance.timeOrigin + start,
    endUTC: performance.timeOrigin + last,
    ...(turn
      ? {
          trace: Array.from(times, (_, i) => [
            ((i + 1) * 360) / count,
            0,
            gaps[i],
            callsMs[i],
            tris[i],
            ...work.subarray(i * 8, i * 8 + 8),
          ]),
        }
      : {}),
    casterUpdates,
    frames: [...times],
    cpu: [...cpu],
    gpu,
    gpuIds,
    ports: a.sim.ports,
    triangles: tris[count - 1],
    calls: calls[count - 1],
    final: a.ship.root.matrixWorld.toArray(),
    camera: a.camera.matrixWorld.toArray(),
    draw: [renderer.domElement.width, renderer.domElement.height],
  }
}
