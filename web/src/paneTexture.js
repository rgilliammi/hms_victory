import { Vector4, Matrix4, Box3, Vector3 } from 'three/webgpu'
import { spans, copyRegions } from './refractionRegions.js'
import { viewportSharedTexture } from 'three/tsl'

// Preserve full framebuffer coordinates, the MSAA resolve and the order of
// overlapping panes. Clip only the unused right/bottom of each WebGPU copy.
// Maximum offset in yard.js is 0.032 * 0.054 / sqrt(0.567) * 0.8 < 0.002.
export function paneExtent(p, m, w, h, rect) {
  let u = 0,
    v = 0
  const a = m.elements
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const d = a[3] * x + a[7] * y + a[11] * z + a[15]
    if (!(d > 0)) return null
    u = Math.max(u, ((a[0] * x + a[4] * y + a[8] * z + a[12]) / d) * 0.5 + 0.5)
    v = Math.max(v, 0.5 - ((a[1] * x + a[5] * y + a[9] * z + a[13]) / d) * 0.5)
  }
  // Leave a generous margin for refraction, clamping and bilinear taps.
  const width = Math.min(w, Math.ceil((u + 0.006) * w) + 3)
  const height = Math.min(h, Math.ceil((v + 0.006) * h) + 3)
  return width * height < w * h * 0.94 ? rect.set(0, 0, width, height) : null
}
export function paneTexture(uv, refractors) {
  const bands = spans(),
    boxes = new WeakMap()
  function panels(o) {
    const g = o.geometry,
      p = g.attributes.position
    if (!boxes.has(g)) {
      const list = [],
        v = new Vector3()
      for (let i = 0; i < p.count; i += 6) {
        const box = new Box3()
        for (let j = i; j < Math.min(i + 6, p.count); j++) box.expandByPoint(v.fromBufferAttribute(p, j))
        list.push(box)
      }
      boxes.set(g, list)
    }
    return boxes.get(g)
  }
  const node = viewportSharedTexture(uv)
  const original = node.updateBefore.bind(node)
  const m = new Matrix4(),
    rect = new Vector4()
  node.updateBefore = (frame) => {
    const { renderer, object, camera } = frame
    const target = renderer.getRenderTarget()
    if (
      !renderer.backend.isWebGPUBackend ||
      !target ||
      camera.isArrayCamera ||
      camera.view?.enabled ||
      target.viewport.x ||
      target.viewport.y ||
      target.viewport.z !== target.width ||
      target.viewport.w !== target.height ||
      (!refractors && !['Gallery lights', 'Cabin lights'].includes(object?.name))
    )
      return original(frame)
    const tex = node.getTextureForReference(target)
    if (tex.image.width !== target.width || tex.image.height !== target.height || tex.generateMipmaps)
      return original(frame)
    if (camera.isPerspectiveCamera) {
      bands.start(camera, target.width, target.height)
      let safe = true
      if (refractors) {
        for (const item of refractors) {
          if (
            item.object.visible &&
            item.object.layers.test(camera.layers) &&
            !bands.add(item.object, item.boxes, true)
          ) {
            safe = false
            break
          }
        }
      } else safe = bands.add(object, panels(object), false)
      if (safe && copyRegions(renderer, tex, bands.finish())) return
    }
    if (refractors) return original(frame)
    m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld)
    const region = paneExtent(object.geometry.attributes.position, m, target.width, target.height, rect)
    if (!region) return original(frame)
    renderer.copyFramebufferToTexture(tex, region)
  }
  return node
}
