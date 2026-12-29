import * as T from 'three'

// Both renderers use the same local Y axis and yard code. Reuse the
// compact distant silhouette on the portable path.
export function blockFrames(blocks) {
  const n = blocks.length
  const a = new Float32Array(n * 4),
    q = new Float32Array(n * 4),
    c = new Float32Array(n)
  const qt = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3()
  blocks.forEach((b, i) => {
    a.set(b.slice(0, 4), i * 4)
    qt.setFromUnitVectors(up, axis.fromArray(b, 4).normalize())
    qt.toArray(q, i * 4)
    c[i] = b[7]
  })
  return { n, a, q, c }
}

export function blockShell() {
  const g = new T.InstancedBufferGeometry()
  const shell = new T.SphereGeometry(1, 10, 7).scale(0.309, 0.535, 0.243)
  g.index = shell.index
  g.setAttribute('position', shell.attributes.position)
  g.setAttribute('normal', shell.attributes.normal)
  return g
}
