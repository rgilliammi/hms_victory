import { readFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

export function packField(input, width = 0) {
  if (input.length % 4) throw Error('Truncated RGBA field')
  const dst = new Uint8Array(input.length)
  for (let c = 0; c < 4; c++) {
    let prev = 0
    for (let i = c, j = (c * input.length) / 4; i < input.length; i += 4, j++) {
      // The light volumes vary smoothly along two axes. Encode the
      // change in the horizontal difference since the preceding row.
      const value = width && i >= 4 * width ? input[i] - input[i - 4 * width] : input[i]
      dst[j] = value - prev
      prev = value
    }
  }
  return gzipSync(dst, { level: 8 })
}

// GitHub Pages may send binary assets verbatim. Prepare the compressed
// transport once, preserve the masters and let Vite hash the packed bytes.
export function packFields() {
  return {
    name: 'ship-fields',
    enforce: 'pre',
    apply: 'build',
    resolveId(id) {
      if (id === '/ship/ropes.bin?url' || id === '/ship/kelvin.bin?url')
        return new URL('./public' + id, import.meta.url).href
    },
    load(id) {
      if (!/\/(src\/materials\/(probes|interior|chisel)|public\/ship\/(ropes|kelvin))\.bin\?url$/.test(id))
        return
      const file = id.startsWith('file:') ? fileURLToPath(id) : id.slice(0, -4)
      const name = basename(file)
      const input = readFileSync(file)
      const plain = name === 'chisel.bin' || name === 'ropes.bin'
      const kelvin = name === 'kelvin.bin'
      const raw = name === 'interior.bin' || kelvin ? gunzipSync(input) : input
      const source = plain ? gzipSync(raw) : packField(raw, kelvin ? 0 : 320)
      const prefix = plain ? 'packed-' : kelvin ? 'planes-' : 'grid320-'
      this.addWatchFile(file)
      const ref = this.emitFile({ type: 'asset', name: prefix + name, source })
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref
    },
  }
}
