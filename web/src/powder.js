import * as T from 'three/webgpu'
import {
  Fn,
  If,
  Loop,
  Break,
  Discard,
  attribute,
  varying,
  float,
  vec3,
  vec4,
  min,
  max,
  dot,
  normalize,
  smoothstep,
  exp,
  cameraPosition,
  cameraViewMatrix,
  cameraProjectionMatrix,
  cameraNear,
  cameraFar,
  positionGeometry,
  perspectiveDepthToViewZ,
  viewportDepthTexture,
  screenUV,
} from 'three/tsl'
import { S, rigSun, cloudNoise } from './sky.js'
import { makeMarks } from './shotMarks.js'
import { advance, capacity, discharge, shadeCloud } from './powderMotion.js'

// Use the sky's periodic 128³ field. One sample supplies billows, fine cells,
// broad distortion and wisps. Sample in an expanding parcel's own coordinates
// so the details move with it rather than turning to face the camera.
function powderMaterial(depth) {
  const mat = new T.MeshBasicNodeMaterial({
    // Keep the fraction of the opaque layer that is actually visible in
    // the spare alpha channel. Applying its contact shadows to smoke draws
    // the hull edges through even a completely opaque broadside.
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
    side: T.BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
  })
  mat.name = 'Black powder smoke'
  const a = attribute('cloudBound', 'vec4'),
    b = attribute('cloudState', 'vec4')
  const shell = a.xyz.add(positionGeometry.mul(a.w))
  mat.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(shell, 1)))
  const fragment = varying(shell),
    bound = varying(a),
    state = varying(b)
  mat.colorNode = Fn(() => {
    const ray = normalize(fragment.sub(cameraPosition)).toVar()
    const origin = cameraPosition.sub(bound.xyz).div(bound.w).toVar()
    const mid = dot(origin, ray).negate().toVar()
    const normal = origin.add(ray.mul(mid)).toVar()
    const half = max(0, float(1).sub(dot(normal, normal)))
      .sqrt()
      .toVar()
    const sceneZ = perspectiveDepthToViewZ(depth.r, cameraNear, cameraFar).negate()
    const cosine = max(0.001, cameraViewMatrix.mul(vec4(ray, 0)).z.negate())
    const start = max(0, mid.sub(half)).toVar()
    const end = min(mid.add(half), sceneZ.div(cosine.mul(bound.w))).toVar()
    Discard(end.lessThanEqual(start))
    const mass = state.x,
      seed = state.y,
      age = state.z,
      vent = state.w.lessThan(0),
      reach = state.w.max(0)
    const scatter = max(0, dot(ray, S.light))
    const sun = rigSun.mul(scatter.pow(4).mul(0.14).add(0.22)).mul(reach.mul(0.94).add(0.06)).toVar()
    const ambient = S.hor.mul(0.41).add(S.zen.mul(0.35)).mul(reach.mul(0.48).add(0.52)).toVar()
    const hot = vec3(3.5, 0.73, 0.11)
      .mul(exp(age.mul(-12)))
      .toVar()
    const drift = vec3(seed, seed.mul(0.37).sub(age.mul(0.042)), seed.mul(0.73).add(age.mul(0.014))).toVar()
    const light = S.light.mul(0.32).toVar()
    const ds = end.sub(start).div(10).toVar()
    const p = origin.add(ray.mul(start.add(ds.mul(0.5)))).toVar()
    const trans = float(1).toVar()
    const color = vec3(0).toVar()
    // Integrate front to back. The off-axis sample is a short shadow
    // towards the sun within this billow, not a second view-aligned ramp.
    Loop(10, () => {
      const coord = p.mul(0.335).add(drift).toVar()
      const noise = cloudNoise(coord).toVar()
      const r2 = dot(p, p).toVar()
      const body = noise.r.mul(0.77).add(noise.g.mul(0.59)).add(noise.b.mul(0.62)).add(noise.a.mul(0.3))
      const k = smoothstep(0.49, 0.98, body.sub(r2.mul(0.93)))
        .mul(smoothstep(0.61, 1, r2).oneMinus())
        .toVar()
      If(k.greaterThan(0.002), () => {
        const other = cloudNoise(coord.add(light.mul(0.335))).toVar()
        const q = p.add(light)
        const shade = smoothstep(0.24, 0.84, other.r.add(other.b.mul(0.78)).sub(dot(q, q).mul(0.84)))
        const lit = exp(shade.mul(mass).mul(-1.22)).mul(0.885).add(0.115)
        const sky = ambient.mul(p.y.mul(0.46).add(0.92))
        const lightIn = sun
          .mul(lit)
          .add(sky)
          .mul(vec3(0.97, 0.96, 0.93))
          .mul(S.eye)
        const diffuse = vent.select(sky, lightIn)
        const opacity = exp(mass.mul(k).mul(ds).negate()).oneMinus().toVar()
        color.addAssign(diffuse.add(hot).mul(opacity.mul(trans)))
        trans.mulAssign(opacity.oneMinus())
      })
      If(trans.lessThan(0.009), () => {
        Break()
      })
      p.addAssign(ray.mul(ds))
    })
    const alpha = trans.oneMinus()
    return vec4(color.div(alpha.max(0.0001)), alpha)
  })()
  return mat
}

