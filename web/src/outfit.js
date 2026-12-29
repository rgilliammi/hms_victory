import * as T from 'three/webgpu'
import { drawTackle, looseFall } from './gunLines.js'
import { workshop } from './battery.js'
import { purchase, tackleBlock } from './tackle.js'
import { fixedCordage } from './breeching.js'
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
    if (g.k === 'gun' && !g.trial) g.purchase = [purchase(g, -1, g.ends[1]), purchase(g, 1, g.ends[3])]
  }
  looseFall(guns, (a, b, run) => {
    P.push(a.x, a.y, a.z, 0.012)
    Q.push(b.x, b.y, b.z, 0)
    X.push(0, 1)
    Y.push(0, 0, 0, -4 - run)
  })
  return ({ rP, rQ, rY }) => {
    // rY.w normally carries an export row ID. Reserve values below -3 for lay.
    drawTackle(guns, rP, rQ, (i, run) => rY.setW(i, -4 - run))
    for (const attr of [rP, rQ, rY]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(start * 4, guns.length * 52 * 4)
      attr.needsUpdate = true
    }
  }
}

export function fitOut(body, M, J, deckY, guns, liningAt) {
  const { part, finish } = workshop()
  const brass = [0.73, 0.421, 0.114],
    dark = [0.09, 0.047, 0.025],
    ivory = [0.6, 0.49, 0.327]
  const hardware = (geo, c = brass) => part('metal', geo, c, 0.26, 0.78, 0.095)
  const turns = []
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
      const plumb = (r, length) => new T.CylinderGeometry(r, r, length, 16).rotateZ(Math.PI / 2)
      if (g.purchase && !(i % 2)) {
        // Secure the breeching round the eye, clear of its shank. The
        // return and its seizing stay on the ship when the gun runs in.
        const s = i === 0 ? -1 : 1
        const at = (x, y, z) =>
          V(x, y, z * s)
            .applyQuaternion(q)
            .add(p)
        fit(plumb(0.059, 0.028), at(0.093, -0.068, 0))
        fit(plumb(0.021, 0.103), at(0.045, -0.068, 0))
        fit(new T.TorusGeometry(0.06, 0.012, 7, 20).rotateY(Math.PI / 2), at(0, -0.007, 0))
        const loop = [
          p,
          at(0.03, 0.01, 0.007),
          at(0.049, 0.052, 0.009),
          at(0.034, 0.092, 0.006),
          at(-0.01, 0.102, -0.002),
          at(-0.105, 0.058, -0.027),
          at(-0.16, 0.051, -0.04),
        ]
        turns.push({ curve: new T.CatmullRomCurve3(loop), samples: 19, gauge: 0.032 })
        for (let j = 0; j < 4; j++) {
          const x = -0.1 - j * 0.012
          const bind = new T.TorusGeometry(0.035, 0.0065, 5, 14)
            .scale(1, 1.93, 1)
            .rotateY(Math.PI / 2 - s * 0.247)
            .applyQuaternion(q)
            .translate(...at(x, 0.024 - 0.0014 * j, x * 0.253).toArray())
          part('cloth', bind, [0.196, 0.134, 0.075], 0.79, 0, 0.08)
        }
        continue
      }
      fit(plumb(0.077, 0.028), seat)
      if (g.purchase) {
        // The fixed strop sits outboard of the eye plane. Pass the hook
        // through the opening and let the crook bear on its lower rim.
        const s = i === 1 ? -1 : 1
        const frame = g.purchase[i >> 1].fixed
        const tip = V(0.105, 0, 0).applyMatrix4(frame).sub(p).applyQuaternion(q.clone().invert())
        const hook = new T.CatmullRomCurve3([
          tip,
          V(0.106, -0.022, s * 0.05),
          V(0.117, -0.018, s * 0.021),
          V(0.117, -0.012, -s * 0.014),
          V(0.109, -0.032, -s * 0.031),
          V(0.1, -0.059, -s * 0.03),
          V(0.108, -0.075, -s * 0.015),
          V(0.116, -0.077, s * 0.006),
          V(0.125, -0.071, s * 0.025),
        ])
        fit(new T.TubeGeometry(hook, 14, 0.01, 7), p)
        fit(plumb(0.021, 0.092).translate(0, 0.05, 0), seat.clone().addScaledVector(dir, -0.041))
      } else fit(plumb(0.027, 0.102), seat.clone().addScaledVector(dir, -0.046))
      fit(new T.TorusGeometry(0.051, 0.012, 8, 20), seat.clone().addScaledVector(dir, -0.077))
      if (i % 2) {
        if (g.purchase) {
          tackleBlock(part, i === 1 ? -1 : 1, g.purchase[i >> 1].fixed)
          continue
        }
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
  if (turns.length) {
    const returns = new T.Mesh(fixedCordage(turns), M.cloth)
    returns.name = 'Breeching returns'
    returns.receiveShadow = true
    body.add(returns)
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
  // Close the gap between the deck mesh and the raked stern, below the lockers fitted by windowSeats().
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
      // The original lockers already contain one panel per cushion.
      // A second row at this elevation buried the bottom half of each.
    }
  }
  // The glazed lanterns now have their own continuous dark frames.
  for (const [type, geo] of finish()) {
    const mesh = new T.Mesh(geo, M[type])
    mesh.castShadow = mesh.receiveShadow = true
    body.add(mesh)
  }
}
