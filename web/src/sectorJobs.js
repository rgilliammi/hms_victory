import { splitSurface } from './sectorData.js'

function launch() {
  return new Worker(new URL('./sectorWorker.js', import.meta.url), { type: 'module' })
}

function run(worker, attributes, leads) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Surface worker timed out')), 30000)
    worker.onmessage = ({ data }) => {
      clearTimeout(timer)
      if (data.error) reject(Error(data.error))
      else resolve(data.parts)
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
  let next = 0
  async function consume() {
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
        if (worker) {
          try {
            results.set(parent, await run(worker, attrs, pins))
            continue
          } catch {
            report.fallback = true
            worker.terminate()
            worker = null
          }
        }
        results.set(parent, await splitSurface(attrs, pins))
      }
    } finally {
      worker?.terminate()
    }
  }
  await Promise.all(Array.from({ length: slots || 1 }, consume))
  return results
}
