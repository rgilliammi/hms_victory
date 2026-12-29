import { Matrix4 } from 'three/webgpu'

// Accumulate horizontal spans of texels needed by refractive surfaces.
// Clip space w is positive view depth for the desktop perspective camera.
// A box crossing the eye plane always takes the full-copy path.
export function spans() {
  const m = new Matrix4(),
    vp = new Matrix4()
  const rows = 24
  const lo = new Int32Array(rows),
    hi = new Int32Array(rows)
  let w, h, band
  function start(camera, width, height) {
    w = width
    h = height
    band = Math.ceil(h / rows)
    lo.fill(w)
    hi.fill(0)
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  }
  function include(box, glass) {
    const a = m.elements
    const x = (box.max.x + box.min.x) * 0.5,
      y = (box.max.y + box.min.y) * 0.5,
      z = (box.max.z + box.min.z) * 0.5
    const dx = box.max.x - x,
      dy = box.max.y - y,
      dz = box.max.z - z
    const depth = a[3] * x + a[7] * y + a[11] * z + a[15]
    const radius = Math.abs(a[3]) * dx + Math.abs(a[7]) * dy + Math.abs(a[11]) * dz
    const near = depth - radius,
      far = depth + radius
    if (far <= 0) return true
    const u = a[0] * x + a[4] * y + a[8] * z + a[12],
      v = a[1] * x + a[5] * y + a[9] * z + a[13]
    const du = Math.abs(a[0]) * dx + Math.abs(a[4]) * dy + Math.abs(a[8]) * dz
    const dv = Math.abs(a[1]) * dx + Math.abs(a[5]) * dy + Math.abs(a[9]) * dz
    if (Math.abs(u) > far + du || Math.abs(v) > far + dv) return true
    if (!(near > 0)) return false
    // optics.js bounds normal plus gather distortion by 1.05, strength
    // by .0162 and distance below by .16. Include bilinear neighbours.
    const pad = glass ? 0.018 / Math.max(near, 0.16) + 0.002 : 0.006
    const left = Math.max(0, Math.floor(w * (0.5 - pad + (0.5 * (u - du)) / (u < du ? near : far))) - 3)
    const right = Math.min(w, Math.ceil(w * (0.5 + pad + (0.5 * (u + du)) / (u > -du ? near : far))) + 3)
    const top = Math.max(
      0,
      Math.floor((h * (0.5 - pad - (0.5 * (v + dv)) / (v > -dv ? near : far)) - 3) / band)
    )
    const bottom = Math.min(
      rows,
      Math.ceil((h * (0.5 + pad - (0.5 * (v - dv)) / (v < dv ? near : far)) + 3) / band)
    )
    for (let i = top; i < bottom; i++) {
      lo[i] = Math.min(lo[i], left)
      hi[i] = Math.max(hi[i], right)
    }
    return true
  }
  function add(o, boxes, glass) {
    m.multiplyMatrices(vp, o.matrixWorld)
    for (const box of boxes) if (!include(box, glass)) return false
    return true
  }
  function finish() {
    const rects = []
    let area = 0
    for (let i = 0; i < rows; i++) {
      if (lo[i] >= hi[i] || i * band >= h) continue
      const x = lo[i],
        y = i * band,
        width = hi[i] - x,
        height = Math.min(band, h - y)
      area += width * height
      const prev = rects[rects.length - 1]
      if (prev && prev.x === x && prev.width === width && prev.y + prev.height === y) prev.height += height
      else rects.push({ x, y, width, height })
    }
    return area > 0 && area < 0.85 * w * h ? rects : null
  }
  return { start, add, finish }
}

// Three r188 resolves MSAA, copies the framebuffer and resumes the pass.
// Use its original pass boundaries but supply matching source and destination
// origins for each span. Other backends and unknown layouts use the stock copy.
export function copyRegions(renderer, tex, regions) {
  const backend = renderer.backend
  const key = '_copyFramebufferToTexture'
  const copy = backend[key]
  if (!regions || typeof copy !== 'function' || Object.hasOwn(backend, key)) return false
  backend[key] = function (encoder, texture, src, dst, rect, layer, mips) {
    if (texture !== tex || layer || mips || rect.x || rect.y || rect.z !== dst.width || rect.w !== dst.height)
      return copy.apply(this, arguments)
    for (const r of regions) {
      const origin = { x: r.x, y: r.y, z: 0 }
      encoder.copyTextureToTexture(
        { texture: src, origin },
        { texture: dst, origin },
        { width: r.width, height: r.height, depthOrArrayLayers: 1 }
      )
    }
  }
  try {
    renderer.copyFramebufferToTexture(tex)
  } finally {
    delete backend[key]
  }
  return true
}
