import * as T from 'three/webgpu'

// Blomefield's cast breeching loop. See Gibraltar Heritage ORD036.
// The bore axis is X. The two halves of drawTackle() meet at (-.194,.077,0).
// Ease the button down to a saddle around that bight. Allow for the same
// 32 mm rope radius even on the smaller, 0.8 scale guns.
const profile = [
  [-0.34, 0],
  [-0.336, 0.029],
  [-0.322, 0.056],
  [-0.302, 0.076],
  [-0.28, 0.085],
  [-0.262, 0.082],
  [-0.25, 0.072],
  [-0.236, 0.051],
  [-0.22, 0.037],
  [-0.208, 0.032],
  [-0.194, 0.031],
  [-0.178, 0.033],
  [-0.161, 0.044],
  [-0.153, 0.055],
  [-0.145, 0.106],
]

// At range retain the throat and the seat of the loop while dropping
// the fine rounding on the end of the button.
const distant = [0, 2, 4, 6, 8, 9, 10, 11, 12, 13].map((i) => profile[i])
export const neck = (far) => (far ? distant : profile)

export function breechingLoop(far) {
  // The two feet disappear into the button and the base of the reinforce.
  const path = new T.CatmullRomCurve3([
    new T.Vector3(-0.27, 0.035, 0),
    new T.Vector3(-0.27, 0.093, 0),
    new T.Vector3(-0.25, 0.134, 0),
    new T.Vector3(-0.21, 0.152, 0),
    new T.Vector3(-0.166, 0.152, 0),
    new T.Vector3(-0.127, 0.14, 0),
    new T.Vector3(-0.09, 0.126, 0),
  ])
  return new T.TubeGeometry(path, far ? 10 : 30, 0.024, far ? 6 : 16).scale(1, 1, 1.34)
}

// The key holds the capsquare shut. Its short chain hangs back to a
// staple on the cheek (British Smooth-Bore Artillery, p. 167). Unlike
// the loose display key in the museum, this one is seated for sea.
export function capKey(side, tr, metal) {
  const x = tr + 0.14
  const point = (u, y, z) => new T.Vector3(x + u, y, side * z)
  const key = point(0, -0.04, 0.46)
  const staple = point(0.139, -0.145, 0.438)
  const curve = new T.CatmullRomCurve3([
    key,
    point(0.036, -0.121, 0.457),
    point(0.086, -0.164, 0.447),
    staple,
  ])
  const eye = (p, t) => {
    const direction = curve.getTangentAt(t)
    return new T.TorusGeometry(0.0144, 0.0028, 6, 16)
      .rotateY(Math.PI / 2)
      .rotateZ(-Math.atan2(direction.x, direction.y))
      .translate(...p)
  }
  metal(
    new T.CylinderGeometry(0.008, 0.006, 0.21, 8)
      .rotateX((side * Math.PI) / 2)
      .translate(...point(0, -0.04, 0.344))
  )
  metal(eye(key, 0))
  metal(
    new T.CylinderGeometry(0.005, 0.005, 0.04, 8)
      .rotateX(Math.PI / 2)
      .translate(...point(0.139, -0.145, 0.405))
  )
  metal(eye(staple, 1))
  // Odd number of oval links. Both terminal links cross their staples.
  const count = 9
  const pitch = curve.getLength() / (count + 1)
  const normal = new T.Vector3(0, 0, 1)
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1)
    const up = curve.getTangentAt(t)
    const width = new T.Vector3().crossVectors(up, normal).normalize()
    const basis = new T.Matrix4().makeBasis(width, up, new T.Vector3().crossVectors(width, up))
    const link = new T.TorusGeometry(0.0065, 0.0017, 4, 12)
    // Lengthen the straight sides, keeping the section round at the ends.
    const p = link.attributes.position
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j)
      if (Math.abs(y) > 1e-6) p.setY(j, y + Math.sign(y) * (pitch / 2 + 0.0023 - 0.0065))
    }
    link
      .rotateY(i % 2 ? 0 : Math.PI / 2)
      .applyMatrix4(basis)
      .translate(...curve.getPointAt(t))
    metal(link)
  }
}
