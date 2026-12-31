import * as T from 'three/webgpu'

// The space between the planking and the lining is solid timber to a visitor.
// A camera inside it sees black, whatever fittings pass through.
// inner and outer give the half breadth of each skin, or 0 at an opening.
export function insideWall(inner, outer, { x, y, z }) {
  const side = Math.sign(z) || 1
  const b = outer(x, y, side)
  if (!b || Math.abs(z) >= b) return false
  const a = inner(x, y, side)
  if (a) return Math.abs(z) > a
  // Past the ends of the lining the bow and the tuck are solid. Elsewhere a
  // gap in it is an opening. The beakhead above has no lining either.
  if (y > 6.5) return false
  const end = Math.sign(x)
  for (let d = 0.2; d <= 4; d += 0.2) if (inner(x + end * d, y, side)) return false
  return Math.abs(x) > 22
}

// skins lists the meshes that carry the planking and the lining.
export function wallCore(body, inner, outer, skins) {
  const black = new T.MeshBasicNodeMaterial({ color: 0, side: T.BackSide, fog: false })
  // Just beyond the camera's near plane, so it hides everything else.
  const box = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 0.16), black)
  box.name = 'Wall core'
  box.frustumCulled = false
  box.raycast = () => {}
  box.visible = false
  body.add(box)
  // The bow and the tuck have no lining to measure. Their backs are black too.
  const bounds = new T.Box3()
  const backs = skins.map((skin) => {
    const mesh = new T.Mesh(skin.geometry, black)
    mesh.name = 'Wall back'
    mesh.raycast = () => {}
    mesh.visible = false
    skin.geometry.computeBoundingBox()
    bounds.union(skin.geometry.boundingBox)
    skin.add(mesh)
    return mesh
  })
  return (eye, cut) => {
    box.visible = !cut && insideWall(inner, outer, eye)
    if (box.visible) box.position.copy(eye)
    const near = !cut && bounds.containsPoint(eye)
    for (const mesh of backs) mesh.visible = near
  }
}
