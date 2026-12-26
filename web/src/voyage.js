import load from './materials/load.json'
import { mount } from './battery.js'
// Sailing model: every sail is a cloth plane in the apparent wind; hull, rudder and waves do the rest.
import * as THREE from 'three'
const D = Math.PI / 180,
  cl = THREE.MathUtils.clamp,
  lerp = THREE.MathUtils.lerp
export const REST = 20 * D // yards as modelled: braced 20 degrees for wind on the port quarter
export class Voyage {
  constructor(ship, height, bones, SDV) {
    Object.assign(this, { height, bones, SDV })
    this.loading = load
    ship.root.position.y = load.rootY
    ship.root.rotation.z = load.pitch
    Object.assign(this, {
      ship,
      t: 0,
      x: 0,
      z: 0,
      yaw: 0,
      u: 3.2,
      v: 0,
      r: 0,
      heave: 0,
      pitch: 0,
      roll: 0,
      wheel: 0,
      rudder: 0,
      hold: 0,
      helmsman: true,
      auto: true,
      windDir: Math.atan2(0.57, 0.82),
      windKn: 13,
      gust: 1,
      brace: { fore: REST, main: REST, mizzen: REST },
      braceWant: { fore: REST, main: REST, mizzen: REST },
      sheet: 0.36,
      sheetWant: 0.36,
      jib: 1,
      jibWant: 1,
      rate: 3,
      ports: 1,
      portsWant: 1,
      heel: 0,
      app: { a: 0, v: 0 },
      luff: 0,
      recoilHeel: 0,
    })
    this.m = Object.fromEntries(ship.J.masts.map((m) => [m.name, m]))
    this.hx = 0
    this.hp = [0, 0, 0]
  }
  course(cmd) {
    const p =
      cmd === 'full'
        ? () => 1
        : cmd === 'battle'
          ? (n) => (/_t$|^jib$|driver|_g$/.test(n) ? 1 : 0)
          : cmd === 'tops'
            ? (n) => (/_t$|staysail/.test(n) ? 1 : 0)
            : () => 0
    for (const n in this.ship.sails) this.ship.sails[n].want = p(n)
  }
  step(dt) {
    this.t += dt
    const S = this.ship.sails,
      e = (r) => 1 - Math.exp(-r * dt)
    const g =
      1 +
      0.1 * Math.sin(this.t * 0.31) +
      0.07 * Math.sin(this.t * 0.83 + 1) +
      0.05 * Math.sin(this.t * 1.9 + 2)
    this.gust = g
    const Vw = this.windKn * 0.5144 * g,
      wd = this.windDir + 0.05 * Math.sin(this.t * 0.13),
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      wx = Math.cos(wd) * Vw,
      wz = Math.sin(wd) * Vw
    // apparent wind in ship axes: x ahead, z starboard (yaw turns the bow to port when positive)
    const ax = wx * c - wz * s - this.u,
      az = wx * s + wz * c - this.v,
      V = Math.hypot(ax, az) + 1e-4
    this.app = { x: ax, z: az, v: V, a: Math.atan2(az, ax) }
    const ta = Math.atan2(wx * s + wz * c, wx * c - wz * s)
    this.trueA = ta
    if (this.auto) {
      const b = cl(this.app.a * 0.5, -46 * D, 46 * D)
      for (const k of ['fore', 'main', 'mizzen'])
        this.braceWant[k] = b + (k === 'fore' ? 0.02 : k === 'mizzen' ? -0.03 : 0)
      const f = Math.abs(this.app.a)
      this.sheetWant = Math.sign(this.app.a || 1) * lerp(1.15, 0.16, cl((f - 0.2) / 2.3, 0, 1))
      this.jibWant = Math.sign(this.app.a || 1)
    }
    for (const k in this.brace) this.brace[k] += cl(this.braceWant[k] - this.brace[k], -0.22 * dt, 0.22 * dt)
    this.sheet += cl(this.sheetWant - this.sheet, -0.4 * dt, 0.4 * dt)
    this.jib += cl(this.jibWant - this.jib, -0.8 * dt, 0.8 * dt)
    // sails
    let X = 0,
      Z = 0,
      M = 0,
      H = 0,
      luff = 0,
      tot = 0
    const q = 0.5 * 1.225 * 1.3 * V * V
    for (const n in S) {
      const a = S[n]
      a.set += cl(a.want - a.set, -0.17 * dt, 0.17 * dt)
      let nx, nz, k
      if (a.type === 'square') {
        const b = this.brace[n.split('_')[0]]
        nx = Math.cos(b)
        nz = Math.sin(b)
      } else if (a.type === 'gaff') {
        nx = Math.sin(Math.abs(this.sheet))
        nz = Math.cos(this.sheet) * Math.sign(this.sheet || 1)
      } else {
        const j = 0.42
        nx = Math.sin(j)
        nz = Math.cos(j) * Math.sign(this.jib || 1)
      }
      const w = (ax * nx + az * nz) / V
      k = Math.sign(w) * Math.min(1, Math.abs(w) * 1.55)
      const extra =
        this.studding &&
        (n === 'main_t' || n === 'fore_t') &&
        a.set > 0.96 &&
        S[n.split('_')[0] + '_course'].set > 0.96
      const f = q * (extra ? 1.39 : 1) * a.area * a.set * k * (w < 0 ? 0.7 : 1)
      X += f * nx
      Z += f * nz
      M += f * nz * (a.centre.x + 2.2)
      H += f * nz * (a.centre.y + 3)
      const tf =
        w > 0
          ? cl(0.12 + 1.35 * Math.min(w * 1.7, 1) * cl(V / 5.2, 0.25, 1.12), 0, 1.35)
          : cl(w * 1.6, -0.5, 0) + 0.1
      a.fill += (tf - a.fill) * e(1.5)
      const fl = cl(1 - Math.abs(w - 0.02) / 0.3, 0, 1) * cl(V / 7, 0.15, 1.6) + 0.035 * cl(V / 7, 0, 2)
      a.flut += (fl - a.flut) * e(2)
      luff += fl * a.area * a.set
      tot += a.area
    }
    this.luff = luff / tot
    this.power = q
    // helm
    if (this.helmsman) {
      let d = this.hold - this.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      this.eI = cl((this.eI ?? 0) + d * dt * 0.12, -0.25, 0.25)
      this.wheel += (cl(-(d * 4.5 + this.eI - this.r * 42), -1, 1) - this.wheel) * e(0.9)
    }
    this.rudder += cl(this.wheel * 32 * D - this.rudder, -0.16 * dt, 0.16 * dt)
    const st = dt * this.rate,
      m = load.loadT * 1000,
      ru = this.u * Math.abs(this.u),
      Xh = -5200 * ru - 9000 * this.u - 5e4 * Math.abs(this.rudder) * ru * 0.06,
      Zh = -1.5e5 * this.v * Math.abs(this.v) - 5.5e4 * this.v
    this.u += ((X + Xh) / m) * st * 2
    this.v += ((Z + Zh) / (m * 1.7)) * st * 2
    const Ir = m * 261.36,
      turn = 1.05e6 * Math.sin(this.rudder) * ru
    this.r += ((-M * 0.22 - turn * 1 - 5.2e7 * this.r * (Math.abs(this.u) + 0.9)) / Ir) * st * 4
    this.r = cl(this.r, -0.017, 0.017)
    this.yaw += this.r * dt * 1.6
    this.x += (this.u * c + this.v * s) * dt
    this.z += (-this.u * s + this.v * c) * dt
    // riding the sea: fit a plane through heights along and across the hull
    const P = (lx, lz) => this.height(this.x + lx * c + lz * s, this.z - lx * s + lz * c, this.t)
    let h0 = 0,
      tr = 0,
      he = 0
    let I = 0,
      J = 0
    for (const [x, area, r] of load.waterSamples) {
      const a = P(x, -r),
        b = P(x, r),
        h = (a + b) * 0.5 * area,
        u = x - load.LCF
      h0 += h
      tr += h * u
      he += (b - a) * 0.5 * r * area
      I += u * u * area
      J += r * r * area
    }
    h0 /= load.waterplaneM2
    tr /= I
    he /= J
    this.recoilHeel *= Math.exp(-dt * 0.8)
    const heel = cl((H * 1.5) / 6.2e7, -0.24, 0.24) + this.recoilHeel
    const spr = (p, v, tgt, w, z) => {
      v += (w * w * (tgt - p) - 2 * z * w * v) * dt
      return [p + v * dt, v]
    }
    ;[this.heave, this.hv = 0] = spr(this.heave, this.hv ?? 0, h0 * 0.85, 1.25, 0.5)
    ;[this.pitch, this.pv = 0] = spr(this.pitch, this.pv ?? 0, tr * 0.75, 1.1, 0.45)
    ;[this.roll, this.rv = 0] = spr(this.roll, this.rv ?? 0, heel - he * 0.55, 0.72, 0.22)
    const o = this.ship.root
    o.position.set(this.x, load.rootY + this.heave - this.pitch * load.LCF, this.z)
    o.rotation.set(this.roll, this.yaw, load.pitch + this.pitch, 'YZX')
    o.updateMatrixWorld(true)
  }
  pose(dt) {
    // puts wheel, rudder, yards and sails where the sim says
    const { bones, SDV } = this
    const { sails: S, parts, B } = this.ship,
      I = new THREE.Matrix4(),
      R = new THREE.Matrix4(),
      T = new THREE.Matrix4()
    parts.wheel.rotation.x = this.wheel * Math.PI * 2.2
    parts.rudder.quaternion.setFromAxisAngle(parts.rudderAxis, this.rudder)
    const about = (p, ax, ang, out, drop = 0) => {
        out
          .makeTranslation(p.x, p.y - drop, p.z)
          .multiply(R.makeRotationAxis(ax, ang))
          .multiply(T.makeTranslation(-p.x, -p.y, -p.z))
        return out
      },
      Y = new THREE.Vector3(0, 1, 0),
      p = new THREE.Vector3()
    for (const k in this.m) {
      const m = this.m[k],
        a = -(this.brace[k] - REST)
      for (const y in m.yards) {
        const z = m.yards[y].z,
          o = y === 'c' ? 0 : y === 't' ? m.o1 : m.o2,
          st = S[`${k}_${y}`]?.set ?? 1,
          d = { c: 0, t: 0.52 * (z - m.lm - 1), g: 0.55 * (z - m.tm - 0.5), r: 1.5 }[y] * (1 - st)
        p.set(m.x - m.k * (z - m.zd) + o, z, 0)
        about(p, Y, a, bones[B[`${k}_${y}`]], Math.max(0, d))
      }
    }
    const mz = this.m.mizzen,
      dr = S.driver
    p.set(mz.x - mz.k * (17 - mz.zd), 17, 0)
    about(p, Y, this.sheet - 0.36, bones[B.driver])
    for (const [key, index] of Object.entries(B)) {
      const yard = this.ship.node['Spar_' + key]
      if (yard) {
        yard.matrixAutoUpdate = false
        yard.matrix.copy(bones[index])
        yard.matrixWorldNeedsUpdate = true
      }
    }
    for (const n of ['jib', 'fore_topmast_staysail', 'flying_jib']) {
      const s = S[n],
        a = (this.jib - 1) * s.ang0
      about(s.tackV, s.axis, a, bones[s.b])
    }
    for (const n in S) {
      const s = S[n],
        v = SDV[s.b * 5 + 3]
      let f = s.fill
      if (s.type === 'gaff') f *= Math.sign(this.sheet || 1)
      if (s.type === 'stay') f *= Math.sign(this.jib || 1)
      v.set(Math.max(0.02, s.set), f, s.flut, v.w)
    }
    for (const n in this.ship.sails) this.ship.sails[n].mesh.visible = true
    this.ports += cl(this.portsWant - this.ports, -0.7 * dt, 0.7 * dt)
    const M = new THREE.Matrix4(),
      dirty = new Set()
    if (this.lp !== this.ports) {
      this.lp = this.ports
      for (const l of this.ship.lids) {
        const e = this.ports
        M.copy(l.m).multiply(R.makeRotationZ(l.shut + (l.open - l.shut) * e))
        l.im.setMatrixAt(l.i, M)
        dirty.add(l.im)
      }
      this.gd = true
    }
    let any = this.gd
    for (const g of this.ship.guns) if (g.rec > 0) any = true
    if (any) {
      for (const g of this.ship.guns) {
        g.rec = Math.max(0, g.rec - dt * 0.32)
        const lid = 'LGDMGDUGD'.includes(g.deck),
          back =
            (lid ? (1 - this.ports) * 1.75 : 0) +
            1.25 * Math.min(1, g.rec * 1.0) * (g.rec > 0.93 ? (1 - g.rec) / 0.07 : 1)
        mount(g, Math.min(back, 1.75), M)
        for (const im of g.ms) {
          im.setMatrixAt(g.i, M)
          dirty.add(im)
        }
      }
      this.gd = this.ports > 0 && this.ports < 1
    }
    if (any) this.ship.tackle()
    for (const d of dirty) d.instanceMatrix.needsUpdate = true
  }
}
