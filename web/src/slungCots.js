import * as T from 'three/webgpu'
import { cotShell } from './cabinFit.js'

// Sick berth studies 034370 (2019) and 010020 (2022): eyelets worked
// into the canvas, hems over the end sticks and seizings above the fans.
// Reuse the fitted cloth, seven-part bridles and the ship's own colours.
const canvas = [0.542, 0.464, 0.338],
  lining = [0.529, 0.421, 0.29],
  twine = [0.393, 0.272, 0.154],
  cord = [0.49, 0.378, 0.225],
  eye = [0.104, 0.068, 0.034],
  ash = [0.389, 0.239, 0.112]
const V = (...p) => new T.Vector3(...p)
const sides = [-1, 1],
  tau = 2 * Math.PI

// The shifted lower pair and the sick berth have open sides. Leave the
// dressed cabin and cockpit bunks, and the men's hammocks, as they are.
export function cotRecess([x, y, z]) {
  const aft = Math.abs(x + 25.88) < 0.01 && Math.abs(Math.abs(z) - 1.35) < 0.01 && Math.abs(y - 2.663) < 0.01
  const sick =
    [17.4, 19.6, 21.8].some((a) => Math.abs(x - a) < 0.01) && Math.abs(z - 3.4) < 0.01 && y > 6.14 && y < 6.4
  return aft || sick ? 0.068 : 0
}

function strip(n, m, point) {
  const g = new T.PlaneGeometry(1, 1, n, m),
    p = g.attributes.position
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const q = point(i, j)
      p.setXYZ(j * (n + 1) + i, q.x, q.y, q.z)
    }
  g.computeVertexNormals()
  return g
}

const tube = (points, r, n = 10, sides = 5) => new T.TubeGeometry(new T.CatmullRomCurve3(points), n, r, sides)

// Let the reinforcing tape follow the same simulated creases as the shell.
// Its last row disappears into the canvas rather than exposing a cut edge.
function hem(shell, s, cloth) {
  cloth(
    strip(shell.cols, 3, (i, j) => {
      const t = [0, 0.19, 0.88, 1][j]
      const p = V(...shell.side(s, i, 0)).lerp(V(...shell.side(s, i, 1)), t)
      p.z += s * [0.001, 0.0026, 0.002, -0.0005][j]
      return p
    }),
    canvas
  )
}

// Registration on the side and end panels is independent: the two
// eyelets pull together around the shared seam, even at its widest bow.
function lace(shell, s, t, cloth) {
  const i = s < 0 ? 0 : shell.cols
  function stitch(p, normal) {
    const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), normal)
    const at = (g, h, c) =>
      cloth(g.applyQuaternion(q).translate(...p.clone().addScaledVector(normal, h).toArray()), c)
    at(new T.CircleGeometry(0.007, 9), 0.0015, eye)
    at(new T.TorusGeometry(0.0076, 0.00245, 4, 9), 0.0022, twine)
  }
  for (const j of [1, 4, 7, 10]) {
    const edge = V(...shell.side(t, i, j))
    const side = edge.clone().lerp(V(...shell.side(t, i - s, j)), 0.62)
    const end = V(...shell.end(s, 0.5 + t * 0.467, j + 2))
    const rise = V(...shell.side(t, i, j - 1)).sub(V(...shell.side(t, i, j + 1)))
    const normal = side
      .clone()
      .sub(edge)
      .cross(rise)
      .normalize()
      .multiplyScalar(-s * t)
    stitch(side, normal)
    stitch(end, V(s, 0, 0))
    const v = edge.clone().add(V(s * 0.006, 0.001, t * 0.006))
    cloth(
      tube(
        [
          side.clone().addScaledVector(normal, -0.001),
          side.clone().addScaledVector(normal, 0.009),
          v,
          end.clone().add(V(s * 0.009, 0, 0)),
          end.clone().add(V(-s * 0.001, 0, 0)),
        ],
        0.0036,
        9
      ),
      cord
    )
  }
  const top = V(...shell.side(t, i, 1))
  cloth(
    tube(
      [
        top.clone().add(V(0, 0.002, t * 0.005)),
        top.clone().add(V(s * 0.011, 0.02, t * 0.013)),
        top.clone().add(V(s * 0.001, 0.057, t * 0.007)),
        top.clone().add(V(-s * 0.007, 0.099, -t * 0.011)),
      ],
      0.004,
      9
    ),
    twine
  )
}

