import { BALLAST } from './hold.js'
import * as T from 'three/webgpu'
import { clearanceAt, fitBearer } from './trim.js'
import { components } from './components.js'
import { workshop } from './battery.js'

// In the export the braces are independent wedges. Lift only the bottom two
// corners when a wedge comes down over a port. Leave its beam connection intact.
export function clearance(group, M, J, deckY) {
  const candidates = []
  for (const [tier, ceiling, x0, x1, h, step] of [
    ['LGD', 2.9, -26.8, 25.4, 0.24, 1.7],
    ['MGD', 5.1, -28.2, 25.4, 0.24, 1.7],
    ['UGD', 7.25, -29.4, 0.2, 0.22, 1.7],
    ['UGD', 7.25, 12.8, 24.8, 0.22, 1.7],
    ['QD', 9.45, -30.6, -17.2, 0.18, 1.5],
  ]) {
    const n = Math.floor((x1 - x0) / step)
    for (let i = 0; i <= n; i++) {
      const x = x0 + (i * (x1 - x0)) / n
      if (
        (tier === 'MGD' && Math.abs(x - 3) < 0.78) ||
        J.guns.some((g) => g.n.startsWith(tier) && Math.abs(g.m[12] + g.m[0] * 1.87 - x) < 0.86)
      )
        candidates.push({ x, ceiling, h, tier })
    }
  }
  const seen = new Set()
  for (const o of group.children)
    if (o.material === M.paint) {
      const p = o.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        if (Math.abs(z) < 2.8 || y < 1.4) continue
        for (const c of candidates) {
          if (Math.abs(Math.abs(x - c.x) - 0.09) > 0.004) continue
          const low = deckY(c.x, c.ceiling, z) - 1.05 - c.h
          if (Math.abs(y - low) > 0.045) continue
          p.setY(i, low + (c.tier === 'MGD' && Math.abs(c.x - 3) < 0.78 ? 0.89 : 0.722))
          seen.add(c.x + '/' + Math.sign(z) + '/' + c.ceiling)
          break
        }
      }
      p.needsUpdate = true
    }
  return seen.size
}

