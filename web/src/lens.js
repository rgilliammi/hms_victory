import {
  mrt,
  output,
  velocity,
  normalView,
  roughness,
  metalness,
  vec4,
  uniform,
  mix,
  smoothstep,
} from 'three/tsl'
import { Vector3, Quaternion } from 'three/webgpu'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { ssr } from 'three/addons/tsl/display/SSRNode.js'

// Keep the default 4x MSAA path free of extra render targets. The optional
// pipeline packs view normals and roughness in one half-float attachment.
export function lens(sp, scene, camera, mode) {
  const { temporal, reflect } = mode
  const col = sp.getTextureNode(),
    depth = sp.getTextureNode('depth')
  if (!temporal && !reflect) return { color: col, tick() {} }
  const cut = uniform(1),
    zero = vec4(0, 0, 1, 1)
  const motion = (moving, metal) => vec4(mix(velocity.xy, vec4(4, 4, 0, 0).xy, cut), moving, metal)
  sp.setMRT(mrt({ output, velocity: motion(1, 0), surface: zero }))
  const materials = new Set()
  scene.traverse((o) => {
    const m = o.material
    if (!m || !o.isMesh || materials.has(m) || !m.isNodeMaterial) return
    materials.add(m)
    // Packed streams reorder instances and procedural vertices have no previous
    // simulation sample. Mark these pixels for a current-frame resolve.
    const moving =
      o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || !!m.positionNode || m.transparent
    const solid = m.isMeshStandardNodeMaterial && !m.transparent
    m.mrtNode = mrt({
      surface: solid ? vec4(normalView, roughness) : zero,
      velocity: motion(moving ? 1 : 0, solid ? metalness : 0),
    })
  })
  const surface = sp.getTextureNode('surface'),
    speed = sp.getTextureNode('velocity')
  let beauty = col,
    mirror
  if (reflect) {
    mirror = ssr(col, depth, surface, {
      camera,
      roughnessNode: surface.w,
      reflectNonMetals: true,
      binaryRefine: true,
    })
    mirror.resolutionScale = 0.5
    mirror.quality.value = 0.46
    mirror.maxDistance.value = 18
    mirror.thickness.value = 0.095
    mirror.maxLuminance.value = 4
    mirror.screenEdgeFade.value = 0.15
    // Preserve the analytic windows and environment wherever the trace misses.
    const amount = smoothstep(0.56, 0.18, surface.w).mul(speed.w.mul(0.25).add(0.165))
    beauty = vec4(col.rgb.mul(mirror.a.mul(amount).oneMinus()).add(mirror.rgb.mul(amount)), col.a)
  }
  if (temporal) {
    const resolved = traa(beauty, depth, speed, camera)
    resolved.maxVelocityLength = 54
    resolved.depthThreshold = 0.00025
    beauty = mix(resolved, beauty, speed.z.max(cut))
  }
  const prev = new Vector3(),
    orientation = new Quaternion()
  let key = '',
    reset = 2
  return {
    color: beauty,
    mirror,
    water(ocean) {
      if (!reflect) return
      ocean.material.mrtNode = mrt({
        surface: vec4(ocean.reflectionNormal, 0.29),
        velocity: motion(1, 0.62),
      })
    },
    tick(stamp) {
      if (
        stamp !== key ||
        prev.distanceToSquared(camera.position) > 1 ||
        Math.abs(orientation.dot(camera.quaternion)) < 0.975
      )
        reset = 2
      cut.value = reset > 0 ? 1 : 0
      reset = Math.max(0, reset - 1)
      key = stamp
      orientation.copy(camera.quaternion)
      prev.copy(camera.position)
    },
  }
}