// The timber batten in survey.js has a 14 mm radius. Wrap a double
// thickness of ticking around it and leave the tips of the stick bare.
function batten(shell, mid, s, cloth, add) {
  const [x, y, z] = mid,
    a = x + s * 0.95,
    h = y + 0.259
  const flap = [
    [0.002, -0.071],
    [0.005, -0.047],
    [0.017, -0.008],
    [0.017, 0.006],
    [0.011, 0.014],
    [0, 0.018],
    [-0.012, 0.014],
    [-0.017, 0.002],
    [-0.013, -0.012],
    [-0.003, -0.026],
  ]
  cloth(
    strip(28, flap.length - 1, (i, j) => {
      const u = i / 28
      let [dx, dy] = flap[j]
      if (j < 3) dx += 0.0015 * Math.sin(u * 31) + 0.002 * Math.sin(u * Math.PI)
      return V(a + s * dx, h + dy, z + (u - 0.5) * 0.7)
    }),
    lining
  )
  for (const t of sides) {
    add(
      new T.CylinderGeometry(0.016, 0.016, 0.03, 14).rotateX(Math.PI / 2).translate(a, h, z + t * 0.365),
      ash,
      'wood'
    )
  }
  for (let j = -3; j <= 3; j++) {
    const [A, H, Z] = shell.end(s, 0.5 + j * 0.142, 0.096 * (shell.rows + 2))
    // Each loop returns over the pocket alongside the existing line.
    cloth(
      tube(
        [
          V(A, H, Z),
          V(a + 0.007 * s, h - 0.041, Z - 0.004),
          V(a + 0.021 * s, h - 0.007, Z - 0.005),
          V(a + 0.016 * s, h + 0.017, Z - 0.004),
          V(a + s * 0.02, h + 0.026, Z),
          V(a + 0.008 * s, h + 0.021, Z + 0.004),
          V(a - 0.017 * s, h + 0.014, Z + 0.005),
          V(a - 0.018 * s, h - 0.016, Z + 0.004),
          V(A, H, Z),
        ],
        0.0034,
        13,
        4
      ),
      cord
    )
    if (Math.abs(j) === 2) {
      const tail = 0.078 + 0.015 * s * j
      cloth(
        tube(
          [
            V(A, H, Z),
            V(A + 0.009 * s, H - 0.009, Z),
            V(A + 0.012 * s, H - 0.038, Z + 0.002),
            V(A + 0.013 * s, H - tail, Z - 0.004),
          ],
          0.0029,
          7
        ),
        twine
      )
    }
  }
}

function seizing(mid, s, deckY, cloth) {
  const [x, y, z] = mid,
    a = x + 1.07 * s,
    h = y + 1.15
  const ceiling = deckY(a, y > 5 ? 7.25 : 2.9, z)
  const turns = Math.min(10, Math.floor((ceiling - h - 0.085) / 0.011))
  if (turns < 2) return 0
  const coil = []
  for (let j = 0; j <= turns * 8; j++) {
    const theta = (tau * j) / 8
    coil.push(V(a + 0.013 * Math.cos(theta), h + 0.033 + (0.011 * j) / 8, z + 0.013 * Math.sin(theta)))
  }
  cloth(tube(coil, 0.0057, turns * 8, 5), cord)
  cloth(
    tube(
      [
        coil[0],
        V(a + 0.015 * s, h + 0.018, z + 0.012 * s),
        V(a + 0.022 * s, h - 0.009, z + 0.023 * s),
        V(a + 0.018 * s, h - 0.027, z + 0.046 * s),
        V(a + 0.012 * s, h - 0.103, z + 0.057 * s),
      ],
      0.0053,
      11
    ),
    cord
  )
  // Capture the seven separate line ends before they reach the ring.
  for (let j = 0; j < 4; j++) {
    cloth(
      new T.TorusGeometry(0.017 + 0.0012 * j, 0.0035, 5, 10)
        .rotateX(Math.PI / 2)
        .translate(a - s * (0.004 + 0.0008 * j), h - 0.035 - 0.006 * j, z),
      twine
    )
  }
  return turns
}

