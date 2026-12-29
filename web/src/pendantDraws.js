// Share a draw across the hanging lanterns. The iron, painted brass and
// candle furniture are unique and have baked light in their original hull
// coordinates. Keep every vertex, including its original shading inputs.
// Only the position and normal that move with each hook use the matrix.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { behindShell } from './hold.js'
import * as T from 'three/webgpu'
import { attribute, Fn, normalLocal, positionGeometry, uniformArray, vec4 } from 'three/tsl'

function drawMaterial(source, frames) {
  const m = source.clone()
  m.maskNode = null
  // The local bounce and daylight terms use a per-material light model.
  m.setupLightingModel = source.setupLightingModel.bind(source)
  const joint = attribute('hookIndex', 'float')
  m.positionNode = Fn(() => {
    const frame = frames.element(joint.toInt())
    normalLocal.assign(frame.mul(vec4(normalLocal, 0)).xyz)
    return frame.mul(vec4(positionGeometry, 1)).xyz
  })()
  return m
}

function drawGroup(body, slots, frames) {
  const source = slots[0].piece
  const g = mergeGeometries(slots.map((s) => s.piece.geometry))
  if (!g) return
  const joints = new Float32Array(g.attributes.position.count)
  let offset = 0,
    cursor = 0
  const Index = joints.length < 65536 ? Uint16Array : Uint32Array
  for (const s of slots) {
    const { position } = s.piece.geometry.attributes
    joints.fill(s.joint, offset, offset + position.count)
    const count = (s.piece.geometry.index || position).count
    s.ids = g.index
      ? g.index.array.slice(cursor, cursor + count)
      : Index.from({ length: count }, (_, i) => offset + i)
    offset += position.count
    cursor += count
  }
  g.setAttribute('hookIndex', new T.BufferAttribute(joints, 1))
  g.setIndex(new T.BufferAttribute(new Index(cursor), 1))
  const mesh = new T.Mesh(g, drawMaterial(source.material, frames))
  mesh.name = 'Pendant fittings'
  mesh.frustumCulled = false
  mesh.receiveShadow = source.receiveShadow
  mesh.userData.drawOnly = true
  mesh.visible = false
  mesh.raycast = () => {}
  body.add(mesh)
  // The cutaway uses masks on the original materials. Reuse those draws
  // for section views, including their original shadow and clipping rules.
  let previous
  return (cut) => {
    if (cut !== previous) {
      previous = cut
      for (const s of slots) s.piece.layers.set(cut ? 0 : 2)
      mesh.visible = !cut && g.drawRange.count > 0
    }
    if (cut) return
    let changed = false
    for (const s of slots) {
      const active = s.light.visible && s.piece.visible
      if (active !== s.active) changed = true
      s.active = active
    }
    if (!changed) return
    let n = 0
    for (const s of slots)
      if (s.active) {
        g.index.array.set(s.ids, n)
        n += s.ids.length
      }
    g.setDrawRange(0, n)
    mesh.visible = n !== 0
    if (n) {
      g.index.clearUpdateRanges()
      g.index.addUpdateRange(0, n)
      g.index.needsUpdate = true
    }
  }
}

export function pendantDraws(body, lamps, pack) {
  if (!lamps.length || lamps.length > 128) return
  const matrices = lamps.map(() => new T.Matrix4())
  const frames = uniformArray(matrices, 'mat4')
  const groups = new Map()
  const lights = lamps.map(({ hook, obj }, joint) => {
    const light = { hook, obj, box: new T.Box3(), matrix: matrices[joint], optics: [] }
    for (const piece of obj.children) {
      if (!piece.isMesh || piece.castShadow || piece.children.length || piece.layers.mask !== 1) continue
      piece.updateMatrix()
      if (!piece.matrix.equals(identity)) continue
      const g = piece.geometry
      if (piece.material.transparent) {
        // Keep individual sort order. Bound glass as well as the flame's
        // maximum displacement (0.213 * source height in optics.js).
        const source = g.attributes.source
        if (piece.material.positionNode && !source) continue
        if (!g.boundingBox) g.computeBoundingBox()
        const pane = g.boundingBox.clone()
        if (source) {
          let h = 0
          for (let i = 0; i < source.count; i++) h = Math.max(h, Math.abs(source.getW(i)))
          pane.expandByScalar(h * 0.22)
        }
        light.box.union(pane)
        light.optics.push(piece)
        continue
      }
      if (!piece.material.isMeshStandardNodeMaterial || piece.material.positionNode) continue
      pack?.(g)
      if (!g.boundingBox) g.computeBoundingBox()
      light.box.union(g.boundingBox)
      const format = Object.entries(g.attributes)
        .map(([k, a]) => [k, a.itemSize, a.array.constructor.name, a.normalized].join(':'))
        .join(',')
      const key = [piece.material.id, piece.receiveShadow, !!g.index, format].join('/')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push({ light, joint, piece })
    }
    return light
  })
  const updates = [...groups.values()]
    .filter((s) => s.length > 2)
    .map((s) => drawGroup(body, s, frames))
    .filter(Boolean)
  const box = new T.Box3(),
    p = new T.Vector3(),
    e = new T.Vector3()
  return (eye, cut, blocked, frustum) => {
    if (!cut)
      for (const light of lights) {
        const { hook, obj, matrix } = light
        hook.updateMatrix()
        obj.updateMatrix()
        matrix.multiplyMatrices(hook.matrix, obj.matrix)
        box.copy(light.box).applyMatrix4(matrix)
        box.getCenter(p)
        box.getSize(e).multiplyScalar(0.5)
        light.visible =
          hook.visible &&
          obj.visible &&
          frustum.intersectsBox(box) &&
          !behindShell(eye, box, cut) &&
          !blocked(p.x, p.y, p.z, e.x, e.y, e.z)
      }
    for (const light of lights)
      for (const piece of light.optics) piece.layers.set(cut || light.visible ? 0 : 2)
    for (const update of updates) update(cut)
  }
}
const identity = new T.Matrix4()
