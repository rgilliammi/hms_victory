import * as T from 'three/webgpu'
import { workshop } from './battery.js'
const V = (...a) => new T.Vector3(...a)
// Exported tackles are static pairs of 24 breeching segments and three falls.
export function oldTackle(F, i) {
  if (Math.abs(F[i + 3] - 0.034) > 0.00001 || i + 54 * 12 > F.length) return false
  for (let j = 0; j < 54; j++)
    if (Math.abs(F[i + j * 12 + 3] - (j % 27 < 24 ? 0.034 : 0.011)) > 0.00001) return false
  return true
}
export function reeve(guns, P, Q, X, Y, liningAt) {
  const start = P.length / 4
  for (const g of guns) {
    g.first = P.length / 4
    g.ends = []
    g.studs = []
    for (const s of [-1, 1]) {
      const reach = g.k === 'gun' ? 1.6 + g.shift : 0.79
      for (const [y, z, set] of [
        [-0.24, 0.91, 0.093],
        [-0.46, 1.05, 0.201],
      ]) {
        const pos = V(reach, y, s * z).applyMatrix4(g.m),
          side = Math.sign(pos.z)
        const start = pos.clone()
        let d = 0
        if (['LGD', 'MGD', 'UGD', 'QD', 'FC', 'CAR'].includes(g.deck)) {
          for (const offset of [0, 0.055, -0.055, 0.11, -0.11, 0.165, -0.165]) {
            pos.x = start.x + offset
            d = liningAt(pos.x, pos.y, side)
            if (d > 2 && Math.abs(d - Math.abs(pos.z)) < 1.12) break
            d = 0
          }
        }
        if (d) {
          const dir = V(g.base.dx, 0, g.base.dz)
          pos.z = side * d
          g.studs.push(pos.clone())
          pos.addScaledVector(dir, -set)
        } else {
          pos.copy(start)
          g.studs.push(null)
        }
        g.ends.push(pos)
      }
      for (let j = 0; j < 26; j++) {
        P.push(0, 0, 0, j < 14 ? 0.032 : 0.012)
        Q.push(0, 0, 0, 0)
        X.push(0, 1)
        Y.push(0, 0, 0, 0)
      }
    }
  }
  return ({ rP, rQ }) => {
    for (const g of guns) {
      let i = g.first,
        k = 0
      const line = (a, b) => {
        rP.setXYZ(i, a.x, a.y, a.z)
        rQ.setXYZ(i++, b.x, b.y, b.z)
      }
      for (const s of [-1, 1]) {
        const point = (x, y, z) => V(x, y, z * s).applyMatrix4(g.live)
        const end = g.ends[k++],
          block = g.ends[k++],
          eye = point(0.38, -0.247, 0.412)
        const bend = eye.clone().lerp(end, 0.5)
        const hauled = eye.distanceTo(end)
        const weight = 0.039 * Math.sin(g.base.x * 4.27 + s)
        bend.y -= Math.max(0.025, 0.425 + weight - 0.18 * hauled)
        bend.x += weight * Math.max(0, 1.45 - hauled)
        const curve = new T.CatmullRomCurve3([
          point(-0.195, 0, 0),
          point(-0.14, -0.078, 0.265),
          eye,
          bend,
          end,
        ])
        let a = curve.getPoint(0)
        for (let j = 1; j <= 14; j++) {
          const b = curve.getPoint(j / 14)
          line(a, b)
          a = b
        }
        for (const t of [-0.035, 0, 0.035]) {
          const first = g.k === 'gun' ? point(0.268, -0.455 + t, 0.501) : point(0.15, -0.455 + t, 0.457)
          const last = block.clone().add(V(0, t, 0))
          let prev = first
          for (let j = 1; j <= 4; j++) {
            const u = j / 4,
              p = first.clone().lerp(last, u)
            p.y -= 4 * u * (1 - u) * Math.max(0.006, 0.069 + weight * 0.28 - 0.025 * hauled + t * 0.24)
            line(prev, p)
            prev = p
          }
        }
      }
    }
    for (const attr of [rP, rQ]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(start * 4, guns.length * 52 * 4)
      attr.needsUpdate = true
    }
  }
}

