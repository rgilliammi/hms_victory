// Deep-water residual around the steady tow solution. Each Fourier mode
// advances height and surface potential with the exact linear oscillator.
// The window follows translation only. Old crests do not turn with the bow.
import * as T from 'three/webgpu'
import {
  Fn,
  instancedArray,
  instanceIndex,
  float,
  vec2,
  vec4,
  uniform,
  texture,
  textureStore,
  uvec2,
  dot,
  step,
  exp,
  cos,
  sin,
  length,
  smoothstep,
  max,
  abs,
} from 'three/tsl'

export function dispersive(W, stx, stage, cm) {
  const n = 128,
    count = n * n,
    span = 128
  const surface = stx(n)
  surface.generateMipmaps = false
  surface.minFilter = T.LinearFilter
  const modes = instancedArray(count, 'vec4'),
    a = instancedArray(count, 'vec4'),
    b = instancedArray(count, 'vec4')
  const centre = uniform(new T.Vector2()),
    advance = uniform(new T.Vector4()),
    load = uniform(new T.Vector4())
  const cis = (t) => vec2(cos(t), sin(t))
  const evolve = Fn(() => {
    const i = instanceIndex,
      q = vec2(float(i.mod(n)), float(i.div(n)))
    const k = q.sub(step(vec2(n / 2), q).mul(n)).mul((2 * Math.PI) / span)
    const r = length(k).max(0.00001),
      omega = r.mul(9.81).sqrt()
    const dt = advance.z,
      theta = omega.mul(dt)
    const rot = cis(dot(k, advance.xy))
      .mul(exp(r.mul(-0.12).sub(0.29).mul(dt)))
      .mul(advance.w)
    const old = modes.element(i).toVar()
    const h = cm(old.xy, rot),
      p = cm(old.zw, rot)
    const local = W.ship.mul(vec4(1, 0, 0, 0)).xz
    const fore = dot(k, local),
      side = dot(k, vec2(local.y.negate(), local.x))
    // Pressure impulses on the forefoot, quarter and two shoulders.
    // A Gaussian footprint has a closed form transform. Remove the mean.
    const pulse = cis(fore.mul(-26))
      .mul(load.x)
      .add(cis(fore.mul(24)).mul(load.y))
      .add(cis(fore.mul(-16)).mul(vec2(0, sin(side.mul(7)).mul(load.z))))
      .add(vec2(0, sin(side.mul(8)).mul(load.w)))
      .mul(exp(r.mul(r).mul(-1.18)))
      .mul((2 * Math.PI * 2.36) / (span * span))
      .mul(smoothstep(0.02, 0.28, r))
      .mul(smoothstep(3, 2, r))
      .mul(dt)
    const forced = p.add(pulse)
    const next = h.mul(cos(theta)).add(forced.mul(sin(theta)).mul(r.div(omega)))
    const pot = forced.mul(cos(theta)).sub(h.mul(sin(theta)).mul(float(9.81).div(omega)))
    modes.element(i).assign(vec4(next, pot))
    a.element(i).assign(vec4(next, vec2(0)))
  })().compute(count)
  const passes = [evolve]
  let src = a,
    dst = b
  for (const col of [false, true])
    for (let m = 1; m < n; m *= 2) {
      passes.push(stage(src, dst, m, col, n, 1))
      ;[src, dst] = [dst, src]
    }
  passes.push(
    Fn(() => {
      const i = instanceIndex
      textureStore(
        surface,
        uvec2(i.mod(n), i.div(n)),
        vec4(src.element(i).x.clamp(-0.36, 0.36), 0, 0, 1)
      ).toWriteOnly()
    })().compute(count)
  )
  const enabled = uniform(0)
  let prev = null,
    elapsed = 0
  const cap = (x) => Math.max(-1, Math.min(1, x))
  return {
    sample(point) {
      const uv = point.sub(centre).div(span)
      return texture(surface, uv.add(0.5 / n))
        .level(0)
        .r.mul(enabled)
        .mul(smoothstep(0.49, 0.31, max(abs(uv.x), abs(uv.y))))
    },
    step(renderer, ship, dt, level) {
      if (level === 0 || !W.localWater.value) {
        prev = null
        enabled.value = elapsed = 0
        return
      }
      elapsed += dt
      if (prev && elapsed < 1 / (level === 2 ? 40 : 24)) return
      const t = Math.min(0.15, elapsed)
      elapsed = 0
      const e = W.ship.value.elements
      const now = [ship.x, ship.z, ship.y, e[1], e[9], Math.atan2(-e[2], e[0]), W.speed.value]
      const delta = now.map((x, i) => (prev ? x - prev[i] : 0))
      const reset = !prev || Math.hypot(delta[0], delta[1]) > 8
      prev = now
      centre.value.set(ship.x, ship.z)
      advance.value.set(delta[0], delta[1], t, reset ? 0 : 1)
      const accel = cap(delta[6] / t),
        turn = cap((Math.sin(delta[5]) * 23) / t)
      const impact = W.slam.value
      load.value.set(
        -3 * cap((delta[2] + 26 * delta[3]) / t) + 1.8 * accel + 1.35 * (impact.x + impact.y),
        3 * cap((delta[2] - 24 * delta[3]) / t) - 1.5 * accel,
        3 * turn + 2 * (impact.x - impact.y),
        3 * cap((delta[4] * 8) / t)
      )
      if (reset) load.value.set(0, 0, 0, 0)
      renderer.compute(passes)
      enabled.value = 1
    },
    read: (renderer) => renderer.getArrayBufferAsync(src.value),
  }
}
