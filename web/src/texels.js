// In Firefox a canvas copied to WebGPU waits behind unrelated shader
// work. Request a readback surface from its first draw. Keep the native
// backend elsewhere as it affects rasterisation of thin strokes and blur.
export const firefox = /Firefox\//.test(globalThis.navigator?.userAgent || '')
export function textureContext(canvas, readback = firefox) {
  const c = readback ? canvas.getContext('2d', { willReadFrequently: true }) : canvas.getContext('2d')
  if (!c) throw Error('Unable to allocate texture canvas')
  return c
}

// Scalar roughness, XY normal slopes and portable grain need fewer channels
// than the source JPEG. Decode in strips to keep the temporary canvas small.
export function channels(T, source, mode) {
  const { image } = source,
    w = image.width,
    h = image.height,
    n = mode === 'xy' ? 2 : 1
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = Math.min(h, 64)
  const c = textureContext(canvas, true)
  const bytes = new Uint8Array(w * h * n)
  for (let y = 0, out = 0; y < h; y += canvas.height) {
    const rows = Math.min(canvas.height, h - y)
    c.drawImage(image, 0, y, w, rows, 0, 0, w, rows)
    const a = c.getImageData(0, 0, w, rows).data
    for (let j = 0; j < a.length; j += 4) {
      bytes[out++] =
        mode === 'grain'
          ? Math.round(0.42 * a[j] + 0.46 * a[j + 1] + 0.12 * a[j + 2])
          : a[j + (mode === 'green' ? 1 : 0)]
      if (n === 2) bytes[out++] = a[j + 1]
    }
  }
  const t = new T.DataTexture(bytes, w, h, n === 2 ? T.RGFormat : T.RedFormat)
  t.flipY = source.flipY
  t.generateMipmaps = source.generateMipmaps
  t.minFilter = source.minFilter
  t.magFilter = source.magFilter
  t.wrapS = source.wrapS
  t.wrapT = source.wrapT
  t.anisotropy = source.anisotropy
  t.needsUpdate = true
  return t
}
