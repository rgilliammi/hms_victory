import { Vector3 } from 'three'

// Keep the draw order of each piece across mergeGeometries. Glass is
// fixed. Allow space for the animated flame and liquid surfaces.
export function opticalBounds(geometry, pieces, glass) {
  const margin = glass ? 0.02 : 0.24
  const box = geometry.boundingBox.clone().expandByScalar(0.24)
  const ends = new Uint32Array(pieces.length)
  let count = 0
  const panes = pieces.map((part, i) => {
    count += part.index?.count ?? part.attributes.position.count
    ends[i] = count
    return part.boundingBox.clone().expandByScalar(margin)
  })
  return {
    panes,
    ends,
    margin,
    box,
    center: box.getCenter(new Vector3()),
    extent: box.getSize(new Vector3()).multiplyScalar(0.5),
  }
}

// The range is turned in place after the glass has been made. Update
// the actual boxes retained by the refraction pass as well as the batch.
export function refitOptics(geometry, region) {
  const { panes, ends, margin, box, center, extent } = region
  box.copy(geometry.boundingBox).expandByScalar(0.24)
  box.getCenter(center)
  box.getSize(extent).multiplyScalar(0.5)
  const p = geometry.attributes.position
  const indices = geometry.index?.array
  const v = new Vector3()
  for (let i = 0, j = 0; i < panes.length; i++) {
    const pane = panes[i].makeEmpty()
    for (; j < ends[i]; j++) pane.expandByPoint(v.fromBufferAttribute(p, indices ? indices[j] : j))
    pane.expandByScalar(margin)
  }
}

// Clip leading and trailing hidden pieces in place. Draw the middle in
// its original order, including any gaps. No index rewrite, resort or
// new draw is needed when the eye moves from one port to the next.
export function trimOptics(mesh, visible, cut) {
  const { panes, ends } = mesh.userData.opticalBounds
  const g = mesh.geometry
  if (cut) {
    g.setDrawRange(0, Infinity)
    return true
  }
  let first = 0,
    last = panes.length - 1
  while (first <= last && !visible(panes[first])) first++
  if (first > last) return false
  while (last > first && !visible(panes[last])) last--
  const start = first ? ends[first - 1] : 0
  g.setDrawRange(start, ends[last] - start)
  return true
}
