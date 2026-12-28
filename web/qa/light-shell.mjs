// Run inside the production viewer. Retain the loaded structure including
// shut-out sectors, open ports, truck carriages and fitted joinery. Ignore
// glazing, moving rigging and light sources. Quantization is one millimetre.
export async function lightShell() {
  const { ship } = window.victory
  const local = ship.root.matrixWorld.clone().invert()
  const toShip = local.clone()
  const V = () => ship.body.position.clone()
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, V)
  const labels = new Map(Object.entries(ship.materials).map(([k, v]) => [v, k]))
  const faces = new Int16Array(10 * 65536),
    cached = []
  const kinds = []
  let fill = 0,
    total = 0
  const stats = {}
  async function emit() {
    const part = new Uint8Array(faces.buffer, 0, fill * 2)
    let data = ''
    for (let i = 0; i < part.length; i += 8192) data += String.fromCharCode(...part.subarray(i, i + 8192))
    await window.shellPart(btoa(data))
    fill = 0
  }
  ship.body.traverseVisible((o) => {
    if (o.userData.drawOnly) return
    if (
      !o.isMesh ||
      !o.layers.mask ||
      o.name === 'Sun proxy' ||
      o.name === 'Visibility bounds' ||
      o.userData.ordnanceTier ||
      o.geometry.isInstancedBufferGeometry ||
      Array.isArray(o.material) ||
      o.material.transparent ||
      o.material.colorWrite === false
    )
      return
    const kind = labels.get(o.material) ?? o.material.name ?? ''
    if (
      ['pane', 'glass', 'flame', 'lamp'].some((k) => kind === k || kind === k + 'I') ||
      o.material.userData.print
    )
      return
    if (o.material.name === 'Drink' || (!o.material.isMeshStandardNodeMaterial && !o.castShadow)) return
    cached.push([o, kind || 'misc'])
  })
  for (const [o, kind] of cached) {
    // The startup camera often sees only a simplified sector. Always inspect
    // the same assembly that a close viewer and the section exporter see.
    const g = o.userData.sectionGeometry ?? o.geometry
    const pos = g.attributes.position
    if (!pos) continue
    const end = Math.min(g.drawRange.start + g.drawRange.count, g.index?.count ?? pos.count)
    const M = local.clone().multiply(o.matrixWorld)
    if (!kinds.includes(kind)) kinds.push(kind)
    const cls = kinds.indexOf(kind)
    const idx = (i) => (g.index ? g.index.getX(i) : i)
    const first = total
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(k, toShip)
        toShip.premultiply(M)
      } else toShip.copy(M)
      for (let i = g.drawRange.start; i + 2 < end; i += 3) {
        a.fromBufferAttribute(pos, idx(i)).applyMatrix4(toShip)
        b.fromBufferAttribute(pos, idx(i + 1)).applyMatrix4(toShip)
        c.fromBufferAttribute(pos, idx(i + 2)).applyMatrix4(toShip)
        if (
          Math.min(a.y, b.y, c.y) > 12 ||
          Math.max(a.y, b.y, c.y) < -7 ||
          Math.min(a.x, b.x, c.x) > 28 ||
          Math.max(a.x, b.x, c.x) < -33 ||
          Math.min(a.z, b.z, c.z) > 8 ||
          Math.max(a.z, b.z, c.z) < -8
        )
          continue
        if (ab.subVectors(b, a).cross(ac.subVectors(c, a)).lengthSq() < 2.5e-9) continue
        for (const v of [a, b, c]) {
          faces[fill++] = Math.max(-32767, Math.min(32767, Math.round(v.x * 1000)))
          faces[fill++] = Math.round(v.y * 1000)
          faces[fill++] = Math.round(v.z * 1000)
        }
        faces[fill++] = cls
        total++
        if (fill === faces.length) await emit()
      }
    }
    stats[kind] = (stats[kind] ?? 0) + total - first
  }
  if (fill) await emit()
  const { rangeLayout, beakhead, galley, gratingBeds, openHatches } = ship.yard.stats
  return {
    total,
    kinds,
    stats,
    lamps: ship.J.lamps,
    lights: ship.lightwork.targets,
    guns: ship.guns.map((g) => [g.name, ...g.live.elements.slice(12, 15)]),
    hatches: ship.J.hatches,
    decks: ship.J.decks,
    slings: ship.measured.messLeads,
    pendants: ship.measured.pendants,
    rangeLayout,
    beakhead,
    galley,
    gratingBeds,
    openHatches,
  }
}
