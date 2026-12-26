// Powder smoke, spray, shot splashes and gulls.
import * as THREE from 'three/webgpu'
import {
  attribute,
  vec2,
  vec3,
  vec4,
  texture,
  smoothstep,
  length,
  mix,
  cameraViewMatrix,
  cameraProjectionMatrix,
  positionGeometry,
  sin,
  abs,
  varying,
  step,
} from 'three/tsl'
import { S } from './sky.js'
import { T } from './ship.js'
const MAX = 2600
export class Fx {
  constructor(scene, noise) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
    )
    g.setIndex([0, 1, 2, 0, 2, 3])
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('pA', this.A)
    g.setAttribute('pB', this.B)
    g.instanceCount = 0
    this.g = g
    this.P = []
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }),
      a = attribute('pA', 'vec4'),
      b = attribute('pB', 'vec4'),
      v = cameraViewMatrix.mul(vec4(a.xyz, 1))
    m.vertexNode = cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(a.w)), v.z, 1))
    const u = varying(positionGeometry.xy, 'vPu'),
      k = varying(b.z, 'vPk'),
      sd = varying(b.y, 'vPs'),
      al = varying(b.x, 'vPa'),
      ht = varying(b.w, 'vPh'),
      n = texture(noise, u.mul(0.17).add(vec2(sd, sd.mul(1.7)))).x,
      n2 = texture(noise, u.mul(0.5).add(vec2(sd.mul(3), T.mul(0.02)))).y,
      r = length(u),
      puff = smoothstep(1, 0.15, r.add(n.sub(0.5).mul(0.9)).add(n2.sub(0.5).mul(0.25)))
    const amb = S.hor.mul(0.5).add(S.zen.mul(0.4)),
      top = u.y.mul(0.5).add(0.5).mul(n.mul(0.6).add(0.6)),
      smoke = vec3(0.85, 0.846, 0.82).mul(amb.mul(1.0).add(S.sunCol.mul(top.mul(0.17).add(0.03)))),
      spray = vec3(0.85, 0.9, 0.92).mul(amb.add(S.sunCol.mul(0.17)))
    m.colorNode = mix(smoke, spray, step(0.5, k)).add(
      mix(vec3(1, 0.066, 0.002), vec3(1, 0.83, 0.44), smoothstep(0.57, 0.09, r).mul(smoothstep(0.3, 1.2, ht)))
        .mul(ht)
        .mul(14)
        .mul(smoothstep(1, 0, r))
    )
    m.opacityNode = mix(puff, smoothstep(1, 0, r), step(1.5, k)).mul(al)
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    scene.add(this.mesh)
    // gulls
    const bg = new THREE.InstancedBufferGeometry(),
      q = [],
      w = (a, b, c) => q.push(...a, ...b, ...c)
    w([0.32, 0, 0], [-0.12, 0, 0.07], [-0.12, 0, -0.07])
    w([-0.12, 0, 0.06], [-0.36, 0, 0.08], [-0.12, 0, -0.06])
    w([-0.12, 0, -0.06], [-0.36, 0, 0.08], [-0.36, 0, -0.08])
    for (const s of [-1, 1]) {
      w([0.1, 0, s * 0.05], [-0.08, 0, s * 0.05], [0.12, 0, s * 0.36])
      w([-0.08, 0, s * 0.05], [-0.04, 0, s * 0.36], [0.12, 0, s * 0.36])
      w([0.12, 0, s * 0.36], [-0.04, 0, s * 0.36], [-0.12, 0, s * 0.8])
    }
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q), 3))
    this.nb = 14
    this.bA = new THREE.InstancedBufferAttribute(new Float32Array(this.nb * 4), 4)
    this.bB = new THREE.InstancedBufferAttribute(new Float32Array(this.nb * 4), 4)
    bg.setAttribute('gA', this.bA)
    bg.setAttribute('gB', this.bB)
    bg.instanceCount = this.nb
    const bm = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }),
      ga = attribute('gA', 'vec4'),
      gb = attribute('gB', 'vec4'),
      p = positionGeometry,
      az = abs(p.z),
      fl = sin(T.mul(9).mul(gb.z).add(gb.y)).mul(gb.x),
      y = az.mul(fl).mul(1.1).sub(az.mul(az).mul(0.35)),
      c = ga.w.cos(),
      s = ga.w.sin(),
      L = vec3(p.x, y, p.z).mul(1.5)
    bm.positionNode = ga.xyz.add(vec3(L.x.mul(c).add(L.z.mul(s)), L.y, L.z.mul(c).sub(L.x.mul(s))))
    const tip = smoothstep(0.55, 0.72, varying(az, 'vGz'))
    bm.colorNode = mix(vec3(0.78, 0.79, 0.8), vec3(0.05), tip).mul(S.hor.mul(0.6).add(S.sunCol.mul(0.16)))
    this.gulls = new THREE.Mesh(bg, bm)
    this.gulls.frustumCulled = false
    scene.add(this.gulls)
    this.G = Array.from({ length: this.nb }, (_, i) => ({
      r: 28 + Math.random() * 50,
      h: 16 + Math.random() * 42,
      w: (0.1 + Math.random() * 0.07) * (Math.random() < 0.3 ? -1 : 1),
      p: Math.random() * 7,
      x: -20 + Math.random() * 25,
      s: 0.8 + Math.random() * 0.5,
    }))
  }
  add(o) {
    if (this.P.length < MAX)
      this.P.push({ age: 0, seed: Math.random() * 9, k: 0, heat: 0, a: 1, g: 0, drag: 0.5, grow: 1, ...o })
  }
  muzzle(p, d, sv, wind) {
    // p muzzle, d direction (world), sv ship velocity
    // Short luminous jet, incandescent grains and the slower expanding powder cloud.
    for (let i = 0; i < 13; i++) {
      const spread = () => (Math.random() - 0.5) * 8
      this.add({
        p: p.clone().addScaledVector(d, 0.22),
        v: d
          .clone()
          .multiplyScalar(8 + Math.random() * 21)
          .add(sv)
          .add(new THREE.Vector3(spread(), spread() + 1, spread())),
        k: 2,
        heat: 3,
        a: 1,
        size: 0.06 + Math.random() * 0.09,
        grow: -0.028,
        g: 10,
        life: 0.23 + Math.random() * 0.49,
        drag: 2.7,
      })
    }
    for (let i = 0; i < 15; i++) {
      const f = Math.random(),
        v = d
          .clone()
          .multiplyScalar(4 + f * 30)
          .add(new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 2.4, (Math.random() - 0.5) * 5))
      this.add({
        p: p.clone().addScaledVector(d, 0.3 + f * 1.5),
        v: v.add(sv),
        wind,
        size: 0.5 + Math.random() * 0.7,
        grow: 0.74 + Math.random() * 0.65,
        life: 9 + Math.random() * 8,
        a: 0.72,
        drag: 2.3,
        rise: 0.26 + Math.random() * 0.56,
      })
    }
    for (let i = 0; i < 4; i++)
      this.add({
        p: p.clone().addScaledVector(d, 0.21 + i * 0.57),
        v: d.clone().multiplyScalar(9),
        wind,
        size: 1.06 - 0.16 * i,
        grow: 4,
        life: 0.19 - i * 0.014,
        a: 0.95,
        heat: 3.6 - i * 0.68,
        drag: 1,
      })
  }
  spray(p, v, size = 0.5, life = 1.3, a = 0.4) {
    this.add({ p, v, size, life, a, k: 1, g: 6.5, drag: 0.5, grow: 1.6, wind: null })
  }
  splash(p) {
    for (let i = 0; i < 16; i++) {
      const h = Math.random()
      this.spray(
        p.clone().add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5)),
        new THREE.Vector3((Math.random() - 0.5) * 2.6, 6 + h * 12, (Math.random() - 0.5) * 2.6),
        0.5 + Math.random() * 0.7,
        1.6 + h * 1.4,
        0.75
      )
    }
  }
  update(dt, cam, ship) {
    const P = this.P
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i]
      q.age += dt
      if (q.age > q.life) {
        P[i] = P[P.length - 1]
        P.pop()
        continue
      }
      const e = Math.exp(-q.drag * dt)
      if (q.wind) {
        q.v.x = q.wind.x + (q.v.x - q.wind.x) * e
        q.v.z = q.wind.z + (q.v.z - q.wind.z) * e
        q.v.y = (q.rise ?? 0) + (q.v.y - (q.rise ?? 0)) * e
      } else {
        q.v.x *= e
        q.v.z *= e
        q.v.y -= q.g * dt
      }
      q.p.addScaledVector(q.v, dt)
      q.size += q.grow * dt * (q.wind ? 1 / (1 + q.age * 0.35) : 1)
    }
    for (const q of P) q.d = q.p.distanceToSquared(cam)
    // The jet lights the freshly ejected cloud. Composite its short glow
    // last so an end-on view cannot hide it behind 15 overlapping puffs.
    P.sort((a, b) => Number(!!a.heat) - Number(!!b.heat) || b.d - a.d)
    P.forEach((q, i) => {
      const t = q.age / q.life
      this.A.setXYZW(i, q.p.x, q.p.y, q.p.z, q.size)
      this.B.setXYZW(
        i,
        q.a * (q.heat ? 1 : Math.min(1, q.age * 6)) * (1 - t) ** (q.heat ? 0.72 : 1.45),
        q.seed,
        q.k,
        q.heat * (1 - t)
      )
    })
    this.A.needsUpdate = this.B.needsUpdate = true
    this.g.instanceCount = P.length
    this.mesh.visible = P.length > 0
    this.G.forEach((b, i) => {
      b.p += b.w * dt
      const x = ship.x + b.x + Math.cos(b.p) * b.r,
        z = ship.z + Math.sin(b.p) * b.r
      this.bA.setXYZW(i, x, b.h + Math.sin(b.p * 2.3 + i) * 5, z, -b.p - (Math.PI / 2) * Math.sign(b.w))
      const f = Math.max(0, Math.sin(b.p * 3.1 + i * 2))
      this.bB.setXYZW(i, 0.12 + f * 0.75, i * 1.7, b.s, 0)
    })
    this.bA.needsUpdate = this.bB.needsUpdate = true
    this.gulls.visible = S.day.value > 0.35
  }
}
