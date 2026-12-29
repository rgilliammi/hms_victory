import { splitSurface } from './sectorData.js'

function launch() {
  return new Worker(new URL('./sectorWorker.js', import.meta.url), { type: 'module' })
}

function run(worker, attributes, leads, times) {
  const start = performance.now()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Surface worker timed out')), 30000)
    worker.onmessage = ({ data }) => {
      clearTimeout(timer)
      if (data.error) reject(Error(data.error))
      else {
        Object.assign(times, data.times)
        resolve(data.parts)
      }
    }
    worker.onmessageerror = worker.onerror = (err) => {
      clearTimeout(timer)
      err.preventDefault()
      reject(Error(err.message || 'Surface worker failed'))
    }
    // Keep the original until success. A missing worker asset or a blocked
    // module worker must never leave detached buffers in the viewer.
    try {
      // Transfer dedicated typed-array copies. Structured cloning the full
      // workshop streams also deserializes hundreds of MB on the other end.
      const copy = {},
        transfer = []
      for (const [k, { array, itemSize }] of Object.entries(attributes)) {
        const data = array.slice()
        copy[k] = { array: data, itemSize }
        transfer.push(data.buffer)
      }
      worker.postMessage({ attributes: copy, leads }, transfer)
      times.send = performance.now() - start
    } catch (error) {
      clearTimeout(timer)
      reject(error)
    }
  })
}

// At most one surface in flight per worker. Reassemble in the original
// workshop order, regardless of scheduling, to keep the render order stable.
export async function prepareSurfaces(
  jobs,
  leads,
  live,
  report,
  make = typeof Worker === 'function' ? launch : null
) {
  const results = new Map()
  const queue = jobs
    .slice()
    .sort((a, b) => b.parent.geometry.attributes.position.count - a.parent.geometry.attributes.position.count)
  const cores = globalThis.navigator?.hardwareConcurrency || 2
  const slots = live && make ? Math.min(3, Math.max(1, Math.floor(cores / 3)), jobs.length) : 0
  report.workers = slots
  report.fallback = live && !make
  // Record construction costs separately. Worker durations overlap, so
  // summing them cannot replace the elapsed time to the last result.
  const start = performance.now()
  report.work = []
  let next = 0
  async function consume(_, slot) {
    let worker
    try {
      if (slots) {
        try {
          worker = make()
        } catch {
          report.fallback = true
        }
      }
      while (next < queue.length) {
        const { parent, protect } = queue[next++]
        const attrs = parent.geometry.attributes
        const pins = protect ? leads : null
        const times = { slot, faces: attrs.position.count / 3, start: performance.now() - start }
        report.work.push(times)
        if (worker) {
          try {
            results.set(parent, await run(worker, attrs, pins, times))
            times.end = performance.now() - start
            continue
          } catch {
            report.fallback = true
            worker.terminate()
            worker = null
          }
        }
        results.set(parent, await splitSurface(attrs, pins, times))
        times.end = performance.now() - start
      }
    } finally {
      worker?.terminate()
    }
  }
  await Promise.all(Array.from({ length: slots || 1 }, consume))
  return results
}

// The completed fabric and support timbers can weld while the gun
// gear, optics and joinery are still being fitted. They are immutable
// from the survey on. If a later fit replaces a stream or marks it
// dirty, discard the early result and resubmit that surface normally.
export function stageSurfaces(jobs, leads, make = typeof Worker === 'function' ? launch : null) {
  if (!make || !jobs.length) return
  const entries = new Map()
  const stats = {}
  for (const { parent, protect } of jobs) {
    const geometry = parent.geometry
    const fields = Object.entries(geometry.attributes).map(([k, a]) => [k, a, a.array, a.version])
    entries.set(parent, (job) => {
      const attrs = geometry.attributes
      return (
        job.protect === protect &&
        parent.geometry === geometry &&
        Object.keys(attrs).length === fields.length &&
        fields.every(([k, a, array, version]) => attrs[k] === a && a.array === array && a.version === version)
      )
    })
  }
  const start = performance.now()
  const prepared = prepareSurfaces(jobs, leads, true, stats, make).catch(() => null)
  return async (all, report) => {
    const early = await prepared
    const saved = new Map()
    const pending = []
    for (const job of all) {
      if (early?.has(job.parent) && entries.get(job.parent)(job)) saved.set(job.parent, early.get(job.parent))
      else pending.push(job)
    }
    // The final pass releases these streams as soon as they are joined.
    // Don't retain a second reference to them in the pending promise.
    early?.clear()
    entries.clear()
    const offset = performance.now() - start
    const rest = await prepareSurfaces(pending, leads, true, report, make)
    report.overlapped = saved.size
    report.workers = Math.max(report.workers, stats.workers)
    report.fallback ||= stats.fallback || !early
    for (const t of report.work) {
      t.start += offset
      t.end += offset
    }
    report.work.unshift(...stats.work)
    for (const [parent, parts] of saved) rest.set(parent, parts)
    return rest
  }
}
