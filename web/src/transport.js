import url from './materials/transport.bin?url'

// Keep all dimensions under the minimum WebGL2 3D texture limit. Four rows
// contain sharp / blurred hemispheres for each half of the probe volume.
export async function transport(T) {
  const res = await fetch(url)
  if (!res.ok) throw Error('Missing ship illumination')
  const bytes = new Uint8Array(
    await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  )
  const start = 128 * 32 * 80 * 4,
    row = 32 * 32 * 4
  if (bytes.length !== start + 896 * row) throw Error('Invalid transport volume')
  const atlas = new Uint8Array(896 * row)
  for (let i = 0; i < 896; i++) {
    const index = (i % 224) * 4 + Math.floor(i / 224)
    atlas.set(bytes.subarray(start + i * row, start + (i + 1) * row), index * row)
  }
  function volume(data, w, h, d) {
    const t = new T.Data3DTexture(data, w, h, d)
    t.minFilter = t.magFilter = T.LinearFilter
    t.needsUpdate = true
    return t
  }
  return { bounceGrid: volume(bytes.slice(0, start), 128, 32, 80), rooms: volume(atlas, 32, 128, 224) }
}
