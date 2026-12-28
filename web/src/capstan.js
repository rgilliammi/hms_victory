import * as T from 'three/webgpu'
import { components, replaceParts } from './components.js'
import { workshop } from './battery.js'

const pale = [0.646, 0.602, 0.511],
  shade = [0.394, 0.347, 0.261],
  iron = [0.041, 0.037, 0.032]

// Preserve the exported pivot and bar height. The broad head and tapered
// whelps follow the 2019 middle deck views 001466 and 001562. Colour,
// scarf positions and the socket sizes are interpretations.
export function fitCapstan(node, M, x, stowed) {
  const old = node.children.find((o) => o.material === M.wood)
  const holes = node.children.find((o) => o.material === M.paint)
  const parts = components(old.geometry)
  const barrel = parts.find((b) => b.faces.length === 428 && Math.abs(b.mid[0] - x) < 0.01)
  const bars = parts.filter((b) => b.faces.length === 12 && Math.abs(b.size[1] - 0.085) < 0.002)
  if (!barrel || bars.length !== 12 || !holes) throw Error('Unrecognised capstan')
  const y = barrel.lo[1],
    socket = bars[0].mid[1] - y
  const { part, finish } = workshop()
  const inside = [0.036, 0.024, 0.014]
  const add = (g, c = pale, type = 'paint') =>
    part(type, g.translate(x, y, 0), c, type === 'metal' ? 0.35 : 0.49, type === 'metal' ? 0.57 : 0, 0.105)
  const lathe = (outline, c = pale, type = 'paint', from = 0, span = Math.PI * 2, steps = 72) => {
    const g = new T.LatheGeometry(
      outline.map(([r, h]) => new T.Vector2(r, h)),
      steps,
      from,
      span
    )
    add(g, c, type)
  }
  lathe([
    [0.537, 0],
    [0.551, 0.012],
    [0.551, 0.084],
    [0.544, 0.101],
    [0.4, 0.117],
    [0.361, 0.145],
    [0.335, 0.56],
    [0.344, 0.634],
    [0.466, 0.65],
    [0.471, 0.668],
    [0.471, 0.881],
    [0.63, 0.89],
    [0.65, 0.914],
    [0.65, socket - 0.07],
    [0.51, socket - 0.07],
  ])
  lathe(
    [
      [0.51, socket - 0.07],
      [0.51, socket + 0.07],
    ],
    [0.006, 0.005, 0.004]
  )
  lathe([
    [0.51, socket + 0.07],
    [0.65, socket + 0.07],
    [0.65, 1.224],
    [0.643, 1.24],
    [0.627, 1.25],
    [0.02, 1.25],
    [0, 1.25],
  ])
  lathe(
    [
      [0.547, 0.021],
      [0.556, 0.025],
      [0.556, 0.046],
      [0.547, 0.05],
    ],
    iron,
    'metal'
  )
  lathe(
    [
      [0.627, 1.247],
      [0.603, 1.256],
      [0.561, 1.256],
      [0.55, 1.248],
    ],
    shade
  )
  lathe(
    [
      [0.165, 1.247],
      [0.151, 1.266],
      [0.084, 1.266],
      [0.077, 1.271],
      [0.077, 1.286],
      [0, 1.286],
    ],
    iron,
    'metal'
  )
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      gap = 0.105
    // Keep a true recess between segments. A 140 mm opening clears
    // the 85 mm square bar all the way to the dark inner wall.
    lathe(
      [
        [0.65, socket - 0.07],
        [0.65, socket + 0.07],
      ],
      pale,
      'paint',
      a + gap,
      Math.PI / 6 - 2 * gap,
      6
    )
    for (const s of [-1, 1]) {
      const angle = a + s * gap
      add(new T.BoxGeometry(0.006, 0.14, 0.141).translate(0, socket, 0.579).rotateY(angle), inside)
      lathe(
        (s < 0 ? [0.646, 0.509] : [0.509, 0.646]).map((r) => [r, socket + s * 0.068]),
        inside,
        'paint',
        a - gap,
        gap * 2,
        4
      )
    }
    add(new T.CylinderGeometry(0.014, 0.016, 0.006, 10).translate(0, 1.258, 0.582).rotateY(a), iron, 'metal')
    // Rebates and paired head bolts in the painted drum. Clear the bar ends.
    for (const h of [socket - 0.114, socket + 0.111]) {
      add(
        new T.CylinderGeometry(0.012, 0.016, 0.008, 10)
          .rotateX(Math.PI / 2)
          .translate(0, h, 0.651)
          .rotateY(a + Math.PI / 12),
        shade
      )
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = 0.2 + (i * Math.PI) / 4
    const shape = new T.Shape([
      new T.Vector2(0.31, 0.083),
      new T.Vector2(0.533, 0.083),
      new T.Vector2(0.443, 0.673),
      new T.Vector2(0.305, 0.673),
    ])
    add(
      new T.ExtrudeGeometry(shape, {
        depth: 0.127,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.008,
        bevelThickness: 0.009,
      })
        .translate(0, 0, -0.0635)
        .rotateY(a)
    )
    for (const h of [0.187, 0.49]) {
      add(
        new T.CylinderGeometry(0.015, 0.018, 0.009, 10)
          .rotateZ(-Math.PI / 2 + 0.15)
          .translate(0.545 - (h - 0.083) * 0.153, h, 0)
          .rotateY(a),
        shade
      )
    }
  }
  node.remove(holes)
  if (stowed) node.remove(old)
  else replaceParts(old.geometry, parts, (b) => !bars.includes(b))
  for (const [type, g] of finish()) {
    const mesh = new T.Mesh(g, M[type])
    mesh.castShadow = mesh.receiveShadow = true
    node.add(mesh)
  }
  return { x, y, socket, bars: stowed ? 0 : bars.length }
}
