// A small projected light at each muzzle and touch hole, then a patch of
// aerated water at the impact. Reconstruct the *visible* surface from the
// same depth copy as the smoke. The spreading rings follow the real wave
// surface, without a second sea mesh or continuous work in the sea shader.
import * as T from 'three/webgpu'
import {
  Fn,
  If,
  Discard,
  attribute,
  texture,
  varying,
  vec3,
  vec4,
  exp,
  length,
  abs,
  dot,
  max,
  cross,
  dFdx,
  dFdy,
  normalize,
  smoothstep,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cameraPosition,
  cameraNear,
  cameraFar,
  positionGeometry,
  perspectiveDepthToViewZ,
} from 'three/tsl'
import { S, rigSun, cloudNoise } from './sky.js'

function markMaterial(depth, rafts) {
  const mat = new T.MeshBasicNodeMaterial({
    transparent: true,
    fog: false,
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  })
  mat.name = 'Flash spill and impact foam'
  const place = attribute('markBound', 'vec4')
  const position = place.xyz.add(positionGeometry.mul(place.w))
  mat.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(position, 1)))
  const bound = varying(place),
    shell = varying(position),
    state = varying(attribute('markState', 'vec4'))
  mat.colorNode = Fn(() => {
    const ray = normalize(shell.sub(cameraPosition)).toVar()
    const sceneZ = perspectiveDepthToViewZ(depth.r, cameraNear, cameraFar).negate()
    const cos = max(0.001, cameraViewMatrix.mul(vec4(ray, 0)).z.negate())
    const p = cameraPosition
      .sub(bound.xyz)
      .add(ray.mul(sceneZ.div(cos)))
      .toVar()
    // Derivatives must be evaluated before the divergence at the boundary.
    const dx = dFdx(p).toVar(),
      dy = dFdy(p).toVar()
    const normal = cross(dx, dy).toVar()
    const r2 = dot(p, p).toVar()
    Discard(r2.greaterThan(bound.w.mul(bound.w)))
    const age = state.x,
      gain = state.y
    const color = vec4(0).toVar()
    If(gain.greaterThan(0), () => {
      // Face the normal towards the eye, and confine illumination to the
      // firing deck. No permanent point lights or extra shadow maps.
      const n = normal.mul(dot(normal, ray).greaterThan(0).select(-1, 1))
      const incidence = dot(n, p).negate().div(dot(n, n).mul(r2).max(1e-14).sqrt()).clamp(0, 1)
      const edge = r2.div(bound.w.mul(bound.w)).oneMinus()
      const tier = smoothstep(0.85, 1.61, abs(p.y)).oneMinus()
      const bounce = incidence.mul(0.77).add(0.23).mul(tier).mul(edge.mul(edge))
      const energy = gain.mul(bounce).div(r2.add(0.25)).min(2.1)
      color.assign(vec4(vec3(1, 0.365, 0.081).mul(energy), 0))
    }).Else(() => {
      const patch = p.xz.sub(state.zw.mul(age.mul(0.8))).toVar()
      const radius = age.mul(3.1).add(0.29).div(age.mul(0.36).add(1)).toVar()
      const noise = cloudNoise(vec3(patch.x, age.mul(0.23), patch.y).mul(0.245)).toVar()
      const film = texture(rafts, patch.mul(0.31).add(noise.rg.mul(0.07)))
        .grad(dx.xz.mul(0.31), dy.xz.mul(0.31))
        .toVar()
      const distance = length(patch).add(noise.r.sub(0.5).mul(0.91)).add(film.r.sub(0.5).mul(0.27)).toVar()
      const ring = smoothstep(0.03, 0.31, abs(distance.sub(radius))).oneMinus()
      const inner = smoothstep(0.61, 0.98, distance.div(radius)).oneMinus()
      const foam = smoothstep(
        0.87,
        1.72,
        noise.r.mul(0.42).add(noise.g.mul(0.68)).add(film.g).add(film.r.mul(0.65))
      )
      const opacity = ring
        .mul(0.76)
        .add(inner.mul(exp(age.mul(-1.3))))
        .min(1)
        .mul(foam)
        .mul(smoothstep(0.15, 2.7, age).oneMinus())
        .mul(smoothstep(3, 5, abs(p.y)).oneMinus())
        .toVar()
      const light = S.hor.mul(0.54).add(S.zen.mul(0.46)).add(rigSun.mul(0.22)).mul(S.eye)
      color.assign(vec4(light.mul(vec3(0.85, 0.94, 0.97)).mul(opacity), opacity))
    })
    return color
  })()
  return mat
}

const limit = 416
export function makeMarks(depth, sphere, rafts) {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', sphere.attributes.position)
  g.setIndex(sphere.index)
  const attr = () =>
    new T.InstancedBufferAttribute(new Float32Array(4 * limit), 4).setUsage(T.DynamicDrawUsage)
  const center = attr(),
    state = attr()
  g.setAttribute('markBound', center)
  g.setAttribute('markState', state)
  g.instanceCount = 0
  const marks = new T.Mesh(g, markMaterial(depth, rafts))
  marks.name = 'Shot spill'
  marks.visible = false
  marks.frustumCulled = false
  marks.renderOrder = 4.25
  const instances = [],
    bound = new T.Sphere()
  function add(p, radius, gain, lock = false, dir = null) {
    if (instances.length === limit) instances.shift()
    instances.push({ p, radius, gain, lock, dir, age: 0, life: gain ? 0.25 : 2.7 })
  }
  marks.flash = (p, d, vent) => {
    add(p.clone().addScaledVector(d, 0.48), 3.5, 3.2)
    if (vent) add(vent.clone(), 1.4, 0.43, true)
  }
  marks.strike = (p, d) => add(p.clone(), 6.7, 0, false, d.clone())
  marks.advance = (dt) => {
    let count = 0
    for (const q of instances) {
      q.age += dt
      if (q.age < q.life) instances[count++] = q
    }
    instances.length = count
    if (!count) {
      marks.visible = false
      g.instanceCount = 0
    }
    return count
  }
  marks.active = () => instances.length > 0
  marks.prepare = (frustum, world) => {
    let n = 0
    for (const q of instances) {
      bound.center.copy(q.p)
      if (q.lock) bound.center.applyMatrix4(world)
      bound.radius = q.radius
      if (!frustum.intersectsSphere(bound)) continue
      const p = bound.center
      center.setXYZW(n, p.x, p.y, p.z, q.radius)
      state.setXYZW(n++, q.age, q.gain ? q.gain * Math.exp(-q.age * 14) : 0, q.dir?.x ?? 0, q.dir?.z ?? 0)
    }
    g.instanceCount = n
    marks.visible = n > 0
    if (n)
      for (const a of [center, state]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * 4)
        a.needsUpdate = true
      }
  }
  return marks
}
