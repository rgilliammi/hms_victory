import { float, texture, uniform, vec2 } from 'three/tsl'
import * as T from 'three/webgpu'

// Resolution is independent of sun-map and geometry detail. User choices always
// win. Sample asynchronously, never put a queue barrier in the frame loop.
export function telemetry(renderer, resize) {
  const timer = new T.GPUTimer(renderer),
    m = { gpu: null, cpu: 0, profile: false, auto: true, target: 60, scale: 1, samples: 0 }
  let active = false,
    pending = false,
    disabled = false,
    quality = 1,
    average = 0,
    budget = 0,
    cooldown = 0
  function fit() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight)
    const max = renderer.backend.device.limits.maxTextureDimension2D
    const baseline = [0.85, 1, Math.min(Math.max(1.18, devicePixelRatio), 1.6)][quality]
    // Apply logical size and pixel ratio together to avoid oversizing either
    // dimension for one frame during a resize or a display change.
    renderer.setDrawingBufferSize(
      w,
      h,
      Math.min(
        document.body.classList.contains('studying')
          ? Math.min(1.65, Math.sqrt(5300000 / (w * h)))
          : baseline * m.scale,
        max / w,
        max / h
      )
    )
  }
  function apply(scale) {
    m.scale = scale
    resize()
  }
  function select(q, automatic) {
    m.auto = automatic
    quality = q
    cooldown = performance.now() + 4000
    average = budget = 0
    apply(1)
  }
  function begin(i) {
    active = !disabled && !pending && (m.profile || i % 15 === 0)
    if (active) timer.begin()
  }
  function end(t, i, elapsed, paused) {
    m.cpu = performance.now() - t
    if (active) {
      pending = true
      timer
        .end()
        .then((r) => {
          if (!r) {
            disabled = true
            return
          }
          m.gpu = r.delta
          m.samples++
        })
        .catch(() => {
          disabled = true
          m.gpu = null
        })
        .finally(() => (pending = false))
    }
    if (!m.auto || paused || t < cooldown || document.hidden || m.profile || i % 15) return
    const ms = m.gpu ?? elapsed
    average = average ? 0.85 * average + 0.15 * ms : ms
    const deadline = 1000 / m.target
    budget =
      average > deadline * 1.26
        ? Math.max(0, budget) + 1
        : average < deadline * (m.gpu === null ? 1.05 : 0.78)
          ? Math.min(0, budget) - 1
          : 0
    if (budget > 6 || budget < -16) {
      const next = T.MathUtils.clamp(Math.round(m.scale * 10 - Math.sign(budget)) / 10, 0.7, 1)
      if (next !== m.scale) apply(next)
      budget = 0
      cooldown = t + 4500
    }
  }
  return { m, begin, end, select, fit }
}

// Anchor the shadow camera to the moving hull. World-space rounding
// would jump a texel every time the ship sailed across a grid line.
export function stabilize(sun) {
  const axis = new T.Vector3()
  const size = uniform(sun.shadow.mapSize)
  const filterWidth = uniform(1.26)
  // Fixed separable tent weights, with bilinear depth comparison at each tap.
  // No screen-space random rotation on narrow window bars or bright jambs.
  sun.shadow.filterNode = ({ depthTexture, shadowCoord }) => {
    let sum = float(0)
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        const uv = shadowCoord.xy.add(vec2(x, y).mul(filterWidth).div(size))
        const w = (x ? 1 : 2) * (y ? 1 : 2)
        sum = sum.add(
          texture(depthTexture, uv)
            .compare(shadowCoord.z)
            .mul(w / 16)
        )
      }
    return sum
  }
  let last = ''
  sun.shadow.autoUpdate = false
  sun.shadow.camera.layers.enable(2)
  return (running, cut, flags) => {
    const target = sun.target.position,
      shadow = sun.shadow
    axis.subVectors(sun.position, target).normalize()
    filterWidth.value = shadow.camera.right === 40 ? 0.38 : 1.26
    const pitch = (2 * shadow.camera.right) / shadow.mapSize.x
    const key = [pitch, ...axis.toArray(), ...target.toArray(), cut, flags].join(',')
    shadow.needsUpdate = !!running || key !== last || shadow.needsUpdate
    last = key
    return shadow.needsUpdate
  }
}
