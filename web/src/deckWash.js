// One small texture records the wet fronts on the existing deck geometry.
// Two rows per deck separate port and starboard. No plane spans a hatch.
import * as THREE from 'three/webgpu'
import { texture, vec2, vec3, mix, smoothstep, abs, step, sin, uv, uniform, If, Fn } from 'three/tsl'
import { BatteryWater } from './batteryWater.js'
const samples = 128
const pixels = new Uint8Array(samples * 6 * 4)
const map = new THREE.DataTexture(pixels, samples, 6)
map.magFilter = map.minFilter = THREE.LinearFilter
map.needsUpdate = true
const active = uniform(0)
export const deckWash = Fn(([p, level, t, grain]) => {
  const wash = vec3(0).toVar()
  If(active.greaterThan(0).and(level.greaterThan(0)).and(level.lessThan(5.6)), () => {
    const tier = step(1.8, level).add(step(4, level))
    const base = mix(0.62, mix(2.9, 5.1, step(4, level)), step(1.8, level))
    const row = tier.mul(2).add(step(0, p.z))
    const uv = vec2(p.x.add(32).div(64), row.add(0.5).div(6))
    const a = texture(map, uv).level(0)
    const ripple = sin(abs(p.z).mul(18).add(t.mul(6.2)).add(grain.mul(5)))
      .mul(0.5)
      .add(0.5)
    const front = abs(p.z).sub(a.a.mul(9)).add(grain.sub(0.5).mul(0.75)).add(ripple.mul(0.11))
    const mask = smoothstep(0.36, 0.19, abs(level.sub(base))).mul(smoothstep(-0.22, 0.14, front))
    wash.assign(vec3(a.r, a.g, a.b.mul(ripple)).mul(mask))
  })
  return wash
})
export function floodSystem(ship, floor, lace, day) {
  const water = new BatteryWater({ decks: ship.J.decks, lids: ship.openings }, floor)
  const verts = [],
    indices = [],
    coords = [],
    colors = []
  // Two broken sheets either side of each gun. Keep their roots in the
  // opening and carry their lower edge to the local cambered planking.
  const rows = 10,
    columns = 6
  for (const port of water.ports) {
    port.landing = floor(port.x, ship.J.decks[['LGD', 'MGD', 'UGD'][port.tier]], port.z - port.side * 1.7)
    for (let panel = 0; panel < 2; panel++) {
      const start = verts.length / 3
      for (let j = 0; j <= rows; j++)
        for (let k = 0; k <= columns; k++) {
          verts.push(0, 0, 0)
          colors.push(0, 0, 0, 0)
          coords.push(k / columns, j / rows)
          const i = start + j * (columns + 1) + k
          if (j < rows && k < columns)
            indices.push(i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1)
        }
    }
  }
  const geo = new THREE.BufferGeometry()
  const position = new THREE.Float32BufferAttribute(verts, 3).setUsage(THREE.DynamicDrawUsage)
  const color = new THREE.Float32BufferAttribute(colors, 4).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position', position)
  geo.setAttribute('color', color)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2))
  geo.setIndex(indices)
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    vertexColors: true,
    side: THREE.DoubleSide,
  })
  // Two advected foam scales tear holes in the sheet. Use the same
  // entrained-air pattern as the exterior lip, with darker clear channels.
  const clock = uniform(0)
  const phase = uv().y.sub(clock.mul(1.6))
  const fine = texture(lace, vec2(uv().x.mul(0.43), phase.mul(0.65))).r
  const eddy = texture(lace, vec2(uv().x.mul(0.16), uv().y.mul(0.23).sub(clock.mul(0.57)))).r
  const air = smoothstep(0.14, 0.75, fine.mul(0.6).add(eddy.mul(0.56)))
  material.opacityNode = air.mul(0.68).add(0.19)
  material.colorNode = mix(vec3(0.14, 0.36, 0.41), vec3(1.2, 1.27, 1.29), air).mul(day.mul(0.89).add(0.11))
  material.forceSinglePass = true
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = 'Gunport wash'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 4
  ship.root.add(mesh)
  const at = new THREE.Vector3()
  let dirty = false
  function update(dt, sim, height, camera, hidden) {
    clock.value = sim.t
    const changed = water.step(dt, sim, height)
    if (changed && (dirty || water.onDeck > 1e-6)) {
      pixels.fill(0)
      dirty = false
      for (const a of water.ports) {
        if (a.wet < 0.004 && a.volume < 0.0001) continue
        dirty = true
        const reach = Math.min(7.8, 1.3 + Math.sqrt(a.volume) * 2.6)
        const row = a.tier * 2 + (a.side > 0 ? 1 : 0)
        const radius = Math.min(2.7, 1.35 + a.volume)
        for (let i = Math.floor((a.x - radius + 32) * 2); i < samples && i < (a.x + radius + 32) * 2; i++) {
          const u = Math.abs((i + 0.5) * 0.5 - 32 - a.x) / radius
          const k = (row * samples + i) * 4
          const w = Math.max(0, 1 - u * u)
          pixels[k] = Math.max(pixels[k], Math.round(255 * a.wet * w))
          pixels[k + 1] = Math.max(pixels[k + 1], Math.round(255 * Math.min(1, a.volume * 2.3) * w))
          pixels[k + 2] = Math.max(pixels[k + 2], Math.round(255 * Math.min(1, a.froth * 1.6) * w))
          const edge = Math.round((255 * Math.max(0.01, Math.abs(a.z) - reach * w - 0.4)) / 9)
          pixels[k + 3] = Math.min(pixels[k + 3] || 255, edge)
        }
      }
      active.value = dirty ? 1 : 0
      map.needsUpdate = true
    }
    mesh.visible = false
    if (hidden || camera.distanceToSquared(ship.root.position) > 3600) return
    if (!dirty) return
    let drawn = 0
    for (const a of water.ports) {
      if (a.flow < 0.002) continue
      at.set(a.x, a.sill, a.z).applyMatrix4(ship.root.matrixWorld)
      if (at.distanceToSquared(camera) > 625) continue
      const strength = Math.min(1, Math.sqrt(a.flow))
      const reach = 0.78 + strength * 1.02
      const drop = a.sill - a.landing
      const seed = sim.t * 8 + a.x
      let i = drawn++ * 2 * (rows + 1) * (columns + 1)
      for (const side of [-1, 1])
        for (let j = 0; j <= rows; j++) {
          const t = j / rows
          for (let k = 0; k <= columns; k++) {
            const u = k / columns
            const churn = Math.sin(seed - t * 12 + u * 4) * 0.5 + 0.5 * Math.sin(2.67 * seed - t * 21 - u * 7)
            const width = 0.15 + strength * 0.17 + t * t * 0.46
            const x = a.x + side * (0.155 + u * width + 0.16 * t * t + 0.065 * churn * t)
            const z = a.z - a.side * (0.01 + t * reach + 0.18 * churn * t * t)
            const y =
              a.sill +
              (0.035 + strength * 0.16) * (1 - t) +
              Math.sin(Math.PI * t) * churn * 0.078 -
              drop * t * t -
              0.03 * t
            position.setXYZ(i, x, y, z)
            const foam = Math.min(1, 0.45 + 0.29 * churn + 0.32 * t)
            const alpha =
              Math.max(0, 0.69 + 0.48 * churn) * Math.min(1, 4 * strength) * Math.sin(Math.PI * u) ** 0.45
            color.setXYZW(
              i++,
              0.028 + foam * 0.34,
              0.079 + foam * 0.36,
              0.094 + foam * 0.39,
              alpha * Math.min(1, (1 - t) * 6)
            )
          }
        }
    }
    if (drawn) {
      mesh.visible = true
      geo.setDrawRange(0, drawn * rows * columns * 12)
      const n = drawn * 2 * (rows + 1) * (columns + 1)
      for (const attr of [position, color]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, n * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
  return { water, update }
}