// A conservative shell rasterises just the affected part of the screen.
// Draw back faces so the intersection remains valid from inside a billow.
export function makePowder(rafts) {
  const g = new T.InstancedBufferGeometry()
  const sphere = new T.SphereGeometry(1.07, 12, 8)
  g.setAttribute('position', sphere.attributes.position)
  g.setIndex(sphere.index)
  const attr = () =>
    new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  const center = attr(),
    state = attr()
  g.setAttribute('cloudBound', center)
  g.setAttribute('cloudState', state)
  g.instanceCount = 0
  // Copy the existing opaque depth only while a shot is in view. A
  // float destination matches the desktop renderer's reversed depth
  // on both the MSAA and single-sample pipelines.
  const depth = viewportDepthTexture(screenUV, null, new T.DepthTexture(1, 1, T.FloatType))
  const mesh = new T.Mesh(g, powderMaterial(depth))
  mesh.marks = makeMarks(depth, sphere, rafts)
  mesh.name = 'Powder cloud'
  mesh.frustumCulled = false
  mesh.renderOrder = 4.5
  mesh.visible = false
  const list = [],
    sweep = [],
    seen = []
  let elapsed = 0
  const sphereTest = new T.Sphere(),
    frustum = new T.Frustum(),
    vp = new T.Matrix4()
  mesh.shot = (p, d, ship, wind, vent) => {
    mesh.marks.flash(p, d, vent)
    discharge(list, p, d, ship, wind, vent)
    advance(list, 0)
  }
  mesh.advance = (dt) => {
    const count = advance(list, dt)
    const marks = mesh.marks.advance(dt)
    if (!count) {
      sweep.length = seen.length = g.instanceCount = 0
      mesh.visible = false
      elapsed = 0
      return marks
    }
    elapsed += dt
    if (elapsed >= 0.08) {
      shadeCloud(list, S.light.value, sweep)
      elapsed %= 0.08
    }
    const ease = -Math.expm1(-dt * 15)
    for (const q of list) q.sun += (q.target - q.sun) * ease
    return count
  }
  mesh.prepare = (camera, world) => {
    seen.length = 0
    if (list.length || mesh.marks.active()) {
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(vp, camera.coordinateSystem, camera.reversedDepth)
      mesh.marks.prepare(frustum, world)
      for (const q of list) {
        sphereTest.center.copy(q.center)
        if (q.lock) sphereTest.center.applyMatrix4(world)
        sphereTest.radius = q.radius
        if (!frustum.intersectsSphere(sphereTest)) continue
        q.distance = sphereTest.center.distanceToSquared(camera.position)
        seen.push(q)
      }
    }
    mesh.visible = seen.length > 0
    g.instanceCount = seen.length
    if (!seen.length) return
    seen.sort((a, b) => b.distance - a.distance)
    for (let i = 0; i < seen.length; i++) {
      const q = seen[i],
        p = sphereTest.center.copy(q.center)
      if (q.lock) p.applyMatrix4(world)
      center.setXYZW(i, p.x, p.y, p.z, q.radius)
      state.setXYZW(i, q.density, q.seed, q.age, q.lock ? -1 : q.sun)
    }
    for (const a of [center, state]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, seen.length * 4)
      a.needsUpdate = true
    }
  }
  return mesh
}