export function fitOut(body, M, J, deckY, guns, liningAt) {
  const { box, part, finish } = workshop()
  const brass = [0.73, 0.421, 0.114],
    dark = [0.09, 0.047, 0.025],
    gold = [0.53, 0.29, 0.067],
    ivory = [0.6, 0.49, 0.327],
    mahogany = [0.197, 0.064, 0.026]
  const trim = (x, y, z, w, h, d, c = mahogany) => box(x, y, z, w, h, d, c, 0.005, 'wood', 0.053)
  const hardware = (geo, c = brass) => part('metal', geo, c, 0.26, 0.78, 0.095)
  for (const g of guns)
    for (const [i, p] of g.ends.entries()) {
      const foot = g.studs[i],
        dir = V(g.base.dx, 0, g.base.dz)
      const q = new T.Quaternion().setFromUnitVectors(V(1, 0, 0), dir)
      const seat = foot ?? p.clone().addScaledVector(dir, i % 2 ? 0.201 : 0.093)
      const fit = (geo, at, c = dark, wood = false) => {
        geo.applyQuaternion(q).translate(...at.toArray())
        part(wood ? 'wood' : 'metal', geo, c, wood ? 0.47 : 0.32, wood ? 0 : 0.63, 0.08)
      }
      const at = (t) => p.clone().addScaledVector(dir, t)
      const plumb = (r, length) => new T.CylinderGeometry(r, r, length, 16).rotateZ(Math.PI / 2)
      fit(plumb(0.077, 0.028), seat)
      fit(plumb(0.027, 0.102), seat.clone().addScaledVector(dir, -0.046))
      fit(new T.TorusGeometry(0.051, 0.012, 8, 20), seat.clone().addScaledVector(dir, -0.077))
      if (i % 2) {
        fit(new T.SphereGeometry(1, 16, 10).scale(0.109, 0.081, 0.059), p, [0.274, 0.12, 0.035], true)
        for (const side of [-1, 1]) {
          fit(new T.TorusGeometry(0.065, 0.009, 7, 22).scale(1.54, 1.16, 1).translate(0, 0, side * 0.017), p)
          fit(
            new T.CylinderGeometry(0.018, 0.018, 0.014, 12)
              .rotateX(Math.PI / 2)
              .translate(0, 0, side * 0.059),
            p,
            brass
          )
        }
      }
    }
  const black = [0.032, 0.025, 0.019],
    hemp = [0.398, 0.292, 0.164]
  function beam(pts, r, c, t = 'cloth', n = 10) {
    part(
      t,
      new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, r, 7),
      c,
      0.56,
      t === 'metal' ? 0.57 : 0,
      0.084
    )
  }
  const sphere = (v, r, c) => hardware(new T.SphereGeometry(r, 9, 6).translate(...v.toArray()), c)
  let fitted = 0
  for (const l of J.lids) {
    const [x, y, z] = l.h,
      s = Math.sign(z),
      [tx, , tz] = l.a
    // Inside hoisting gear and lining. Use the actual planking for each end of
    // the cleat, fall and sill so they follow the changing beam of each deck.
    const inward = (u, v, offset = 0) => {
      const X = x + tx * u,
        Y = y + v,
        d = liningAt(X, Y, s)
      return d > 2 && Math.abs(d - Math.abs(z)) < 1.48 ? V(X, Y, s * (d - offset)) : null
    }
    const sill = Array.from({ length: 9 }, (_, i) => {
      const u = (i / 8 - 0.5) * (l.w + 0.148)
      for (const h of [0.087, 0.105, 0.127, 0.145, 0.161]) {
        const seat = inward(u, -l.hh - h, 0.019)
        if (seat) return seat
      }
      return null
    })
    // The aft pair lands on the return. Stop at the last continuous wood.
    while (sill.length && !sill[0]) sill.shift()
    while (sill.length && !sill[sill.length - 1]) sill.pop()
    if (sill.length >= 5 && sill.every(Boolean)) {
      const trim = l.t === 'UGD' ? [0.272, 0.044, 0.021] : [0.147, 0.064, 0.023]
      beam(sill, 0.037, trim, 'wood')
      for (const k of [1, sill.length - 2]) sphere(sill[k].clone().add(V(0, 0, -s * 0.034)), 0.013, black)
      fitted++
    }
    for (const k of [-1, 1]) {
      const u = (l.w * 0.5 + 0.153) * k
      const top = inward(k * l.w * 0.311, 0.159, 0.035),
        p = inward(u, -0.229, 0.074),
        q = inward(u, -0.059, 0.061)
      if (!top || !p || !q) continue
      const tang = V(tx, 0, tz),
        dir = V(...l.n)
      const shift = (a, h, d = 0, w = 0) =>
        a
          .clone()
          .add(V(0, h, 0))
          .addScaledVector(dir, -d)
          .addScaledVector(tang, w)
      const plate = (a, r, len, c) =>
        part(
          'metal',
          new T.CylinderGeometry(r, r, len, 16)
            .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir))
            .translate(...a.toArray()),
          c,
          0.42,
          0.5,
          0.07
        )
      plate(top, 0.055, 0.085, black)
      plate(shift(p, 0, -0.042), 0.034, 0.104, black)
      plate(shift(q, 0, -0.032), 0.034, 0.091, black)
      beam([shift(p, -0.041), p, q, shift(q, 0.041, 0.018)], 0.024, black, 'metal')
      beam(
        [
          shift(top, 0, 0.043),
          shift(top, -0.04, 0.067),
          shift(q, 0.028, 0.04),
          q,
          shift(p, 0, 0.027),
          shift(p, -0.019),
          shift(q, -0.034, 0.009),
        ],
        0.014,
        hemp
      )
      if (k === 1) {
        // Several bights hung from a belaying cleat, tucked at the throat.
        for (let j = 0; j < 4; j++) {
          const b = Array.from({ length: 27 }, (_, i) => {
            const a = (2 * Math.PI * i) / 26
            return shift(
              q,
              -0.212 + (0.24 + j * 0.006) * Math.cos(a),
              0.037 + j * 0.021,
              0.092 * Math.sin(a) + 0.009 * j
            )
          })
          beam(b, 0.012, hemp, 'cloth', 26)
        }
        beam(
          [shift(q, 0.03), shift(q, 0.037, 0.106), shift(q, -0.046, 0.111), shift(q, -0.086, 0.048)],
          0.014,
          hemp
        )
      }
    }
  }
  body.userData.fittedSills = fitted
  // Close the gap between the deck mesh and the raked stern, with a paneled seat plinth.
  for (const [level, edge, back, width] of [
    [2.9, -27.4, -29.96, 5.38],
    [5.1, -29, -30.5, 5.21],
    [7.25, -30.4, -31.05, 4.94],
  ]) {
    for (let i = -4; i <= 4; i++) {
      const w = ((width - 0.26) * 2) / 9,
        z = i * w,
        x = back - 0.45 * (1 - (z / width) ** 2),
        y = deckY(x, level, z)
      const length = edge - x + 0.42
      part(
        'deck',
        new T.BoxGeometry(length, 0.088, w + 0.012)
          .rotateZ(-0.109)
          .translate(x + length / 2 - 0.2, y - 0.056 - 0.109 * (length / 2 - 0.2), z),
        ivory,
        0.6,
        0,
        0.064
      )
      const enamel = level > 4 ? [0.45, 0.518, 0.511] : mahogany,
        lip = level > 4 ? [0.62, 0.663, 0.621] : ivory
      trim(x, y + 0.023, z, 0.39, 0.51, w + 0.014, enamel)
      trim(x + 0.203, y + 0.072, z, 0.042, 0.29, w * 0.89, lip)
      trim(x + 0.23, y + 0.074, z, 0.024, 0.215, w * 0.82, enamel)
      trim(x + 0.228, y + 0.255, z, 0.065, 0.037, w, level > 4 ? lip : gold)
      hardware(new T.TorusGeometry(0.039, 0.007, 8, 20).rotateY(1.571).translate(x + 0.263, y + 0.07, z))
      hardware(new T.SphereGeometry(0.019, 12, 8).translate(x + 0.26, y + 0.113, z))
    }
  }
  // The glazed lanterns now have their own continuous dark frames.
  for (const [type, geo] of finish()) {
    const mesh = new T.Mesh(geo, M[type])
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
}