function cooperage(r, l, far = false) {
  if (far) {
    const s = workshop()
    s.part(
      'wood',
      new T.LatheGeometry(
        [
          [0, -0.48],
          [0.82, -0.5],
          [1, 0],
          [0.82, 0.5],
          [0, 0.48],
        ].map(([a, b]) => new T.Vector2(a * r, b * l)),
        24
      ),
      [0.258, 0.166, 0.083]
    )
    for (const y of [-0.405, -0.215, 0.215, 0.405]) {
      const R = r * (1.019 - Math.abs(y) * 0.36)
      s.part(
        'metal',
        new T.CylinderGeometry(R - r * y * 0.018, R + r * y * 0.018, l * 0.041, 24, 1, true).translate(
          0,
          l * y,
          0
        ),
        [0.05, 0.044, 0.034],
        0.52,
        0.53
      )
    }
    return s.finish()
  }
  const { part, finish } = workshop()
  const lathe = (shape, n = 72, from = 0, sweep = Math.PI * 2) =>
    new T.LatheGeometry(
      shape.map(([a, b]) => new T.Vector2(a * r, b * l)),
      n,
      from,
      sweep
    )
  const iron = [0.051, 0.044, 0.034],
    oak = [0.274, 0.172, 0.091],
    pitch = [0.054, 0.026, 0.012]
  part(
    'wood',
    lathe([
      [0.79, -0.5],
      [0.934, -0.25],
      [0.982, 0],
      [0.934, 0.25],
      [0.79, 0.5],
    ]),
    pitch
  )
  for (let i = 0; i < 24; i++) {
    const shade = 0.91 + 0.21 * Math.sin(357 * i) + 0.067 * Math.cos(i * 2.49)
    const angle = (k) => (k * Math.PI) / 12 + 0.017 * Math.sin((k * Math.PI * 7) / 12)
    const stave = lathe(
      [
        [0.764, -0.46],
        [0.775, -0.5],
        [0.817, -0.5],
        [0.95, -0.25],
        [1, 0],
        [0.95, 0.25],
        [0.817, 0.5],
        [0.775, 0.5],
        [0.764, 0.46],
      ],
      4,
      angle(i),
      angle(i + 1) - angle(i) - 0.006
    )
    part(
      'wood',
      stave,
      oak.map((v) => v * shade)
    )
  }
  for (const s of [-1, 1]) {
    for (const t of [0.26, 0.427]) {
      const rad = 0.95 - (t - 0.25) * 0.532
      const y = s * t
      for (let j = 0; j < 3; j++) {
        const theta = j * 2.0944 + t * 13 + s * 0.62
        const x = Math.sin(theta) * r * (rad + 0.021),
          z = Math.cos(theta) * r * (rad + 0.021)
        part(
          'metal',
          new T.SphereGeometry(r * 0.021, 10, 6).translate(x, y * l, z),
          [0.109, 0.082, 0.055],
          0.48,
          0.55
        )
      }
      const a = rad + s * 0.012,
        b = rad - s * 0.012
      part(
        'metal',
        lathe([
          [a - 0.01, y - 0.022],
          [a + 0.021, y - 0.019],
          [b + 0.021, y + 0.019],
          [b - 0.01, y + 0.022],
        ]),
        iron,
        0.49,
        0.54
      )
    }
    part(
      'wood',
      new T.CylinderGeometry(r * 0.788, r * 0.788, l * 0.031, 72).translate(0, 0.451 * s * l, 0),
      [0.335, 0.226, 0.127]
    )
    for (let j = -2; j <= 2; j++) {
      const z = r * j * 0.267,
        w = Math.sqrt((r * 0.765) ** 2 - z * z)
      part('wood', new T.BoxGeometry(2 * w, 0.003, r * 0.013).translate(0, 0.4665 * s * l, z), pitch)
    }
    // Bevelled chime and inset bung.
    part(
      'wood',
      new T.TorusGeometry(0.79 * r, 0.013 * r, 8, 76).rotateX(Math.PI / 2).translate(0, s * 0.498 * l, 0),
      oak
    )
    part(
      'wood',
      new T.CylinderGeometry(0.09 * r, 0.09 * r, 0.015, 32).translate(0.19 * r, 0.47 * l * s, 0.386 * r),
      [0.129, 0.054, 0.015]
    )
  }
  return finish()
}

