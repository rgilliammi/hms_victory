// The original bake is also read by offline tools and by the Vite dev
// server. Only the published viewer uses channel-separated differences.
export function restoreField(bytes) {
  if (bytes.length % 4) throw Error('Truncated RGBA field')
  const n = bytes.length / 4
  const out = new Uint8Array(bytes.length)
  for (let c = 0; c < 4; c++) {
    let value = 0
    for (let i = c * n, j = c; i < (c + 1) * n; i++, j += 4) {
      value = (value + bytes[i]) & 255
      out[j] = value
    }
  }
  return out.buffer
}

export async function binaryAsset(url, originalGzip = false) {
  const res = await fetch(url)
  if (!res.ok) throw Error('Missing ship asset ' + url)
  const name = url.split('/').pop()
  const delta = name.startsWith('planes-')
  if (!delta && !name.startsWith('packed-') && !originalGzip) return res.arrayBuffer()
  const data = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return delta ? restoreField(new Uint8Array(data)) : data
}