// Blankets and separate sheets are described in the 1808 Regulations,
// sick berth instructions XI and XIII. Muted wool colours and placement
// are interpretive. Fit two covers and leave a third berth turned down.
function cover({ mid, cotSurface }, cloth) {
  const x = mid[0]
  if (!cotSurface || x < 17 || x > 21) return 0
  const colour = x < 18 ? [0.235, 0.052, 0.038] : [0.043, 0.062, 0.092]
  const a = x < 18 ? 0.038 : 0.049,
    b = x < 18 ? 0.738 : 0.698
  const n = 36,
    m = 24
  function surface(u, v) {
    const p = V(...cotSurface(u, v))
    const fold = Math.sin(u * 21 + 4 * Math.sin(5 * v) + x)
    const crease = Math.cos(v * 44 - u * 16 + 3 * Math.cos(8 * u) + x)
    const depth = Math.sin((Math.PI * (u - a)) / (b - a)) * Math.sin(Math.PI * v)
    p.y += 0.008 + depth * (0.012 + 0.006 * fold + 0.005 * crease)
    return p
  }
  // Run the wool around a rounded turn and back towards the foot,
  // leaving the underside and the two short ends visible at the fold.
  const edge = (u, v) => 0.026 + v * 0.948 + 0.008 * Math.sin(13 * u + 4 * v + x)
  const grid = (i, j) => {
    const v = j / m,
      end = b + 0.004 * Math.cos(9 * v + x)
    if (i <= n) {
      const u = a + ((end - a) * i) / n
      return surface(u, edge(u, v))
    }
    if (i <= n + 5) {
      const theta = ((i - n) * Math.PI) / 5
      return surface(end, edge(end, v)).add(V(0.009 * Math.sin(theta), 0.009 * (1 - Math.cos(theta)), 0))
    }
    const t = (i - n - 5) / 6,
      u = end - t * (0.076 + 0.009 * Math.sin(v * 8 + x))
    const p = surface(u, edge(u, v))
    p.y += 0.018 + t * 0.003 * Math.sin(v * 22)
    return p
  }
  cloth(strip(n + 11, m, grid), colour)
  const under = colour.map((c) => c * 0.61)
  function underside(i, j) {
    const p = grid(i, j)
    if (i >= n + 5) p.y -= 0.015
    else {
      const u = (p.x - x) / 1.888 + 0.5,
        v = (p.z - mid[2]) / 0.688 + 0.5
      p.y = cotSurface(u, v)[1] - 0.003
    }
    return p
  }
  for (const j of [0, m]) {
    cloth(
      strip(n, 1, (i, k) => (k ? underside(i, j) : grid(i, j))),
      under
    )
    const cap = new T.BufferGeometry().setFromPoints(Array.from({ length: 6 }, (_, i) => grid(n + i, j)))
    cap.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5])
    cap.computeVertexNormals()
    cloth(cap, under)
    cloth(
      strip(6, 1, (i, k) => (k ? underside(n + 5 + i, j) : grid(n + 5 + i, j))),
      under
    )
  }
  for (const i of [0, n + 11])
    cloth(
      strip(m, 1, (j, k) => (k ? underside(i, j) : grid(i, j))),
      under
    )
  cloth(
    strip(6, m, (i, j) => underside(n + 5 + i, j)),
    under
  )
  cloth(
    tube(
      Array.from({ length: m + 1 }, (_, j) => grid(n + 11, j)),
      0.0025,
      m,
      4
    ),
    under
  )
  return 1
}

export function slungCots({ berths, linen, add, deckY }) {
  const stats = { berths: 0, corners: 0, battens: 0, turns: 0, covers: 0 }
  const cloth = (g, c) => add(g, c, 'cloth')
  for (const berth of berths) {
    const { mid } = berth
    if (!cotRecess(mid)) continue
    const shell = cotShell(linen, ...mid)
    stats.covers += cover(berth, cloth)
    for (const s of sides) {
      hem(shell, s, cloth)
      batten(shell, mid, s, cloth, add)
      stats.battens++
      stats.turns += seizing(mid, s, deckY, cloth)
      for (const t of sides) {
        lace(shell, s, t, cloth)
        stats.corners++
      }
    }
    stats.berths++
  }
  return stats
}
