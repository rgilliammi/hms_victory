// The carry bounds are measured over each object's complete home mesh
// in group space. Follow the object when lifted or turned. Only change
// the eye pass. Shadows, physics and picking still need the original.
export function propSight(props) {
  const entries = []
  for (const { group, half } of props) {
    const parts = []
    group.traverse((o) => {
      // Omit already batched objects (pewter), and surfaces such as
      // sloshing wine which can move outside their CPU vertices.
      if (o.isMesh && o.layers.mask === 1 && !o.material?.positionNode) parts.push(o)
    })
    if (parts.length) entries.push({ group, half, parts, hidden: false })
  }
  return (blocked, cut) => {
    let culled = 0
    for (const item of entries) {
      const { group, half: h, parts } = item
      group.updateMatrix()
      const m = group.matrix.elements
      const extent = (axis) =>
        h.x * Math.abs(m[axis]) + h.y * Math.abs(m[axis + 4]) + h.z * Math.abs(m[axis + 8]) + 0.012
      const hidden = !cut && blocked(m[12], m[13], m[14], extent(0), extent(1), extent(2))
      if (hidden) culled += parts.length
      if (item.hidden === hidden) continue
      for (const part of parts) part.layers.set(hidden ? 2 : 0)
      item.hidden = hidden
    }
    return culled
  }
}
