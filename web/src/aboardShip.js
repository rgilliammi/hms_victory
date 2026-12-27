import { northAngle, compassFace } from './bearing.js'
import { compressedMaps } from './compressedMaps.js'
import * as T from 'three'
import { Voyage } from './voyage.js'
import { Walker, loadSolid } from './walk.js'
import { companionways } from './ladders.js'
import { surfaces, loadLighting } from './aboardLight.js'
import meshURL from './materials/walkship.bin?url'

export const deckNames = {
  HOLD: 'Hold',
  ORL: 'Orlop',
  LGD: 'Lower gun deck',
  MGD: 'Middle gun deck',
  UGD: 'Upper gun deck',
  QD: 'Quarterdeck',
  POOP: 'Poop deck',
}
const V = (...a) => new T.Vector3(...a),
  matrix = () => new T.Matrix4()
export const sheer = (x) => (x < 3 ? 1.6 * ((3 - x) / 31) ** 2 : 0.95 * ((x - 3) / 25) ** 2)
const ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const deckY = (x, h, z = 0) => h + sheer(x) * ss(-2, 1.2, h) + 0.16 * (1 - (z / 7.5) ** 2)
const wave = (x, z, t) =>
  0.27 * Math.sin(x * 0.117 + z * 0.091 - t * 1.21) +
  0.19 * Math.sin(x * 0.19 - z * 0.26 - t * 1.54) +
  0.13 * Math.cos(z * 0.51 + x * 0.34 - t * 2.21)