// Locate the heads of the original casks on the stowage grid. The centres
// carry small random offsets from Blender, so recover these from the mesh.
export function stores(group, M, body, hold) {
  const wood = group.children.find((o) => o.material === M.wood)
  const metal = group.children.find((o) => o.material === M.metal)
  if (!wood || !metal) return []
  const { position: p, color: c } = wood.geometry.attributes
  const levels = [-5.65, -4.671, -3.7988]
  const rows = []
  for (const [x0, end] of [
    [-18.5, -10],
    [-6.4, -4.6],
    [8, 12.6],
    [-1.2, 3.6],
  ])
    for (let x = x0; x < end; x += 1.42) rows.push(x)
  const bins = [new Map(), new Map(), new Map(), new Map()]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (y > -3.7 || Math.abs(c.getX(i) - 0.539) > 0.003) continue
    const k = levels.findIndex((v) => Math.abs(v - y) < 0.004)
    if (k < 0) continue
    const d = 0.55 - 0.06 * k,
      j = Math.round((z - d * (k % 2)) / (2 * d)),
      zc = (2 * j + (k % 2)) * d
    if (Math.abs(z - zc) > 0.061) continue
    const end = 0.63 - 0.05 * k
    const xc = rows.find((q) => Math.abs(Math.abs(x - q) - end) < 0.042)
    if (xc === undefined) continue
    const key = xc + '/' + j
    if (!bins[k].has(key)) bins[k].set(key, {})
    bins[k].get(key)[x < xc ? 'a' : 'b'] = new T.Vector3(x, y, z)
  }
  for (let k = 0; k < 3; k++)
    for (const [id, pair] of bins[k]) {
      if (!pair.a || !pair.b) return []
      const center = pair.a.clone().lerp(pair.b, 0.5)
      bins[k].set(id, { center, dir: pair.b.sub(pair.a).normalize() })
    }
  if (bins[0].size < 50) return []
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 7; i++)
        bins[3].set([s, k, i].join('/'), {
          center: new T.Vector3(15.9 + i * 0.52, -5.56 + k * 0.72, 1.7 * s),
          dir: new T.Vector3(0, 0, 1),
        })
  const all = bins.flatMap((b, k) =>
    [...b.values()].map((q) => ({ ...q, r: [0.53, 0.47, 0.41, 0.21][k], l: [1.32, 1.22, 1.12, 0.62][k] }))
  )
  for (const o of [wood, metal]) {
    const g = o.geometry,
      { position: p, color: c } = g.attributes,
      idx = g.index.array,
      keep = []
    const v = new T.Vector3()
    const inside = (i) => {
      if (p.getY(i) > -3.32 || Math.abs(c.getX(i) - (o === wood ? 0.539 : 0.212)) > 0.004) return false
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      for (const b of all) {
        if (
          Math.abs(b.center.x - x) > 0.69 ||
          Math.abs(b.center.y - y) > 0.55 ||
          Math.abs(b.center.z - z) > 0.58
        )
          continue
        v.set(x, y, z).sub(b.center)
        const a = v.dot(b.dir)
        if (Math.abs(a) <= b.l / 2 + 0.009 && v.lengthSq() - a * a < (b.r + 0.024) ** 2) return true
      }
      return false
    }
    const mask = Uint8Array.from({ length: p.count }, (_, i) => +inside(i))
    for (let i = 0; i < idx.length; i += 3)
      if (!(mask[idx[i]] && mask[idx[i + 1]] && mask[idx[i + 2]])) keep.push(idx[i], idx[i + 1], idx[i + 2])
    g.setIndex(keep)
  }
  // Maintain a fore-and-aft inspection lane and a bypass around the pump well.
  for (let k = 0; k < 3; k++)
    for (const [id, { center: p }] of bins[k]) {
      if (Math.abs(p.z) < 0.54 || (p.x > -7.1 && p.x < 0.4 && p.z < 0 && p.z > -3.12)) bins[k].delete(id)
    }
  // Cut short the low shelf run where the forward shell turns in.
  for (const [id, { center: p }] of bins[3]) {
    if (p.y < -5.4) p.z = Math.sign(p.z) * 1.38
  }
  for (let k = 0; k < 3; k++)
    for (const [id, { center: p }] of bins[k]) {
      const r = 0.53 - k * 0.06,
        l = 0.66 - k * 0.05,
        y = [-5.65, -4.63, -3.728][k]
      for (const dx of [-l, 0, l])
        for (const dy of [-0.84 * r, -0.5 * r, 0, 0.5 * r]) {
          if (Math.abs(p.z) + Math.sqrt(r * r - dy * dy) + 0.13 > clearanceAt(p.x + dx, y + dy))
            bins[k].delete(id)
        }
    }
  // Continuous transverse dunnage beneath each tier. The inner posts bridge the clear aisle.
  const supports = workshop(),
    timber = [0.233, 0.136, 0.069]
  // A level bed under the lowest dunnage. Shingle ridges must not pass
  // through the bottom stave. Hold the walking strip at its collision height.
  const ballast = group.children.find((o) => o.material === M.paint).geometry
  const bed = components(ballast).find((b) => b.faces.length === 4752 && b.mid[1] < -6)
  if (bed) {
    const pos = ballast.attributes.position,
      indices = ballast.index.array,
      unique = new Set()
    for (const j of bed.faces) for (let i = 0; i < 3; i++) unique.add(indices[j + i])
    const level = (x, z) =>
      -6.142 - 0.128 * T.MathUtils.smoothstep(Math.abs(z), 0.28, 0.558) + 0.013 * Math.sin(5 * x + 6 * z)
    for (const i of unique) pos.setY(i, level(pos.getX(i), pos.getZ(i)))
    pos.needsUpdate = true
    hold.add((group) => gravelBed(group, M, level), BALLAST)
  }
  const levelsY = [-5.65, -4.63, -3.728]
  for (const [k, bin] of bins.entries()) {
    if (k === 3) break
    const spans = new Map()
    for (const [key, { center: p }] of bin) {
      p.y = levelsY[k]
      const x = Number(key.split('/')[0]),
        id = x + '/' + Math.sign(p.z)
      if (!spans.has(id)) spans.set(id, { x, side: Math.sign(p.z), zs: [] })
      spans.get(id).zs.push(Math.abs(p.z))
    }
    const r = [0.53, 0.47, 0.41][k],
      a = [0.388, 0.354, 0.322][k]
    for (const { x, side, zs } of spans.values()) {
      const lo = Math.min(...zs) - 0.26,
        hi = Math.max(...zs) + 0.26
      const y = levelsY[k] - r * 0.935
      // Recessed end grain peg and a retaining lip on the exposed bearer.
      for (const X of [x - a, x + a]) {
        supports.box(
          X,
          y - 0.031,
          side * (lo - 0.008),
          0.11,
          0.065,
          0.034,
          [0.148, 0.076, 0.034],
          0.006,
          'wood',
          0.022
        )
        supports.part(
          'metal',
          new T.CylinderGeometry(0.017, 0.017, 0.018, 12)
            .rotateX(Math.PI / 2)
            .translate(X, y - 0.032, side * (lo - 0.029)),
          [0.118, 0.09, 0.053],
          0.5,
          0.61,
          0.022
        )
      }
      for (const sign of [-1, 1]) {
        const X = x + sign * a
        const height = [0.172, 0.112, 0.096][k]
        const bearer = supports.box(
          X,
          y - height / 2,
          (side * (hi + lo)) / 2,
          0.104,
          height,
          hi - lo,
          timber,
          0.006,
          'wood',
          0.016
        )
        if (!k) fitBearer(bearer)
        for (const z of zs)
          for (const s of [-1, 1]) {
            supports.box(
              X,
              y + 0.027,
              side * (z + s * r * 0.483),
              0.101,
              0.06,
              0.094,
              [0.183, 0.097, 0.045],
              0.006,
              'wood',
              0.018
            )
          }
        if (k > 0) {
          const prev = levelsY[k - 1],
            R = r + 0.06,
            rest = prev + R * 0.963
          const gap = y - height - rest
          if (gap > 0.001)
            supports.box(
              X,
              rest + gap / 2,
              (side * (hi + lo)) / 2,
              0.093,
              gap + 0.01,
              hi - lo,
              timber,
              0.004,
              'wood',
              0.016
            )
        }
      }
    }
  }
  // Wedges prevent the magazine kegs rolling off their shelves.
  for (const { center: p } of bins[3].values()) {
    for (const s of [-1, 1]) {
      supports.box(p.x + s * 0.152, p.y - 0.185, p.z, 0.07, 0.05, 0.502, timber, 0.004, 'wood', 0.022)
    }
  }
  for (const [type, geo] of supports.finish()) {
    const mesh = new T.Mesh(geo, M[type])
    mesh.name = 'Cask bearers'
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }

  for (const bin of bins) if (bin.size > 20) for (const { center } of bin.values()) hold.seats.push(center)
  hold.add((group) => loadCasks(group, M, bins))
  return bins.map((b) => b.size)
}

