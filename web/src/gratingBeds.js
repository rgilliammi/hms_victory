import * as T from 'three/webgpu'
import { workshop } from './battery.js'
import { openPlanks } from './openTimber.js'
import { beds, bedY, bearingHeight, mastWays } from './capstanBeds.js'
import { deckY } from './deckLevel.js'

// The white drum in 2019 001408–001562 stands on a gridded platform,
// with rows of shot at the margins. Carry the load through an uncut square
// of deck and a bolted bearing. Only the flanking panels are ventilators.
const stock = [0.26, 0.153, 0.081],
  bar = [0.198, 0.111, 0.057],
  end = [0.107, 0.051, 0.024],
  pitch = [0.026, 0.021, 0.016],
  iron = [0.038, 0.039, 0.037]
export function gratingBeds({ node, M, body }) {
  const { part, box, finish } = workshop(),
    openings = []
  const stats = { cuts: 0, panels: 0, shot: 0, bearings: [], mast: [] }
  // Reverse angle in 2019 frames 002374–002552. This pair of gratings
  // admits light below the existing quarterdeck hatch abaft the mainmast.
  for (const { deck, x, w, d, lift } of mastWays) {
    const y = (u) => deckY(x + u, deck) + lift
    openings.push([
      [x - w / 2, y(0) - 0.306, -d / 2],
      [x + w / 2, y(0) + 0.034, d / 2],
    ])
    const rail = (u, z, b, h, l, colour, offset = 0) => {
      const a = Math.atan2(y(u + b / 2) - y(u - b / 2), b)
      part(
        'wood',
        new T.BoxGeometry(b / Math.cos(a), h, l).rotateZ(a).translate(x + u, y(u) + offset - h / 2, z),
        colour,
        0.58,
        0,
        0.127
      )
    }
    for (let i = 1; i < 10; i++) rail(w * (i / 10 - 0.5), 0, 0.061, 0.108, d, i % 3 ? stock : bar)
    for (let i = 1; i < 15; i++) rail(0, d * (i / 15 - 0.5), w, 0.098, 0.055, i % 3 ? bar : stock, -0.004)
    for (const s of [-1, 1]) {
      rail((w / 2 + 0.031) * s, 0, 0.066, 0.253, d + 0.127, end, 0.01)
      rail(0, (d / 2 + 0.031) * s, w, 0.257, 0.066, end, 0.01)
      if (deck !== 2.9) continue
      const z = (d / 2 + 0.143) * s
      rail(0, z, w + 0.1, 0.132, 0.159, pitch, -0.044)
      rail(0, z + 0.071 * s, w + 0.104, 0.09, 0.025, pitch, 0.003)
      for (let j = 0; j < 8; j++) {
        const u = (j - 3.5) * 0.164
        part(
          'metal',
          new T.SphereGeometry(0.071, 14, 9).translate(x + u, y(u) + 0.026, z),
          iron,
          0.4,
          0.61,
          0.115
        )
        rail(u - 0.082, z, 0.021, 0.065, 0.129, bar, -0.018)
      }
      rail(0.656, z, 0.021, 0.065, 0.129, bar, -0.018)
    }
    stats.mast.push([x, deck, y(0)])
  }
  for (const [x, l, h] of beds) {
    const pivot = bedY(x, x)
    const top = (u) => bedY(x, x + u)
    const rail = (u, z, w, depth, d, c, raise = 0) => {
      const angle = Math.atan2(top(u + w / 2) - top(u - w / 2), w)
      part(
        'wood',
        new T.BoxGeometry(w / Math.cos(angle), depth, d)
          .rotateZ(angle)
          .translate(x + u, top(u) + raise - depth / 2, z),
        c,
        0.59,
        0,
        0.149
      )
    }
    const grate = (left, right, lo, hi) => {
      const w = right - left,
        d = hi - lo,
        mid = (left + right) / 2,
        z = (lo + hi) / 2
      const hue = (i, c) => c.map((v) => v * (1 + 0.093 * Math.sin(i * 34.41 + left * 13)))
      openings.push([
        [x + left, top(mid) - 0.316, lo],
        [x + right, top(mid) + 0.032, hi],
      ])
      const nx = Math.max(2, Math.round(w / 0.121)),
        nz = Math.max(2, Math.round(d / 0.121))
      for (let i = 1; i < nx; i++) rail(left + (i * w) / nx, z, 0.052, 0.096, d, hue(i, bar))
      for (let i = 1; i < nz; i++) rail(mid, lo + (i * d) / nz, w, 0.092, 0.052, hue(i, stock), -0.004)
      for (const s of [-1, 1]) {
        rail(mid + s * (w / 2 + 0.028), z, 0.059, 0.261, d + 0.068, end, 0.008)
        rail(mid, z + s * (d / 2 + 0.028), w, 0.254, 0.059, end, 0.008)
      }
      stats.panels++
    }
    grate(l, -0.704, -1.088, 1.088)
    grate(0.704, h, -1.088, 1.088)
    grate(-0.599, 0.599, -1.088, -0.685)
    grate(-0.599, 0.599, 0.685, 1.088)
    for (const s of [-1, 1]) {
      rail(s * 0.651, 0, 0.097, 0.265, 2.19, bar, 0.004)
      rail((l + h) / 2, s * 1.16, h - l + 0.186, 0.241, 0.085, pitch, 0.016)
      const u = s < 0 ? l - 0.074 : h + 0.074
      rail(u, 0, 0.087, 0.23, 2.399, pitch, 0.016)
      rail((l + h) / 2, s * 1.266, h - l + 0.184, 0.093, 0.156, pitch, -0.051)
      rail((l + h) / 2, s * 1.333, h - l + 0.184, 0.093, 0.027, pitch, -0.008)
      const n = Math.floor((h - l) / 0.165)
      for (let j = 0; j < n; j++) {
        const dx = l + ((h - l) * (j + 0.5)) / n,
          z = 1.261 * s
        const a = 0.071
        part(
          'metal',
          new T.SphereGeometry(a, 14, 9).translate(x + dx, top(dx) + 0.016, z),
          iron.map((v) => v * (0.79 + 0.173 * Math.cos(j * 7.4))),
          0.377,
          0.59,
          0.123
        )
        rail(dx - (h - l) / n / 2, z, 0.021, 0.065, 0.129, bar, -0.019)
        stats.shot++
      }
      rail(h, 1.266 * s, 0.029, 0.064, 0.129, bar, -0.019)
    }
    box(x, pivot - 0.119, 0, 1.242, 0.231, 1.28, end, 0.007, 'wood', 0.109)
    for (let i = 0; i < 6; i++)
      box(
        x + (i - 2.5) * 0.201,
        pivot - 0.018,
        0,
        0.199,
        0.031,
        1.25,
        i % 2 ? bar : stock,
        0.002,
        'wood',
        0.131
      )
    part(
      'metal',
      new T.CylinderGeometry(0.599, 0.614, 0.03, 56).translate(x, pivot - 0.013, 0),
      pitch,
      0.39,
      0.47,
      0.127
    )
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12
      part(
        'metal',
        new T.CylinderGeometry(0.015, 0.016, 0.008, 6).translate(
          x + 0.578 * Math.cos(a),
          pivot + 0.005,
          0.578 * Math.sin(a)
        ),
        iron,
        0.413,
        0.64,
        0.11
      )
    }
    const group = node[x < 0 ? 'Capstan_main' : 'Capstan_fore']
    group.position.y += bearingHeight + 0.002
    stats.bearings.push([x, pivot + 0.002])
  }
  stats.cuts = openPlanks({ node, M, body }, openings)
  for (const [kind, g] of finish()) {
    const mesh = new T.Mesh(g, M[kind])
    mesh.name = 'Capstan beds and shot racks'
    mesh.receiveShadow = mesh.castShadow = true
    body.add(mesh)
  }
  return stats
}
