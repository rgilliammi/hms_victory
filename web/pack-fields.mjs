import { readFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

export function packField(input) {
  if (input.length % 4) throw Error('Truncated RGBA field')
  const dst = new Uint8Array(input.length)
  for (let c = 0; c < 4; c++) {
    let prev = 0
    for (let i = c, j = (c * input.length) / 4; i < input.length; i += 4, j++) {
      dst[j] = input[i] - prev
      prev = input[i]
    }
  }
  return gzipSync(dst)
}

// GitHub Pages may send binary assets verbatim. Prepare the compressed
// transport once, preserve the masters and let Vite hash the packed bytes.
export function packFields() {
  return {
    name: 'ship-fields',
    enforce: 'pre',
    apply: 'build',
    resolveId(id) {
      if (id === '/ship/ropes.bin?url')
        return new URL('./public/ship/ropes.bin', import.meta.url).href + '?url'
    },
    load(id) {
      if (!/\/(src\/materials\/(probes|interior|chisel)|public\/ship\/ropes)\.bin\?url$/.test(id)) return
      const file = id.startsWith('file:') ? fileURLToPath(id) : id.slice(0, -4)
      const name = basename(file)
      const input = readFileSync(file)
      const plain = name === 'chisel.bin' || name === 'ropes.bin'
      const source = plain ? gzipSync(input) : packField(name === 'interior.bin' ? gunzipSync(input) : input)
      this.addWatchFile(file)
      const ref = this.emitFile({ type: 'asset', name: (plain ? 'packed-' : 'planes-') + name, source })
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref
    },
  }
}