function gravelBed(body, M, level) {
  // Rounded flint and darker chips along the foot of each tier.
  const chip = workshop()
  chip.part('paint', new T.IcosahedronGeometry(1, 0), [0.127, 0.111, 0.092], 0.96, 0, 0.029)
  const geo = chip.finish()[0][1],
    piles = [],
    color = []
  let seed = 1805
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (const s of [-1, 1])
    for (let j = 0; j < 6; j++)
      for (let x = -18.53; x < 12.94; x += 0.09) {
        const z = s * (0.391 + j * 0.074 + 0.046 * rand()),
          a = x + 0.052 * rand()
        if ((a > -10.1 && a < -7.25) || (a > -4.65 && a < -1.6) || clearanceAt(a, -6.32) < Math.abs(z) + 0.29)
          continue
        const r = 0.016 + 0.031 * rand(),
          v = 0.012 + 0.017 * rand()
        const m = new T.Matrix4()
          .makeRotationY(rand() * 6.28)
          .scale(new T.Vector3(r, v, 0.019 + rand() * 0.027))
        piles.push(m.setPosition(a, level(a, z) - 0.006, z))
        color.push(0.017, 0.038 + 0.114 * rand())
      }
  const gravel = new T.InstancedMesh(geo, M.paintI, piles.length)
  geo.setAttribute('iLight', new T.InstancedBufferAttribute(new Float32Array(color), 2))
  piles.forEach((p, i) => gravel.setMatrixAt(i, p))
  gravel.receiveShadow = true
  gravel.name = 'Ballast'
  gravel.userData.shingle = true
  gravel.computeBoundingSphere()
  body.add(gravel)
}

