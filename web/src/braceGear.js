import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { deckY } from './deckLevel.js'
import { openTimber } from './openTimber.js'

const iron = [0.038, 0.03, 0.022],
  bronze = [0.277, 0.136, 0.034],
  oak = [0.24, 0.111, 0.04],
  dark = [0.112, 0.049, 0.019]
const up = new T.Vector3(0, 1, 0)
const side = new T.Vector3(0, 0, 1)
const towards = new T.Vector3(1, 0, 0)

function cleatShape() {
  // Two wooden horns swell at the ends, leaving room behind for a
  // riding turn. Local X points along the mounting surface, Z out.
  const shape = new T.Shape()
  shape.moveTo(-0.192, 0.092)
  shape.quadraticCurveTo(0, 0.055, 0.192, 0.092)
  shape.lineTo(0.201, 0.129)
  shape.quadraticCurveTo(0.182, 0.147, 0.136, 0.135)
  shape.quadraticCurveTo(0, 0.119, -0.136, 0.135)
  shape.quadraticCurveTo(-0.182, 0.147, -0.201, 0.129)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth: 0.054,
    curveSegments: 5,
    bevelSegments: 1,
    bevelSize: 0.005,
    bevelThickness: 0.005,
  })
    .rotateX(Math.PI / 2)
    .translate(0, 0.027, 0)
}

export function fitBraceGear({ node, body, M }, rigging) {
  const shop = workshop()
  const holes = []
  const horns = cleatShape()
  for (const { type, p, axis, normal, scale: t } of rigging.fittings) {
    const { x, y, z } = p
    const add = (g, c, metal = false) =>
      shop.part(metal ? 'metal' : 'wood', g.translate(x, y, z), c, 0.5, metal ? 0.5 : 0)
    const box = (u, v, w, l, h, d, c) => shop.box(x + u, y + v, z + w, l, h, d, c, 0.006)
    const rod = (v, u, len, r, c = iron) =>
      add(
        new T.CylinderGeometry(r, r, len, 10)
          .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, v))
          .translate(...u),
        c,
        true
      )
    const ring = (v, delta, r, tube, c = iron) =>
      add(
        new T.TorusGeometry(r, tube, 6, 14)
          .applyQuaternion(new T.Quaternion().setFromUnitVectors(side, v))
          .translate(...delta),
        c,
        true
      )
    switch (type) {
      case 'fore-bitt': {
        const foot = deckY(x, 7.25, z),
          height = y - foot
        box(0, -height / 2 + 0.063, 0, 0.226, height + 0.153, 0.226, oak)
        box(0, -height + 0.029, 0, 0.281, 0.061, 0.281, dark)
        box(0, 0.139, 0, 0.273, 0.052, 0.273, dark)
        box(0, 0.177, 0, 0.245, 0.034, 0.245, oak)
        box(0, -0.19, 0, 0.24, 0.048, 0.24, iron)
        rod(towards, [0, -0.19, 0], 0.262, 0.017)
        break
      }
      case 'cheek': {
        const front = axis.x === 1
        const cheek = (off, len, c) => {
          box(axis.x * off, 0, axis.z * off, front ? len : 0.176, 0.23, front ? 0.176 : len, c)
        }
        cheek(-0.069, 0.074, oak)
        cheek(0.046, 0.028, dark)
        rod(axis, [0, 0, 0], 0.034, 0.045, bronze)
        rod(axis, [0, 0, 0], 0.167, 0.017)
        for (const dy of [-0.091, 0.091]) rod(axis, [0, dy, 0], 0.132, 0.0095)
        break
      }
      case 'skid':
        rod(up, [0, -0.12, 0], 0.59, 0.024)
        rod(up, [0, 0.142, 0], 0.118, 0.035)
        ring(up, [0, -0.025, 0], 0.036, 0.011)
        break
      case 'thimble':
        ring(axis, [0, 0, 0], 0.047, 0.012)
        break
      case 'eye':
        rod(towards, [-0.018, 0, 0], 0.091, 0.018, bronze)
        ring(side, [-0.073, 0, 0], 0.041, 0.011, bronze)
        break
      case 'edge':
        rod(axis, [0, 0, 0], 0.171, 0.019)
        ring(towards, [0, 0, axis.z * 0.105], 0.049, 0.011)
        break
      case 'shroud':
        box(0, 0, 0, 0.105, 0.265, 0.109, dark)
        for (const sign of [-1, 1]) ring(up, [0, 0.094 * sign, 0], 0.071, 0.011)
        break
      case 'cleat': {
        const frame = new T.Matrix4().makeBasis(axis, up, normal)
        add(horns.clone().scale(t, t, t).applyMatrix4(frame), oak)
        for (const sign of [-1, 1]) {
          const v = axis.clone().multiplyScalar(sign * 0.078 * t)
          add(
            new T.CylinderGeometry(0.025 * t, 0.031 * t, 0.109 * t, 10)
              .rotateX(Math.PI / 2)
              .translate(sign * 0.078 * t, 0, 0.037 * t)
              .applyMatrix4(frame),
            dark
          )
          rod(normal, v.addScaledVector(normal, 0.065 * t), 0.137 * t, 0.009 * t, bronze)
        }
        break
      }
      case 'snatch': {
        // Cut both skins and line the rectangular chase. Bolt the
        // outboard guide to the case and leave the centre open.
        const d = axis.z
        holes.push([
          [x - 0.078, y - 0.071, Math.min(z, z - d * 0.69)],
          [x + 0.078, y + 0.071, Math.max(z, z - d * 0.69)],
        ])
        for (const sign of [-1, 1]) {
          box(sign * 0.075, 0, -0.242 * d, 0.034, 0.188, 0.56, dark)
          box(0, sign * 0.071, -0.242 * d, 0.13, 0.031, 0.56, oak)
          for (const end of [-0.522, -0.105]) {
            box(sign * 0.091, 0, end * d, 0.044, 0.223, 0.04, iron)
            rod(axis, [sign * 0.093, 0.071, end * d], 0.053, 0.011, bronze)
            rod(axis, [sign * 0.093, -0.071, end * d], 0.053, 0.011, bronze)
          }
        }
        break
      }
      default:
        throw Error('Unknown brace hardware')
    }
  }
  const layers = {}
  for (const key of ['hull', 'paint']) {
    const mesh = node.Static_outside.children.find((o) => o.material === M[key])
    layers[key] = openTimber(mesh.geometry, holes)
    if (!layers[key]) throw Error('Missed snatch-block chase')
  }
  for (const [type, g] of shop.finish()) {
    const obj = new T.Mesh(g, M[type])
    obj.name = 'Brace fittings'
    obj.castShadow = obj.receiveShadow = true
    body.add(obj)
  }
  return { layers, belays: rigging.routes.length, blocks: rigging.blocks.length }
}
