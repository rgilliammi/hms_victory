// Retrieve the first visible geometry behind a suspect pixel. The offline
// shell cannot see transparent effects and may use a different level of detail.
import { readFileSync } from 'node:fs'

export async function traceRays(page, samples) {
  const positions = samples.split('/').map((p) => p.split(',').map(Number))
  if (
    !positions.length ||
    positions.length > 40 ||
    positions.some((p) => p.length !== 2 || !p.every((n) => n >= 0 && n <= 1))
  )
    throw Error('Expected pairs of normalized image coordinates')
  const source = readFileSync(new URL('../node_modules/three/build/three.core.js', import.meta.url))
  const url = new URL('/qa-three-core.js', page.url()).href
  await page.route(url, (r) => r.fulfill({ body: source, contentType: 'text/javascript' }), { times: 1 })
  return page.evaluate(
    async ({ positions, url }) => {
      const { Raycaster } = await import(url)
      const { camera, ship } = window.victory
      const ray = new Raycaster()
      ray.layers.mask = camera.layers.mask
      const objects = []
      const names = new Map(Object.entries(ship.materials).map(([key, m]) => [m, key]))
      const local = ship.root.matrixWorld.clone().invert()
      ship.root.traverseVisible((o) => {
        if (
          o.isMesh &&
          o.layers.test(ray.layers) &&
          o.geometry.attributes.position &&
          !o.geometry.isInstancedBufferGeometry &&
          o.material.colorWrite !== false
        )
          objects.push(o)
      })
      return positions.map(([x, y]) => {
        ray.setFromCamera({ x: x * 2 - 1, y: 1 - y * 2 }, camera)
        const list = ray.intersectObjects(objects, false)
        return {
          x,
          y,
          surfaces: list.slice(0, 15).map((h) => {
            const o = h.object,
              p = o.geometry.attributes
            const color = p.color
              ? Array.from(p.color.array.slice(h.face.a * p.color.itemSize, h.face.a * p.color.itemSize + 3))
              : null
            return {
              name: o.name,
              group: o.parent.name,
              material: names.get(o.material) ?? o.material.name,
              transparent: o.material.transparent,
              color,
              point: h.point.clone().applyMatrix4(local).toArray(),
              id: h.faceIndex,
              dist: h.distance,
            }
          }),
        }
      })
    },
    { positions, url }
  )
}
