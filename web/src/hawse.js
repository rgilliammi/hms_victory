import * as T from 'three/webgpu'

const point = (...a) => new T.Vector3(...a)

// Local axes for both sides. Run the throat along the cable lead, not
// the geographical normal of the hull. The spare is closer to the stem.
export function hawse(side, spare = false) {
  const origin = spare ? point(28.316, 4.048, side * 1.056) : point(28.021, 3.858, side * 1.8)
  const axis = (spare ? point(0.96, 0.166, side * 0.223) : point(0.869, 0.201, side * 0.451)).normalize()
  const across = point(0, 1, 0).cross(axis).normalize()
  const up = axis.clone().cross(across)
  const frame = new T.Matrix4().makeBasis(across, up, axis).setPosition(origin)
  const at = (d, a = 0, b = 0) => point(a, b, d).applyMatrix4(frame)
  return { origin, axis, across, up, frame, at }
}

// One continuous centreline from the anchor eye through the lined
// opening to the riding bitts. Hide the join of the two rope meshes
// inside the lining with parallel, overlapping ends.
export function leadIntoHawse(pts, side) {
  const { at } = hawse(side)
  const turn = pts.findIndex((p) => p.x > 28.79 && p.y < 3.7)
  if (turn < 1) throw Error('Missing anchor bight')
  pts.splice(turn + 2)
  pts.push(
    point(28.719, 3.71, side * 2.191),
    point(28.567, 3.885, side * 2.091),
    at(0.374),
    at(0.265),
    at(0.063),
    at(-0.155),
    at(-0.324)
  )
}

export function leadFromHawse(pts, side) {
  if (Math.abs(pts[0].x - 26) > 0.015) throw Error('Check inboard cable lead')
  const { at } = hawse(side)
  pts.unshift(
    at(-0.273),
    at(-0.469),
    at(-0.664),
    at(-0.818),
    point(27.061, 3.611, side * 1.378),
    point(26.818, 3.511, side * 1.374),
    point(26.557, 3.371, side * 1.41),
    point(26.265, 3.168, side * 1.506)
  )
}

// Distances in the cut are measured from the centre of the original
// lead flange. The narrowest point of each sleeve is 386 mm across.
export function fitHawses(shop, cuts) {
  const tar = [0.014, 0.014, 0.015],
    oak = [0.048, 0.034, 0.021],
    lead = [0.107, 0.107, 0.101],
    iron = [0.03, 0.03, 0.029]
  for (const s of [-1, 1])
    for (const spare of [false, true]) {
      const { frame, origin, axis, across, up } = hawse(s, spare)
      const planes = []
      const n = 24
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * i) / n
        const v = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle))
        planes.push([...v.toArray(), v.dot(origin) - 0.234])
      }
      planes.push(
        [...axis.toArray(), axis.dot(origin) - 1.06],
        [...axis.clone().negate().toArray(), -axis.dot(origin) - 0.25]
      )
      cuts.push([
        [origin.x - 1.24, origin.y - 0.52, origin.z - 0.83],
        [origin.x + 0.53, origin.y + 0.36, origin.z + 0.83],
        planes,
      ])
      const add = (g, c, t = 'paint', rough = 0.57, metal = 0.012) =>
        shop.part(t, g.applyMatrix4(frame), c, rough, metal, 0.66)
      const turn = (profile, c, t, r, m) =>
        add(
          new T.LatheGeometry(
            profile.map(([u, v]) => new T.Vector2(u, v)),
            n
          ).rotateX(Math.PI / 2),
          c,
          t,
          r,
          m
        )
      // Rounded dark timber bolster. Broaden the lip below the cable
      // where the lead bears most heavily as the ship rises to the sea.
      const skirt = new T.LatheGeometry(
        [
          [0.248, -0.18],
          [0.356, -0.18],
          [0.356, 0.079],
          [0.343, 0.107],
          [0.247, 0.112],
          [0.248, -0.18],
        ].map(([r, t]) => new T.Vector2(r, t)),
        32
      )
      const p = skirt.attributes.position
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j),
          z = p.getZ(j),
          r = Math.hypot(x, z)
        if (r < 0.291) continue
        const k = r / Math.pow(x ** 6 + z ** 6, 1 / 6)
        p.setXYZ(j, x * k, p.getY(j), z * k)
      }
      skirt.computeVertexNormals()
      add(skirt.rotateX(Math.PI / 2), tar)
      const back = spare ? -0.627 : -0.742
      // A continuous, inward-facing cylinder prevents the inner hull
      // edge from being visible at very oblique viewing angles.
      turn(
        [
          [0.197, back],
          [0.223, back - 0.013],
          [0.28, back + 0.006],
          [0.28, back + 0.127],
          [0.253, back + 0.165],
          [0.253, 0.095],
          [0.281, 0.11],
          [0.28, 0.137],
          [0.266, 0.156],
          [0.232, 0.157],
          [0.209, 0.143],
          [0.193, 0.091],
          [0.193, back + 0.032],
          [0.197, back],
        ],
        lead,
        'metal',
        0.64,
        0.32
      )
      turn(
        [
          [0.266, back + 0.07],
          [0.327, back + 0.007],
          [0.336, back + 0.021],
          [0.33, back + 0.224],
          [0.25, back + 0.224],
          [0.266, back + 0.07],
        ],
        tar
      )
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const x = 0.267 * a,
            y = 0.258 * b
          add(
            new T.CylinderGeometry(0.021, 0.025, 0.029, 8).rotateX(Math.PI / 2).translate(x, y, 0.115),
            iron,
            'metal',
            0.39,
            0.43
          )
        }
      if (spare) {
        // A recessed, tarred buckler in the spare hole, with a lifting
        // eye. It can be seen behind the lead lip, never on its face.
        turn(
          [
            [0, -0.343],
            [0.204, -0.343],
            [0.204, -0.192],
            [0.182, -0.178],
            [0, -0.178],
          ],
          oak,
          'wood'
        )
        add(new T.TorusGeometry(0.178, 0.012, 6, n).translate(0, 0, -0.175), tar, 'cloth')
        add(
          new T.CylinderGeometry(0.015, 0.018, 0.072, 8).rotateX(Math.PI / 2).translate(0, 0.026, -0.155),
          iron,
          'metal'
        )
        add(new T.TorusGeometry(0.045, 0.01, 6, 18).translate(0, -0.009, -0.125), iron, 'metal')
      }
    }
}
