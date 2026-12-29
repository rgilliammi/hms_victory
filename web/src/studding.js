import { textureContext } from './texels.js'
import * as T from 'three/webgpu'

// The head follows the topsail yard, the foot follows the lower yard.
// Use each spar's own bone so bracing and lowering never detach the corners.
export function studding(ship, bones) {
  const timber = new T.MeshStandardMaterial({ color: 0x704327, roughness: 0.77 })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = textureContext(canvas)
  ctx.fillStyle = '#e7dac0'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 512; i++) {
    ctx.fillStyle =
      'rgba(90,56,26,' + (i % 64 === 0 ? 0.29 : i % 64 < 4 ? 0.12 : 0.04 + 0.035 * Math.sin(i * 45)) + ')'
    ctx.fillRect(i, 0, 1, 512)
  }
  ctx.strokeStyle = '#af936d'
  ctx.lineWidth = 7
  ctx.strokeRect(0, 0, 512, 512)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const cloth = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.96 })
  const sheets = []
  for (const m of ship.J.masts.filter((m) => m.name !== 'mizzen'))
    for (const sign of [-1, 1]) {
      const group = new T.Group()
      group.name = m.name + ' studding sail ' + sign
      ship.rig.add(group)
      const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 16, 24), cloth)
      mesh.frustumCulled = false
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
      const edges = ['t', 'c'].map((key) => {
        const yard = m.yards[key],
          length = yard.L * 0.5
        const boom = new T.Mesh(new T.CylinderGeometry(0.055, 0.087, 1, 12), timber)
        group.add(boom)
        const at = (t) =>
          new T.Vector3(...yard.c).addScaledVector(new T.Vector3(...yard.u), sign * length * t)
        const bone = bones[ship.B[m.name + '_' + key]]
        const outer = key === 't' ? 1.38 : 1.32
        return () => {
          const start = at(0.79).applyMatrix4(bone),
            end = at(outer).applyMatrix4(bone)
          boom.position.lerpVectors(start, end, 0.5)
          boom.scale.y = start.distanceTo(end)
          boom.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.clone().sub(start).normalize())
          return [at(0.948).applyMatrix4(bone), end]
        }
      })
      sheets.push((enabled) => {
        const top = ship.sails[m.name + '_t']
        group.visible = ship.sails[m.name + '_course'].set > 0.96 && top.set > 0.96 && enabled
        if (!group.visible) return
        const [[a, b], [c, d]] = edges.map((f) => f())
        const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
        if (normal.x < 0) normal.negate()
        const p = mesh.geometry.attributes.position,
          v = new T.Vector3(),
          w = new T.Vector3()
        for (let j = 0; j <= 24; j++)
          for (let i = 0; i <= 16; i++) {
            const u = i / 16,
              t = j / 24
            v.lerpVectors(a, b, u).lerp(w.lerpVectors(c, d, u), t)
            const billow = Math.sin(Math.PI * t)
            v.addScaledVector(
              normal,
              billow * (0.68 + Math.sin(Math.PI * u) * 0.64 + 0.035 * Math.cos(u * 50)) * top.fill
            )
            p.setXYZ(j * 17 + i, v.x, v.y, v.z)
          }
        p.needsUpdate = true
        mesh.geometry.computeVertexNormals()
      })
    }
  return (enabled) => {
    for (const update of sheets) update(enabled)
  }
}
