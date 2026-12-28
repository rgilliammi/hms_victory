import * as T from 'three/webgpu'
import {
  abs,
  dot,
  cameraPosition,
  normalWorld,
  positionWorld,
  normalize,
  positionLocal,
  sin,
  smoothstep,
  vec3,
} from 'three/tsl'
import { workshop } from './battery.js'
import { deckY } from './deckLevel.js'
import { openPlanks } from './openTimber.js'
import { back, width, ledge, skylights, turnRoom, riseRoom } from './pantry.js'
import { provisions } from './provisions.js'
import { S } from './sky.js'

// Counter opposite the range, as seen from both sides in 2019 083432–083728,
// 2022 016153–016317 and the private interior photograph. No modern fittings.
const white = [0.624, 0.592, 0.497],
  trim = [0.734, 0.688, 0.586],
  shade = [0.455, 0.427, 0.352],
  oak = [0.213, 0.107, 0.048],
  grain = [0.296, 0.167, 0.081],
  dark = [0.052, 0.027, 0.014],
  iron = [0.025, 0.021, 0.017],
  brass = [0.304, 0.161, 0.051],
  sides = [-1, 1]

function drawGlass(body, cutMask, U, lo, hi) {
  const m = new T.MeshBasicNodeMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  })
  const view = normalize(cameraPosition.sub(positionWorld))
  const p = positionLocal
  // Slight striations in hand-made sheet glass break up the reflection.
  const streak = sin(p.z.mul(171).add(sin(p.y.mul(14)).mul(0.67))).add(
    sin(p.z.mul(421).add(p.y.mul(6))).mul(0.38)
  )
  const grazing = abs(dot(view, normalWorld)).clamp(0, 1).oneMinus().pow(3)
  const reflection = sin(view.y.mul(8).add(streak.mul(0.08)).add(p.y.mul(1.88)))
  const strip = smoothstep(0.89, 1, reflection).mul(grazing.mul(0.7).add(0.15))
  const glow = vec3(1, 0.54, 0.23)
    .mul(U.lamps)
    .mul(U.flick)
    .mul(smoothstep(0.68, 0.02, p.z.abs()))
    .mul(smoothstep(0.65, 0.035, p.y.sub(5.052).abs()))
    .mul(0.081)
  m.maskNode = cutMask()
  m.colorNode = vec3(0.145, 0.21, 0.226).mul(strip.mul(1.9).add(0.36)).mul(S.day).add(glow)
  m.opacityNode = grazing.mul(0.34).add(0.127).add(streak.mul(0.041)).add(strip.mul(0.21))
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2.958, hi - lo).rotateY(Math.PI / 2).translate(back, (lo + hi) * 0.5, 0),
    m
  )
  mesh.name = 'Galley sash glass'
  mesh.geometry.rotateY(Math.PI).translate(turnRoom, riseRoom, 0)
  mesh.renderOrder = 2
  body.add(mesh)
}

function daylights(ship, box) {
  // The centre column and both transverse beams remain intact below
  // the existing forecastle grate. Cover both apertures with load-bearing
  // battens so the upper gun deck can still be walked across.
  const holes = []
  for (const [x, z, w, d] of skylights) {
    const h = 5.1
    const base = deckY(x, h, z),
      high = base + (h === 5.1 ? 0.052 : 0.116)
    holes.push([
      [x - w / 2, base - 0.19, z - d / 2],
      [x + w / 2, base + 0.118, z + d / 2],
    ])
    const stop = [0.111, 0.059, 0.028],
      lip = [0.261, 0.143, 0.074]
    for (const s of sides) {
      const y = (base - 0.163 + high) / 2
      box(x + s * (w / 2 + 0.029), y, z, 0.062, 2 * (high - y), d + 0.12, stop, 0.005, 'wood', 0.48)
      box(x, y, z + s * (d / 2 + 0.029), w, 0.166 + high - base, 0.062, stop, 0.005, 'wood', 0.48)
      box(x + s * (w / 2 + 0.029), high - 0.018, z, 0.069, 0.048, d + 0.121, lip, 0.005, 'wood', 0.72)
      box(x, high - 0.018, z + s * (d / 2 + 0.029), w, 0.048, 0.069, lip, 0.005, 'wood', 0.72)
      if (h === 5.1) {
        const r = base - 0.168
        box(x + s * (w / 2 + 0.043), r, z, 0.088, 0.057, d + 0.19, trim, 0.006, 'paint', 0.39)
        box(x, r, z + s * (d / 2 + 0.043), w, 0.057, 0.088, trim, 0.006, 'paint', 0.39)
      }
    }
    for (let i = 1; i < 5; i++)
      box(x + w * (i / 5 - 0.5), high - 0.037, z, 0.031, 0.074, d, grain, 0.003, 'wood', 0.68)
    for (let i = 1; i < 6; i++)
      box(x, high - 0.043, z + d * (i / 6 - 0.5), w, 0.073, 0.031, oak, 0.003, 'wood', 0.67)
  }
  return openPlanks(ship, holes)
}