// Inflate into final attribute storage one buffer at a time. Never allocate
// a second copy of the entire ship while the GPU is uploading cells.
async function stream(url) {
  const res = await fetch(url)
  if (!res.ok) throw Error('Walking mesh unavailable')
  const reader = res.body.pipeThrough(new DecompressionStream('gzip')).getReader()
  let chunk = new Uint8Array(0),
    start = 0
  return async (Type, n) => {
    const target = new Type(n),
      bytes = new Uint8Array(target.buffer)
    for (let at = 0; at < bytes.length; ) {
      if (start === chunk.length) {
        const { value, done } = await reader.read()
        if (done) throw Error('Incomplete ship export')
        chunk = value
        start = 0
      }
      const k = Math.min(chunk.length - start, bytes.length - at)
      bytes.set(chunk.subarray(start, start + k), at)
      at += k
      start += k
    }
    return target
  }
}
function rig(scene, src, count, material) {
  const bins = new Map()
  for (let i = 0; i < count; i++) {
    const k = i * 13,
      level = Math.floor((src[k + 1] + src[k + 5]) / 8),
      tag = level > 3 ? 4 : level
    const bin = bins.get(tag) ?? []
    bins.set(tag, bin)
    for (let j = 0; j < 13; j++) bin.push(src[k + j])
  }
  const groups = []
  for (const [h, list] of bins) {
    const g = new T.InstancedBufferGeometry()
    const a = new T.InstancedInterleavedBuffer(new Float32Array(list), 13)
    g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [id, n, off] of [
      ['A', 4, 0],
      ['B', 4, 4],
      ['L', 4, 8],
      ['dye', 1, 12],
    ])
      g.setAttribute(id, new T.InterleavedBufferAttribute(a, n, off))
    g.instanceCount = list.length / 13
    const o = new T.Mesh(g, material)
    o.frustumCulled = false
    scene.add(o)
    groups.push({ o, h })
  }
  return groups
}
export async function fit(scene, progress, renderer) {
  const pool = compressedMaps(renderer, true)
  const bones = Array.from({ length: 16 }, matrix),
    sd = Array.from({ length: 80 }, () => new T.Vector4())
  const [read, J, bits, upper, breadth, lighting] = await Promise.all([
    stream(meshURL),
    fetch('ship/ship.json').then((r) => r.json()),
    loadSolid('ship/passages.vox'),
    loadSolid('ship/solid.vox'),
    fetch('ship/hull.bin')
      .then((r) => r.arrayBuffer())
      .then((b) => new Float32Array(b)),
    loadLighting(pool).finally(pool.close),
  ])
  const size = (await read(Uint32Array, 1))[0]
  const data = JSON.parse(new TextDecoder().decode(await read(Uint8Array, size)))
  await read(Uint8Array, (4 - (size % 4)) % 4)
  const light = surfaces(scene, J, bones, sd.slice(0, 64), lighting, breadth),
    cells = [],
    parts = {},
    node = {},
    sails = {},
    guns = [],
    lids = [],
    B = {},
    batteries = []
  for (const q of data.collision) bits[q >> 3] |= 1 << (q & 7)
  if (data.lights) {
    const pane = new T.BufferGeometry()
    pane.setAttribute('position', new T.Float32BufferAttribute(data.lights, 3))
    pane.computeVertexNormals()
    const glazing = new T.Mesh(
      pane,
      new T.ShaderMaterial({
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        forceSinglePass: true,
        uniforms: { day: light.uniforms.day },
        vertexShader: `varying vec3 point,face;
 void main(){point=position;face=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform float day;varying vec3 point,face;
 void main(){
 vec3 n=normalize(face+vec3(.0,.013*sin(42.*point.y+point.z),.009*cos(24.*point.z+point.x)));
 vec3 eye=normalize(cameraPosition-point);
 float r=.0426+.9574*pow(max(0.,1.-abs(dot(n,eye))),5.);
 float f=2.*r/(1.+r);
 float sky=smoothstep(-.09,.27,reflect(-eye,n).y);
 float ripple=.5+.5*sin(point.y*71.+point.z*8.+sin(point.z*27.));
 float sheen=1.-smoothstep(.0,.17,abs(reflect(-eye,n).y-.22+.035*ripple));
 vec3 colour=mix(vec3(.06,.145,.16),vec3(.49,.68,.78),sky)+vec3(.19,.21,.2)*sheen;
 gl_FragColor=vec4(colour*(.12+.88*day),.135+.72*f+.07*ripple+.08*sheen);
 #include <colorspace_fragment>
 }`,
      })
    )
    glazing.name = 'Walk lights'
    glazing.renderOrder = 1
    scene.add(glazing)
  }
  const walker = new Walker(bits, upper)
  J.bones.forEach((key, i) => (B[key] = i))
  for (const [key, s] of Object.entries(data.sails)) {
    const q = (sails[key] = {
      ...J.sails[key],
      ...s,
      name: key,
      centre: V(...s.centre),
      set: 1,
      want: 1,
      fill: 1,
      flut: 0,
    })
    if (s.axis) {
      q.axis = V(...s.axis)
      q.tackV = V(...s.tackV)
    }
    const [o, a, b, param] = sd.slice(4 * q.b)
    if (q.type === 'square') {
      o.set(...q.o, 1)
      a.set(...q.u, q.H)
      b.set(
        ...q.n,
        V(...q.foot)
          .sub(V(...q.o))
          .dot(V(...q.n))
      )
      param.w = q.hw
    } else {
      const t = V(...q.tack),
        axis =
          q.axis ??
          V(...q.clew)
            .sub(t)
            .setY(0)
            .normalize()
      const norm = q.axis
        ? axis
            .clone()
            .cross(V(...q.clew).sub(t))
            .normalize()
        : V(-axis.z, 0, axis.x)
      if (norm.z < 0) norm.negate()
      o.set(...q.tack, q.axis ? 2 : 3)
      a.set(...axis.toArray(), t.distanceTo(V(...(q.head ?? q.clew))))
      b.set(...norm.toArray(), 0)
    }
  }
  // The simulation uses five vectors per sail. The portable shader only needs
  // four. Keep the layouts independent to avoid aliases between adjacent sails.
  const simSD = Array.from({ length: 80 }, () => new T.Vector4())
  for (const g of data.guns)
    guns.push({ ...g, rec: 0, i: 0, live: matrix(), base: { ...g.base, deckY }, ms: [] })
  walker.guns = guns
  if (data.compact !== undefined && data.compact !== 1) throw Error('Unknown ship encoding')
  let index = 0
  for (const [id, n, len, reduced] of data.parts) {
    if (n % 2) await read(Uint8Array, 2)
    const g = new T.BufferGeometry()
    for (const [name, Type, k, norm] of [
      ['position', Int16Array, 3, false],
      ['grain', Int8Array, 4, false],
      ['paint', Uint8Array, 4, true],
      ['surf', Uint8Array, 4, true],
    ]) {
      g.setAttribute(name, new T.BufferAttribute(await read(Type, n * k), k, norm))
    }
    const Index = data.compact && n <= 65535 ? Uint16Array : Uint32Array
    const full = new T.BufferAttribute(await read(Index, len), 1)
    const low = reduced ? new T.BufferAttribute(await read(Index, reduced), 1) : full
    if (Index === Uint16Array && (len + reduced) % 2) await read(Uint8Array, 2)
    g.setIndex(full)
    g.computeBoundingBox()
    const box = g.boundingBox
    box.min.divideScalar(450)
    box.max.divideScalar(450)
    g.boundingSphere = box.getBoundingSphere(new T.Sphere())
    const [type, key, shift] = id.split('/')
    const mat = light.material(id, type === 'sail' ? sails[key] : key)
    let mesh
    if (type === 'gun' || type === 'lid') {
      const list =
        type === 'gun'
          ? guns.filter((x) => x.k === key && x.shift === Number(shift))
          : data.lids.filter((x) => x.id === id)
      mesh = new T.InstancedMesh(g, mat, list.length)
      mesh.frustumCulled = false
      if (type === 'gun') batteries.push({ mesh, list })
      else list.forEach((l, i) => lids.push({ ...l, im: mesh, m: matrix().fromArray(l.m), i }))
    } else {
      mesh = new T.Mesh(g, mat)
      if (type === 'pivot') {
        const pos =
          key === 'wheel'
            ? J.wheel
            : key === 'bell'
              ? J.bell
              : key === 'rudder'
                ? J.rudder[0]
                : [J.capstans[key === 'capMain' ? 'main' : 'fore'], 0, 0]
        const pivot = (parts[key] = new T.Group())
        pivot.position.fromArray(pos)
        mesh.position.copy(pivot.position).negate()
        pivot.add(mesh)
        scene.add(pivot)
      } else if (type === 'yard') node['Spar_' + key] = mesh
      else if (type === 'sail') {
        sails[key].mesh = mesh
        mesh.matrixAutoUpdate = false
        mesh.matrix = bones[sails[key].b]
        mesh.frustumCulled = false
      } else if (type === 'flag') {
        mesh.frustumCulled = false
        if (key === 'ensign') {
          mesh.matrixAutoUpdate = false
          mesh.matrix = bones[B.driver]
        }
      }
    }
    mesh.name = id
    if (type !== 'pivot') scene.add(mesh)
    cells.push({ mesh, type, level: Number(key), box, full, low })
    if (++index % 12 === 0) progress(15 + (75 * index) / data.parts.length)
  }
  const ropes = rig(scene, await read(Float32Array, data.ropes * 13), data.ropes, light.rope)
  parts.rudderAxis = V(...J.rudder[1])
    .sub(V(...J.rudder[0]))
    .normalize()
  const ship = { root: new T.Group(), J, sails, guns, lids, parts, node, B, tackle() {} }
  const sim = new Voyage(ship, wave, bones, simSD)
  const face = new T.CanvasTexture(compassFace())
  face.colorSpace = T.SRGBColorSpace
  const cardMat = new T.MeshBasicMaterial({ map: face })
  const cards = [
    [-25.862, 9.737, -0.312, 0.092],
    [-13.1, 9.343, -0.55, 0.136],
    [-13.1, 9.343, 0.55, 0.136],
  ].map(([x, y, z, r]) => {
    const card = new T.Mesh(new T.CircleGeometry(r, 48).rotateX(-Math.PI / 2), cardMat)
    card.name = 'Compass card'
    card.position.set(x, y, z)
    scene.add(card)
    return card
  })
  sim.pose(0)
  const stairs = companionways(walker, J, deckY)
  const levels = Object.keys(deckNames)
  function levelAt(p) {
    for (let i = 6; i > 0; i--) {
      const d = levels[i]
      if ((d === 'POOP' && p.x > -16.3) || (d === 'QD' && p.x > 1 && p.x < 11 && Math.abs(p.z) < 4)) continue
      if (p.y >= deckY(p.x, J.decks[d], p.z) - 0.59) return i
    }
    return 0
  }
  function beam(x, d) {
    const i = Math.round(((x + 33) * 255) / 64),
      j = Math.round(((deckY(x, J.decks[d]) + 0.6 + 8) * 63) / 20)
    return breadth[j * 256 + i]
  }
  // The battery uses one draw per pattern. Cull each moving carriage before
  // packing the instance buffer. Headsets keep the union of all eye frusta.
  const frusta = [],
    clip = new T.Matrix4(),
    world = new T.Matrix4(),
    bounds = new T.Box3()
  function update(dt, eye, quality, day, yaw, pitch, vr, camera, eyes) {
    const n = Math.max(1, Math.ceil(dt / 0.034))
    for (let i = 0; i < n; i++) sim.step(dt / n)
    sim.pose(dt)
    for (const card of cards) card.rotation.y = northAngle(sim.yaw)
    cardMat.color.setScalar(0.18 + 0.66 * Number(day))

    for (const s of Object.values(sails)) {
      const p = sd[4 * s.b + 3],
        v = simSD[5 * s.b + 3]
      p.set(v.x, v.y, v.z, p.w)
      s.mesh.matrixWorldNeedsUpdate = true
    }
    const deck = levelAt(walker.p),
      top = deck >= 5 || (deck === 4 && ((eye.x > 0 && eye.x < 12) || (eye.y > 7.51 && eye.x > -12)))

    const radius = [2.5, 6, 12][quality]
    const opening = stairs.links.some(
      ({ a, b }) =>
        Math.min((a.x - eye.x) ** 2 + (a.z - eye.z) ** 2, (b.x - eye.x) ** 2 + (b.z - eye.z) ** 2) < 6.25
    )
    const forward = V(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch))
    // Only reject guns entirely behind both eyes. Keep a broad buffer for
    // asymmetric headset projections, recoil and peripheral vision.
    const delta = V()
    for (const { type, mesh, box, full, low, level } of cells) {
      if (type === 'cell') {
        const dist = box.distanceToPoint(eye)
        mesh.visible =
          dist < 3.25 ||
          level === deck ||
          (Math.abs(level - deck) === 1 && dist < [5, 8, 12][quality]) ||
          (top && level >= 5)
        // Long pieces like keel timbers can enlarge the bounds of a bin.
        // Use its authored station for the detail decision, never to reject it.
        const station = Number(mesh.name.split('/')[2]) * 11 - 26.5
        const range = Math.max(dist, Math.abs(eye.x - station) - 5.5)
        const other = level !== deck && !(top && level >= 5)
        const simplify = range > radius || (other && !opening && quality < 2) || (quality === 0 && other)
        mesh.geometry.index = simplify ? low : full
      } else if (type === 'plank')
        mesh.visible = Math.abs(level - deck) <= 1 || (top && level >= 4) || (deck < 3 && level === deck + 2)
      else if (['yard', 'sail', 'flag'].includes(type)) {
        mesh.visible = top
        if (type === 'flag') mesh.matrixWorldNeedsUpdate = true
      }
    }
    for (const { o, h } of ropes) o.visible = top ? h >= 0 : Math.abs(eye.y - (h + 0.5) * 4) < 5
    const views = vr ? eyes : camera ? [camera] : null
    if (views?.length) {
      camera.updateWorldMatrix(true, false)
      for (let i = 0; i < views.length; i++) {
        const v = views[i],
          f = (frusta[i] ??= new T.Frustum())
        // XR view matrices are in the tracking reference space at frame start.
        if (vr) world.multiplyMatrices(camera.parent.matrixWorld, v.matrix)
        else world.copy(v.matrixWorld)
        f.setFromProjectionMatrix(clip.multiplyMatrices(v.projectionMatrix, world.invert()))
      }
    }
    for (const { mesh, list } of batteries) {
      let count = 0
      for (const g of list) {
        delta.setFromMatrixPosition(g.live).sub(eye)
        const distance = delta.length()
        if (Math.abs(delta.y) > (top ? 2.2 : 1.63) && distance > 3.55) continue
        if (views?.length) {
          bounds
            .copy(mesh.geometry.boundingBox)
            .applyMatrix4(g.live)
            .expandByScalar(vr ? 0.18 : 0.04)
          let seen = false
          for (let i = 0; i < views.length && !seen; i++) seen = frusta[i].intersectsBox(bounds)
          if (!seen) continue
        } else if (delta.dot(forward) < -3.65 - (vr ? 0.42 : 0.08) * distance) continue
        mesh.setMatrixAt(count++, g.live)
      }
      mesh.count = count
      mesh.visible = count !== 0
      mesh.instanceMatrix.needsUpdate = true
    }
    light.update(sim, eye, day, dt)
    if (deck < 2) light.sea.visible = false
  }
  return { surfaceStats: pool.stats, ship, sim, walker, stairs, levelAt, levels, beam, update, light }
}