function loadCasks(body, M, bins) {
  bins.forEach((bin, k) => {
    const entries = [...bin.values()]
    const streams = []
    const bounds = new T.Sphere()
    const clip = new T.Frustum(),
      pv = new T.Matrix4()
    let cached = ''
    const close = new Set()
    const cull = (p, blocked, camera) => {
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(body.matrixWorld)
      clip.setFromProjectionMatrix(pv, camera.coordinateSystem, camera.reversedDepth)
      const levels = entries.map(({ center: c }, i) => {
        if (!clip.intersectsSphere(bounds.set(c, 1.02)) || blocked(c.x, c.y, c.z, 0.75, 0.58, 0.59)) return 2
        if (p.distanceToSquared(c) < (close.has(i) ? 54 : 42)) {
          close.add(i)
          return 0
        }
        close.delete(i)
        return 1
      })
      const key = levels.join('')
      if (key === cached) return
      cached = key
      for (const { mesh, far, matrices, values } of streams) {
        let count = 0
        for (let i = 0; i < levels.length; i++)
          if (levels[i] === +far) {
            mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16)
            mesh.geometry.attributes.iLight.setXY(count, values[2 * i], values[2 * i + 1])
            count++
          }
        mesh.instanceMatrix.needsUpdate = true
        mesh.geometry.attributes.iLight.needsUpdate = true
        mesh.count = count
        mesh.visible = count > 0
      }
    }
    for (const far of [false, true])
      for (const [type, geo] of cooperage([0.53, 0.47, 0.41, 0.21][k], [1.32, 1.22, 1.12, 0.62][k], far)) {
        const light = new Float32Array(bin.size * 2)
        const mesh = new T.InstancedMesh(geo, M[type + 'I'], bin.size)
        entries.forEach(({ center, dir }, i) => {
          const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
          q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), i * 2.39996))
          mesh.setMatrixAt(i, new T.Matrix4().makeRotationFromQuaternion(q).setPosition(center))
          light.set([0.012, 0.047 + 0.032 * Math.cos(i * 42 + k * 3)], i * 2)
        })
        geo.setAttribute('iLight', new T.InstancedBufferAttribute(light, 2))
        // Below the waterline the contact pass and baked lighting carry the shading.
        mesh.receiveShadow = true
        mesh.castShadow = false
        mesh.userData.cooperage = far ? 'far' : 'near'
        streams.push({ mesh, far, matrices: mesh.instanceMatrix.array.slice(), values: light.slice() })
        // Section photography can use the existing full stream even when
        // this camera sees only the far tier. Do not mutate the live LOD.
        if (!far) mesh.userData.stowage = streams.at(-1).matrices
        if (!far && type === 'wood') mesh.userData.cull = cull
        mesh.frustumCulled = false
        mesh.visible = !far
        body.add(mesh)
      }
  })
}
