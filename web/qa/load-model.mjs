// Executed once inside a disposable paused page. Read uncropped indices
// at the startup LOD. Fine/coarse transitions are left to calibration.
export function loadModel() {
  const { ship, camera, sun } = window.victory
  ship.passage.step(camera, true)
  ship.updateCasters(sun, true)
  const local = ship.root.matrixWorld.clone().invert()
  const transform = local.clone(),
    v = camera.position.clone()
  const materials = new Map(Object.entries(ship.materials).map(([k, m]) => [m, k]))
  const boxes = []
  ship.body.traverse((o) => {
    if (
      !o.isMesh ||
      !(o.name.startsWith('Section ') || o.name === 'Sun proxy' || o.name === 'Breeching returns')
    )
      return
    const g = o.geometry,
      index = g.index?.array,
      p = g.attributes.position
    if (!index || !p) return
    transform.multiplyMatrices(local, o.matrixWorld)
    const shadow = o.name === 'Sun proxy'
    const step = (shadow ? 384 : 128) * 3
    const kind = materials.get(o.material) || 'other'
    for (let i = 0; i < index.length; i += step) {
      let x = Infinity,
        y = Infinity,
        z = Infinity,
        X = -Infinity,
        Y = -Infinity,
        Z = -Infinity
      const end = Math.min(index.length, i + step)
      for (let j = i; j < end; j++) {
        v.fromBufferAttribute(p, index[j]).applyMatrix4(transform)
        x = Math.min(x, v.x)
        y = Math.min(y, v.y)
        z = Math.min(z, v.z)
        X = Math.max(X, v.x)
        Y = Math.max(Y, v.y)
        Z = Math.max(Z, v.z)
      }
      boxes.push(
        [(x + X) / 2, (y + Y) / 2, (z + Z) / 2, (X - x) / 2 + 0.16, (Y - y) / 2 + 0.16, (Z - z) / 2 + 0.16]
          .map((n) => Math.round(n * 1000) / 1000)
          .concat((end - i) / 3, +shadow, kind)
      )
    }
  })
  return boxes
}
