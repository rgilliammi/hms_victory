import * as T from 'three/webgpu'

// Original, slightly inclined serif capitals. Coordinates span a single
// cap height. The name is painted directly on the swept counter.
function capitals() {
  const shape = (points) => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  const v = shape([
    [0, 1],
    [0.435, 1],
    [0.435, 0.955],
    [0.296, 0.936],
    [0.563, 0.207],
    [0.821, 0.894],
    [0.809, 0.934],
    [0.698, 0.956],
    [0.698, 1],
    [1.025, 1],
    [1.025, 0.957],
    [0.928, 0.931],
    [0.884, 0.881],
    [0.529, -0.014],
    [0.457, -0.014],
    [0.11, 0.898],
    [0.071, 0.943],
    [0, 0.957],
  ])
  const i = shape([
    [0, 0],
    [0, 0.044],
    [0.119, 0.064],
    [0.141, 0.11],
    [0.141, 0.895],
    [0.119, 0.938],
    [0, 0.956],
    [0, 1],
    [0.458, 1],
    [0.458, 0.956],
    [0.339, 0.938],
    [0.317, 0.895],
    [0.317, 0.11],
    [0.339, 0.064],
    [0.458, 0.044],
    [0.458, 0],
  ])
  const c = new T.Shape()
  c.moveTo(0.882, 0.698)
  c.lineTo(0.834, 0.698)
  c.bezierCurveTo(0.789, 1.048, 0.221, 1.118, 0.221, 0.514)
  c.bezierCurveTo(0.221, -0.038, 0.708, -0.055, 0.858, 0.238)
  c.lineTo(0.905, 0.214)
  c.bezierCurveTo(0.765, -0.164, 0.017, -0.104, 0.017, 0.488)
  c.bezierCurveTo(0.017, 0.92, 0.403, 1.128, 0.774, 0.972)
  c.lineTo(0.833, 1.018)
  c.lineTo(0.872, 1.018)
  c.closePath()
  const t = shape([
    [0.016, 1],
    [0.906, 1],
    [0.926, 0.739],
    [0.882, 0.739],
    [0.821, 0.889],
    [0.749, 0.935],
    [0.55, 0.935],
    [0.55, 0.113],
    [0.58, 0.066],
    [0.716, 0.044],
    [0.716, 0],
    [0.208, 0],
    [0.208, 0.044],
    [0.345, 0.066],
    [0.373, 0.113],
    [0.373, 0.935],
    [0.176, 0.935],
    [0.101, 0.889],
    [0.043, 0.739],
    [0, 0.739],
  ])
  const oval = (rx, ry, tilt) =>
    Array.from({ length: 40 }, (_, j) => {
      const a = (j * Math.PI) / 20
      return [rx * Math.cos(a) + tilt * Math.sin(a), 0.5 + ry * Math.sin(a)]
    })
  const o = shape(oval(0.48, 0.523, 0))
  o.holes.push(shape(oval(0.28, 0.463, 0.026).reverse()))
  const r = shape([
    [0, 0],
    [0, 0.044],
    [0.12, 0.064],
    [0.142, 0.108],
    [0.142, 0.896],
    [0.12, 0.937],
    [0, 0.956],
    [0, 1],
    [0.479, 1],
  ])
  r.bezierCurveTo(0.925, 1, 0.958, 0.595, 0.576, 0.499)
  r.bezierCurveTo(0.688, 0.404, 0.78, 0.075, 0.957, 0.044)
  r.lineTo(0.957, 0)
  r.lineTo(0.715, 0)
  r.bezierCurveTo(0.619, 0.072, 0.51, 0.355, 0.414, 0.47)
  r.lineTo(0.315, 0.47)
  r.lineTo(0.315, 0.11)
  r.lineTo(0.339, 0.064)
  r.lineTo(0.456, 0.044)
  r.lineTo(0.456, 0)
  r.closePath()
  const eye = new T.Path()
  eye.moveTo(0.315, 0.531)
  eye.lineTo(0.315, 0.935)
  eye.bezierCurveTo(0.708, 1.01, 0.719, 0.504, 0.315, 0.531)
  r.holes.push(eye)
  const y = shape([
    [0, 1],
    [0.46, 1],
    [0.46, 0.956],
    [0.343, 0.928],
    [0.567, 0.52],
    [0.79, 0.891],
    [0.775, 0.935],
    [0.668, 0.956],
    [0.668, 1],
    [1.036, 1],
    [1.036, 0.956],
    [0.928, 0.93],
    [0.874, 0.873],
    [0.602, 0.442],
    [0.602, 0.113],
    [0.627, 0.064],
    [0.755, 0.044],
    [0.755, 0],
    [0.273, 0],
    [0.273, 0.044],
    [0.402, 0.064],
    [0.427, 0.113],
    [0.427, 0.42],
    [0.132, 0.904],
    [0.084, 0.946],
    [0, 0.956],
  ])
  return [v, i, c, t, o, r, y]
}

export function counterLetters(board) {
  const stations = [-3.94, -2.69, -1.45, -0.13, 1.21, 2.57, 3.91]
  return capitals().map((outline, index) => {
    const geo = new T.ShapeGeometry(outline, 16)
    geo.computeBoundingBox()
    const mid = geo.boundingBox.getCenter(new T.Vector3()).x
    const p = geo.attributes.position
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j) - 0.5
      const z = stations[index] + (p.getX(j) - mid + 0.173 * y) * 0.71
      const pt = board(z, y * (0.631 + 0.0012 * z * z), 0.007)
      p.setXYZ(j, pt.x, pt.y, pt.z)
    }
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    return geo
  })
}
