// Linear shallow-water perturbations riding on top of the offshore FFT.
// X is elevation, YZ horizontal velocity, W unresolved shear. No CPU readback.
import * as THREE from 'three/webgpu'
import {
  Fn,
  If,
  abs,
  float,
  instanceIndex,
  instancedArray,
  int,
  max,
  smoothstep,
  texture,
  textureStore,
  uint,
  uniform,
  uvec2,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { LS } from './spectrum.js'
import { patchStep } from './wake.js'

export function pressurePatch(W, wetBeam, stx, swell) {
  const n = 256,
    span = 96,
    cell = span / n
  const surface = stx(n)
  surface.wrapS = surface.wrapT = THREE.ClampToEdgeWrapping
  surface.minFilter = THREE.LinearFilter
  surface.generateMipmaps = false
  const center = uniform(new THREE.Vector2()),
    shift = uniform(new THREE.Vector2()),
    rates = uniform(new THREE.Vector3())
  const buffers = [instancedArray(n * n, 'vec4'), instancedArray(n * n, 'vec4')]
  const build = (i, move) =>
    Fn(() => {
      const x = int(instanceIndex.mod(n)),
        y = int(instanceIndex.div(n))
      const sx = move ? x.add(int(shift.x)) : x,
        sy = move ? y.add(int(shift.y)) : y
      const state = vec4(0).toVar()
      If(
        sx
          .greaterThan(0)
          .and(sx.lessThan(n - 1))
          .and(sy.greaterThan(0))
          .and(sy.lessThan(n - 1)),
        () => {
          const get = (dx, dy) => buffers[i].element(uint(sy.add(dy).mul(n).add(sx.add(dx))))
          const q = get(0, 0),
            e = get(1, 0),
            w = get(-1, 0),
            a = get(0, 1),
            b = get(0, -1)
          const dx = e.sub(w),
            dz = a.sub(b),
            div = dx.y.add(dz.z),
            curl = dx.z.sub(dz.y)
          // Rusanov flux, equivalent depth c²/g. Damping layer at the open boundary.
          const lap = e.add(w).add(a).add(b).sub(q.mul(4))
          const offset = vec2(float(x), float(y))
            .add(0.5)
            .sub(n / 2)
            .mul(cell)
          const wp = offset.add(center)
          const l = W.shipInv.mul(vec4(wp.x, 0, wp.y, 1)).xyz
          const dt = rates.x
          state.assign(
            q
              .add(lap.mul(rates.y))
              .sub(vec4(div.mul(3.2 ** 2 / 9.81), dx.x.mul(9.81), dz.x.mul(9.81), 0).mul(rates.z))
          )
          state.w.addAssign(abs(curl).add(max(div.negate(), 0)).mul(dt.mul(2)))
          If(abs(l.x).lessThan(31).and(abs(l.z).lessThan(13)), () => {
            const gap = abs(l.z).sub(wetBeam(l.x, l.y))
            const rim = smoothstep(0, 1.9, abs(gap.sub(0.56))).oneMinus()
            const head = smoothstep(10, 26, l.x).mul(smoothstep(27, 29, l.x).oneMinus())
            const aft = smoothstep(10, 27, l.x.negate()).mul(smoothstep(27, 30, l.x.negate()).oneMinus())
            const wash = texture(swell, wp.div(LS[0]).add(0.5 / 256))
              .level(0)
              .y.add(l.y)
              .mul(0.85)
              .add(1)
              .clamp(0.16, 1.8)
            const drive = rim.mul(W.speed.clamp(0, 6)).mul(dt).mul(wash)
            const side = W.ship.mul(vec4(0, 0, l.z.sign(), 0)).xz
            const impulse = head.sub(aft.mul(0.54)).mul(drive)
            state.xyz.addAssign(vec3(impulse.mul(0.25), side.mul(impulse.mul(1.52))))
            state.mulAssign(gap.add(1.25).clamp(0, 1).mul(0.92).add(0.08))
          })
          const border = smoothstep(38, 47, max(abs(offset.x), abs(offset.y)))
          state.mulAssign(vec4(0.58, 0.45, 0.45, 1.35).add(border.mul(20)).mul(dt.negate()).exp())
          state.assign(state.clamp(vec4(-0.52, -1.65, -1.65, 0), vec4(0.52, 1.65, 1.65, 1)))
        }
      )
      buffers[1 - i].element(instanceIndex).assign(state)
      textureStore(surface, uvec2(uint(x), uint(y)), state).toWriteOnly()
    })().compute(n * n)
  const passes = [
    [build(0, true), build(1, true)],
    [build(0, false), build(1, false)],
  ]
  let tick = 0,
    active = false
  return {
    read: (renderer) => renderer.getArrayBufferAsync(buffers[tick & 1].value),
    sample(p) {
      return texture(surface, p.sub(center).div(span).add(0.5)).level(0).mul(W.localWater)
    },
    step(renderer, ship, dt) {
      if (!W.localWater.value) {
        active = false
        return
      }
      const [steps, t, diff, grad] = patchStep(dt, cell)
      const x = Math.round(ship.x / cell),
        z = Math.round(ship.z / cell)
      shift.value.set(
        active ? x - Math.round(center.value.x / cell) : n,
        z - Math.round(center.value.y / cell)
      )
      center.value.set(x * cell, z * cell)
      rates.value.set(t, diff, grad)
      for (let j = 0; j < steps; j++) renderer.compute(passes[j ? 1 : 0][tick++ & 1])
      active = true
    },
  }
}
