import { impactSpray, movePacket } from './sprayMotion.js'
import { makePowder } from './powder.js'
import { textureContext } from './texels.js'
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
  cameraWorldMatrix,
  cameraViewMatrix,
  cameraProjectionMatrix,
  positionGeometry,
  sin,
  abs,
  varying,
  step,
} from 'three/tsl'
import { S, rigSun } from './sky.js'
import { oceanInside, W } from './ocean.js'
import { T } from './ship.js'
// Mipmapped groups of fine beads travel as a single sorted particle.
// A local seed keeps this texture independent of the simulation RNG.
function sprayMask() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = textureContext(c)
  let seed = 1347
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  ctx.fillStyle = 'white'
  for (let i = 0; i < 14; i++) {
    const angle = rand() * Math.PI * 2,
      radius = rand() ** 0.72 * 58
    const r = 0.91 + rand() ** 3 * 1.89
    ctx.beginPath()
    ctx.ellipse(
      64 + radius * Math.cos(angle),
      64 + radius * Math.sin(angle),
      r,
      r * 1.28,
      angle,
      0,
      Math.PI * 2
    )
    ctx.fill()
  }
  return new THREE.CanvasTexture(c)
}
const MAX = 2600
export class Fx {
  constructor(scene, noise, rafts) {
    this.rafts = rafts
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
    )
    g.setIndex([0, 1, 2, 0, 2, 3])
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.velocity = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(
      THREE.DynamicDrawUsage
    )
    g.setAttribute('sprayVelocity', this.velocity)
    g.setAttribute('pA', this.A)
    g.setAttribute('pB', this.B)
    g.instanceCount = 0
    this.g = g
    this.P = []
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }),
      a = attribute('pA', 'vec4'),
      b = attribute('pB', 'vec4'),
      v = cameraViewMatrix.mul(vec4(a.xyz, 1))
    const angle = b.y.mul(step(2.5, b.z)),
      cs = sin(angle.add(Math.PI / 2)),
      sn = sin(angle)
    const xy = positionGeometry.xy
    const offset = xy.mul(cs).add(vec2(xy.y.negate(), xy.x).mul(sn))
    // Project the moving spray fan into the current eye. A zero velocity
    // leaves powder smoke and gun flashes unchanged.
    const velocity = cameraViewMatrix.mul(vec4(attribute('sprayVelocity', 'vec3'), 0)).xy
    const speed = length(velocity)
    const axis = velocity.div(speed.max(0.001))
    // The cross axis and the travel axis must retain front-face winding.
    const across = vec2(axis.y, axis.x.negate())
    const fan = axis
      .mul(xy.y.mul(speed.mul(0.13).min(0.74).add(0.96)))
      .add(across.mul(xy.x.mul(b.y.mul(0.037).add(0.29)).add(xy.y.mul(sin(b.y)).mul(0.21))))
    const bill = vec4(v.xy.add(mix(offset, fan, step(0.04, speed)).mul(a.w)), v.z, 1)
    m.vertexNode = cameraProjectionMatrix.mul(bill)
    const local = varying(W.shipInv.mul(cameraWorldMatrix.mul(bill)).xyz, 'vDropLocal')
    m.maskNode = varying(b.z, 'vPk').equal(1).or(varying(b.z, 'vPk').equal(3)).and(oceanInside(local)).not()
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
      smoke = vec3(0.85, 0.846, 0.82).mul(amb.mul(1.0).add(rigSun.mul(top.mul(0.17).add(0.03)))),
      spray = vec3(0.85, 0.9, 0.92).mul(amb.add(rigSun.mul(0.17).add(S.lightning.mul(0.16))))
    m.colorNode = mix(smoke, spray.mul(step(2.5, k).mul(0.43).add(1)), step(0.5, k)).add(
      mix(vec3(1, 0.066, 0.002), vec3(1, 0.83, 0.44), smoothstep(0.57, 0.09, r).mul(smoothstep(0.3, 1.2, ht)))
        .mul(ht)
        .mul(14)
        .mul(smoothstep(1, 0, r))
    )
    // Thin root, torn leading edge. Keep the envelope inside the quad.
    const throat = u.x.add(n.sub(0.5).mul(0.54)).abs()
    const sheet = smoothstep(u.y.mul(0.24).add(0.72), 0.03, throat)
      .mul(smoothstep(1, 0.24, abs(u.y)))
      .mul(smoothstep(1, 0.8, abs(u.x)))
    const spindrift = sheet.mul(smoothstep(0.36, 0.72, n2.mul(0.69).add(n.mul(0.31))))
    const beads = texture(sprayMask(), u.mul(0.5).add(0.5)).a
    const cloud = mix(puff, spindrift, step(0.5, k))
    const sparks = mix(smoothstep(1, 0, r), beads, step(2.5, k))
    m.opacityNode = mix(cloud, sparks, step(1.5, k)).mul(al)
    m.name = 'Spray and sparks'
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
    // A paused first frame can put world zero inside the ship. Don't draw
    // the flock until the first update has placed each bird over the sea.
    bg.instanceCount = 0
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
    this.gulls.name = 'Gulls'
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
  // Isolate compilation from the first breaking wave and recoil. Prepare
  // the sprites alongside the two smoke shells, against the same target
  // and MRT layout. No new smoke, depth copy or draw at idle.
  async primeBattery(renderer, pass) {
    if (this.powder || this.prepared) return
    const cloud = (this.prepared = makePowder(this.rafts))
    const sprites = new THREE.Mesh(this.g, this.mesh.material)
    sprites.frustumCulled = false
    const effects = [sprites, cloud, cloud.marks]
    const group = new THREE.Group()
    group.add(...effects)
    const previous = renderer.getRenderTarget(),
      mrt = renderer.getMRT()
    let pending
    try {
      for (const mesh of effects) mesh.visible = true
      renderer.setRenderTarget(pass.renderTarget)
      renderer.setMRT(pass.getMRT())
      pending = renderer.compileAsync(group, pass.camera, pass.scene)
    } finally {
      for (const mesh of effects) mesh.visible = false
      renderer.setRenderTarget(previous)
      renderer.setMRT(mrt)
      group.remove(...effects)
    }
    await pending
    performance.mark('victory:powderReady')
  }
  muzzle(p, d, sv, wind, vent) {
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
    if (!this.powder) {
      this.powder = this.prepared ?? makePowder(this.rafts)
      this.prepared = null
      this.mesh.add(this.powder, this.powder.marks)
    }
    this.powder.shot(p, d, sv, wind, vent)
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
  spray(p, v, size = 0.5, life = 1.3, a = 0.4, breeze = null) {
    this.add({
      p,
      v,
      size,
      life,
      a,
      k: 1,
      g: breeze ? 9.81 : 6.5,
      drag: 0.5,
      grow: breeze ? 0.56 : 1.6,
      wind: null,
      breeze,
    })
  }
  // Small packets separate ballistically. Use the existing instance pool
  // and leave room for gun smoke even under sustained breaking waves.
  droplets(p, v, breeze, force) {
    if (this.P.length > MAX * 0.42) return
    for (let i = 0; i < 2; i++) {
      const vel = v.clone()
      vel.x += (Math.random() - 0.5) * 1.6
      vel.z += (Math.random() - 0.5) * 1.6
      vel.y *= 0.78 + 0.57 * Math.random()
      this.add({
        p: p.clone(),
        v: vel,
        size: 0.094 + Math.random() * 0.107,
        life: Math.min(0.99, 0.22 + vel.y * 0.18),
        a: 0.68,
        k: 3,
        g: 9.81,
        drag: 0.34,
        grow: 0.16 + force * 0.043,
        breeze,
      })
    }
    if (force > 0.44)
      this.add({
        p: p.clone(),
        v: v.clone().multiplyScalar(0.73),
        size: 0.155,
        life: 0.63 + force * 0.12,
        a: 0.075 + force * 0.037,
        k: 1,
        g: 4,
        drag: 1.1,
        grow: 0.68 + force * 0.27,
        breeze,
      })
  }
  splash(p, d, breeze) {
    this.powder?.marks.strike(p, d)
    impactSpray(p, d, breeze, (q) => this.add(q))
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
      movePacket(q, dt)
    }
    for (const q of P) q.d = q.p.distanceToSquared(cam)
    // The jet lights the freshly ejected cloud. Composite its short glow
    // last so the jet remains visible head-on.
    P.sort((a, b) => Number(!!a.heat) - Number(!!b.heat) || b.d - a.d)
    P.forEach((q, i) => {
      const t = q.age / q.life
      if (q.breeze) this.velocity.setXYZ(i, q.v.x, q.v.y, q.v.z)
      else this.velocity.setXYZ(i, 0, 0, 0)
      this.A.setXYZW(i, q.p.x, q.p.y, q.p.z, q.size)
      this.B.setXYZW(
        i,
        q.a *
          (q.k === 3
            ? Math.min(1, t * 11) * (1 - t) ** 0.76
            : (q.heat ? 1 : Math.min(1, q.age * (q.breeze ? 14 : 6))) * (1 - t) ** (q.heat ? 0.72 : 1.45)),
        q.seed,
        q.k,
        q.heat * (1 - t)
      )
    })
    if (P.length)
      for (const channel of [this.A, this.B, this.velocity]) {
        channel.clearUpdateRanges()
        channel.addUpdateRange(0, P.length * channel.itemSize)
        channel.needsUpdate = true
      }
    this.g.instanceCount = P.length
    const smoke = this.powder?.advance(dt)
    this.mesh.visible = P.length > 0 || !!smoke
    this.G.forEach((b, i) => {
      b.p += b.w * dt
      const x = ship.x + b.x + Math.cos(b.p) * b.r,
        z = ship.z + Math.sin(b.p) * b.r
      this.bA.setXYZW(i, x, b.h + Math.sin(b.p * 2.3 + i) * 5, z, -b.p - (Math.PI / 2) * Math.sign(b.w))
      const f = Math.max(0, Math.sin(b.p * 3.1 + i * 2))
      this.bB.setXYZW(i, 0.12 + f * 0.75, i * 1.7, b.s, 0)
    })
    this.bA.needsUpdate = this.bB.needsUpdate = true
    this.gulls.geometry.instanceCount = this.nb
  }
}
