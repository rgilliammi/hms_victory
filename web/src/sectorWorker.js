import { splitSurface } from './sectorData.js'

self.onmessage = async ({ data: { attributes, leads } }) => {
  try {
    const parts = await splitSurface(attributes, leads)
    const transfers = []
    for (const { buffers, indices, reduced } of parts) {
      for (const a of Object.values(buffers)) transfers.push(a.buffer)
      transfers.push(indices.buffer)
      if (reduced) transfers.push(reduced.ids.buffer)
    }
    self.postMessage({ parts }, transfers)
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