export function galley({ node, body, M, cutMask, U }) {
  const tools = workshop()
  const { part, box, finish } = tools
  const vents = workshop()
  const cut = daylights({ node, M, body }, vents.box)
  const base = deckY(back, 2.9)
  const top = base + 0.862,
    lo = top + 0.099,
    hi = base + 1.784,
    cornice = base + 1.861
  const paint = (x, y, z, w, h, d, c = white, r = 0.005) => box(x, y, z, w, h, d, c, r, 'paint', 0.23)
  const board = (x, y, z, w, h, d, c = oak, r = 0.004) => box(x, y, z, w, h, d, c, r, 'wood', 0.163)
  const pin = (x, y, z, r, c = iron) =>
    part('metal', new T.SphereGeometry(r, 11, 8).translate(x, y, z), c, 0.36, 0.64, 0.21)
  // Lower rail and three raised panels on the passage side.
  paint(back, base + 0.407, 0, 0.091, 0.972, 3.16, shade)
  for (let i = -1; i <= 1; i++) {
    const z = i * 1.003
    paint(back + 0.049, base + 0.457, z, 0.034, 0.529, 0.894)
    for (const s of sides) {
      paint(back + 0.075, base + 0.457, z + s * 0.425, 0.024, 0.514, 0.033, trim)
      paint(back + 0.075, base + 0.457 + s * 0.246, z, 0.024, 0.032, 0.843, trim)
    }
  }
  for (let i = 0; i < 4; i++) paint(back + 0.056, base + 0.401, i * 1.003 - 1.5045, 0.063, 0.842, 0.119)
  paint(back + 0.019, base + 0.051, 0, 0.163, 0.137, 3.18)
  paint(back, lo - 0.072, 0, 0.162, 0.16, 3.15)
  paint(back, lo - 0.009, 0, 0.195, 0.043, 3.15, trim)
  paint(back, (hi + base + 2.201) * 0.5, 0, 0.116, base + 2.201 - hi, 3.178)
  for (const [y, w, h, c] of [
    [hi + 0.015, 0.17, 0.045, trim],
    [cornice - 0.01, 0.146, 0.053, shade],
    [cornice + 0.013, 0.197, 0.049, trim],
    [cornice + 0.066, 0.221, 0.059, white],
  ])
    paint(back, y, 0, w, h, 3.19, c)
  // Projecting beads catch highlights against the darker inner glazing bars.
  const panes = 7
  for (let k = 0; k <= panes; k++) {
    const z = 2.94 * (k / panes - 0.5)
    paint(back, (lo + hi) / 2, z, 0.063, hi - lo, 0.034)
    for (const s of sides) paint(back + s * 0.036, (lo + hi) / 2, z, 0.012, hi - lo, 0.021, trim, 0.003)
  }
  for (let k = 1; k < 3; k++) {
    const y = lo + ((hi - lo) * k) / 3
    paint(back, y, 0, 0.069, 0.036, 2.94)
    for (const s of sides) paint(back + s * 0.039, y, 0, 0.014, 0.023, 2.95, trim, 0.004)
  }
  drawGlass(body, cutMask, U, lo, hi)
  for (const s of sides) {
    paint(back, base + 0.984, s * 1.546, 0.146, 2.209, 0.153)
    // A panelled side return with open serving passage beside the cooker.
    const z = s * width
    paint(19.902, base + 0.981, z, 1.081, 2.225, 0.066, shade)
    paint(19.411, base + 0.921, z, 0.102, 2.172, 0.111)
    paint(20.37, base + 0.918, z, 0.111, 2.173, 0.118)
    for (const [y, h] of [
      [base + 0.45, 0.638],
      [base + 1.345, 0.859],
    ]) {
      paint(19.899, y, z, 0.751, h, 0.083)
      for (const d of sides) {
        paint(19.895 + d * 0.386, y, z, 0.037, h + 0.046, 0.097, trim)
        paint(19.895, y + d * (h / 2 + 0.01), z, 0.751, 0.031, 0.096, trim)
      }
    }
    for (const y of [base + 0.245, base + 1.673]) {
      box(20.233, y, z + s * 0.062, 0.245, 0.036, 0.019, iron, 0.004, 'metal', 0.16)
      for (const dx of [-0.081, 0.054]) pin(20.233 + dx, y, z + s * 0.074, 0.009)
    }
    box(19.54, base + 0.864, z - s * 0.052, 0.171, 0.045, 0.027, iron, 0.005, 'metal', 0.17)
    paint(19.53, cornice + 0.087, z, 2.04, 0.227, 0.131)
    paint(19.53, cornice + 0.177, z, 2.079, 0.055, 0.184, trim)
    paint(18.551, base + 0.954, z, 0.135, 2.17, 0.134)
    paint(18.551, base + 0.034, z, 0.175, 0.168, 0.174, shade)
    for (const x of [18.551, 19.411, 20.37]) paint(x, cornice - 0.013, z, 0.171, 0.062, 0.176, trim)
  }
  // A dresser, two banks of doors and a run of drawers. The top is three
  // scrubbed boards, offset slightly to keep the joints legible at eye level.
  board(20.112, base + 0.36, 0, 0.525, 0.919, 3.028, dark)
  board(19.87, base + 0.047, 0, 0.134, 0.138, 3.062, oak)
  for (let i = 0; i <= 6; i++) board(19.846, base + 0.437, i * 0.498 - 1.494, 0.099, 0.763, 0.049)
  for (let i = 0; i < 6; i++) {
    const z = (i - 2.5) * 0.498
    board(19.844, base + 0.353, z, 0.061, 0.485, 0.437, grain)
    board(19.811, base + 0.353, z, 0.025, 0.385, 0.341, oak)
    board(19.813, base + 0.706, z, 0.061, 0.167, 0.438, i % 2 === 0 ? oak : grain)
    for (const [x, y, b] of [
      [19.776, base + 0.706, z],
      [19.806, base + 0.492, z + (i % 2 === 0 ? 0.157 : -0.157)],
    ]) {
      pin(x, y, b, 0.019, brass)
      pin(x - 0.029, y, b, 0.023, brass)
    }
  }
  board(19.824, base + 0.598, 0, 0.098, 0.039, 3.062)
  // Paddle stowed upright against the far panel. Do not obstruct either
  // entrance or the line from the serving passage to the working counter.
  const paddle = new T.Shape()
  paddle.moveTo(-0.105, 0)
  paddle.lineTo(-0.107, 1.191)
  paddle.quadraticCurveTo(-0.105, 1.28, -0.038, 1.31)
  paddle.lineTo(-0.038, 1.489)
  paddle.quadraticCurveTo(0, 1.547, 0.038, 1.489)
  paddle.lineTo(0.038, 1.31)
  paddle.quadraticCurveTo(0.105, 1.28, 0.107, 1.191)
  paddle.lineTo(0.105, 0)
  paddle.closePath()
  const eye = new T.Path()
  eye.absarc(0, 1.463, 0.012, 0, 2 * Math.PI, false)
  paddle.holes.push(eye)
  const blade = new T.ExtrudeGeometry(paddle, {
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 2,
    depth: 0.025,
  })
  const heel = deckY(turnRoom - 19.572, 2.9, -1.521) - riseRoom + 0.003
  part('wood', blade.rotateZ(-0.034).translate(19.572, heel, 1.508), grain, 0.527, 0, 0.161)
  board(ledge + 0.024, top - 0.069, 0, 0.05, 0.031, 3.11, grain, 0.004)
  paint(20.172, base + 1.934, 0, 0.147, 0.168, 3.13, trim)
  const stores = provisions(tools, top, base)
  const dresser = finish().map(([key, g]) => [key, g.rotateY(Math.PI).translate(turnRoom, riseRoom, 0)])
  for (const [kind, g] of [...dresser, ...vents.finish()]) {
    const mesh = new T.Mesh(g, M[kind])
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Galley provisions and daylights'
    body.add(mesh)
  }
  return { cut, panes: panes * 3, vents: skylights.length, stores }
}
