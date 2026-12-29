import { binnacleX, bowlY } from './helmLayout.js'
import { carriageShade, gunFittings } from './gunBay.js'
import { bindTackle, drawTackle, looseFall } from './gunLines.js'
import { northAngle, compassFace } from './bearing.js'
import { compressedMaps } from './compressedMaps.js'
import { blockFrames, blockShell } from './blockFrames.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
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
function movingBlocks(scene, blocks, material) {
  const g = blockShell()
  const { n, a, q, c } = blockFrames(blocks)
  g.setAttribute('bP', new T.InstancedBufferAttribute(a, 4))
  g.setAttribute('bQ', new T.InstancedBufferAttribute(q, 4))
  g.setAttribute('bC', new T.InstancedBufferAttribute(c, 1))
  g.instanceCount = n
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Rigging blocks'
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

function rig(scene, src, count, material, guns) {
  const start = bindTackle(guns, src)
  const slots = []
  const buffers = new Map()
  const bins = new Map()
  for (let i = 0; i < count; i++) {
    const k = i * 13,
      level = Math.floor((src[k + 1] + src[k + 5]) / 8),
      tag = level > 3 ? 4 : level
    const bin = bins.get(tag) ?? []
    bins.set(tag, bin)
    if (i >= start) slots.push([tag, bin.length])
    for (let j = 0; j < 13; j++) bin.push(src[k + j])
  }
  // A negative runtime dye encodes the natural hemp run without a new vertex stream.
  looseFall(guns, (a, b, run) =>
    bins.get(0).push(a.x, a.y, a.z, 0.012, b.x, b.y, b.z, 0, 0, 1, 0, 0, -4 - run)
  )
  const groups = []
  for (const [h, list] of bins) {
    const g = new T.InstancedBufferGeometry()
    const a = new T.InstancedInterleavedBuffer(new Float32Array(list), 13)
    buffers.set(h, a)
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
  const writer = (offset) => ({
    setXYZ(i, x, y, z) {
      const [tag, index] = slots[i - start],
        a = buffers.get(tag).array
      a[index + offset] = x
      a[index + offset + 1] = y
      a[index + offset + 2] = z
    },
  })
  const first = writer(0),
    last = writer(4)
  const ranges = new Map()
  for (const [tag, index] of slots) if (!ranges.has(tag)) ranges.set(tag, index)
  return {
    ropes: groups,
    tackle() {
      drawTackle(guns, first, last, (i, run) => {
        const [tag, index] = slots[i - start]
        buffers.get(tag).array[index + 12] = -4 - run
      })
      for (const [tag, index] of ranges) {
        const a = buffers.get(tag)
        a.clearUpdateRanges()
        a.addUpdateRange(index, a.array.length - index)
        a.needsUpdate = true
      }
    },
  }
}
// Retain print detail without loading desktop scans or quantising paper
// into the desk. Only request a small preview on approach to its cabin.
const printUrls = import.meta.glob('./materials/folios/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})
function cabinDetails(scene, data, day) {
  const objects = [],
    papers = new Map(),
    loader = new T.TextureLoader()
  function attach(mesh) {
    const g = mesh.geometry
    g.computeBoundingSphere()
    g.computeBoundingBox()
    objects.push(mesh)
    scene.add(mesh)
  }
  for (const [key, w, h, grid] of data.prints ?? []) {
    const g = new T.PlaneGeometry(1, 1, w, h)
    const p = g.attributes.position
    for (let j = 0; j < p.array.length; j++) p.array[j] = grid[j] * 0.0001
    g.computeVertexNormals()
    if (!papers.has(key)) {
      const m = new T.MeshBasicMaterial({
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
      m.userData.print = key
      papers.set(key, m)
    }
    const page = new T.Mesh(g, papers.get(key))
    page.name = 'Printed sheet'
    attach(page)
  }
  // Combine glass by room. Never draw a floating cork when the full
  // refractive desktop pass is absent. The solid fill is in the hull cells.
  const rooms = new Map()
  for (const { x, y, z, r, h, tint, profile, type } of data.vessels ?? []) {
    const zone = Math.floor(y / 2) + '/' + Math.floor(x / 5)
    if (!rooms.has(zone)) rooms.set(zone, [])
    const path = profile.map(([a, b]) => new T.Vector2(a * r, b * h))
    if (type === 'decanter')
      path.push(new T.Vector2(0.011, h + 0.011), new T.Vector2(0.023, h + 0.026), new T.Vector2(0, h + 0.045))
    const g = new T.LatheGeometry(path, 18).translate(x, y, z)
    const col = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let j = 0; j < col.count; j++) col.setXYZ(j, ...tint)
    g.setAttribute('color', col)
    rooms.get(zone).push(g)
  }
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    uniforms: { day },
    vertexShader: `varying vec3 tint,N,V;
 void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 tint=color; N=normalMatrix*normal; V=-p.xyz;
 gl_Position=projectionMatrix*p;
 }`,
    fragmentShader: `uniform float day; varying vec3 tint,N,V;
 void main(){
 vec3 n=normalize(N),eye=normalize(V);
 float edge=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
 vec3 r=reflect(-eye,n);
 float glint=pow(max(0.,1.-abs(abs(r.x)-.47)),25.)*smoothstep(-.75,.15,r.y);
 glint+=.55*pow(max(0.,1.-abs(r.x+.82)),28.);
 vec3 c=tint*(.135+.26*day)+vec3(.29,.32,.36)*edge+vec3(.84,.76,.6)*glint;
 gl_FragColor=vec4(c,clamp(.255+.50*edge+.51*glint,0.,.94));
 #include <colorspace_fragment>
 }`,
  })
  for (const geos of rooms.values()) {
    const mesh = new T.Mesh(mergeGeometries(geos), glass)
    mesh.name = 'Vessel glass'
    mesh.renderOrder = 2
    attach(mesh)
  }
  return (eye, brightness) => {
    for (const mesh of objects) {
      const sphere = mesh.geometry.boundingSphere
      // Adjacent cabins stack within a few metres of the eye. Test the
      // vertical extent separately so hidden floors never request a scan.
      const box = mesh.geometry.boundingBox
      mesh.visible = eye.y < box.max.y + 1.95 && eye.y > box.min.y - 1.32 && sphere.distanceToPoint(eye) < 10
      if (!mesh.visible || mesh.material === glass) continue
      const m = mesh.material
      if (!m.map) {
        m.map = loader.load(printUrls['./materials/folios/' + m.userData.print + '.webp'])
        m.map.colorSpace = T.SRGBColorSpace
        m.map.anisotropy = 4
        m.needsUpdate = true
      }
      m.color.setScalar(0.17 + 0.42 * brightness)
    }
  }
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
  if (data.workingSpaces) J.lamps = data.workingSpaces.lamps
  const wheel = data.workingSpaces?.wheel
  if (wheel) J.wheel = wheel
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
    pane.setAttribute(
      'position',
      new T.Float32BufferAttribute(data.lights.concat(data.workingSpaces?.sash ?? []), 3)
    )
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
  const detail = cabinDetails(scene, data, light.uniforms.day)
  const walker = new Walker(bits, upper, !!data.workingSpaces, !!data.workingSpaces?.roundhouses, !!wheel)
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
  const contacts = carriageShade(T, scene, guns)
  const fittings = new T.InstancedMesh(gunFittings(T), light.material('gun/detail'), guns.length)
  fittings.frustumCulled = false
  fittings.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(fittings)
  batteries.push({ mesh: fittings, list: guns.filter((g) => g.k === 'gun') })
  const blocks = movingBlocks(scene, data.blocks ?? J.blocks, light.block)
  const { ropes, tackle } = rig(
    scene,
    await read(Float32Array, data.ropes * 13),
    data.ropes,
    light.rope,
    guns
  )
  parts.rudderAxis = V(...J.rudder[1])
    .sub(V(...J.rudder[0]))
    .normalize()
  const ship = { root: new T.Group(), J, sails, guns, lids, parts, node, B, tackle, blocks, ropes }
  const sim = new Voyage(ship, wave, bones, simSD)
  const face = new T.CanvasTexture(compassFace())
  face.colorSpace = T.SRGBColorSpace
  const cardMat = new T.MeshBasicMaterial({ map: face })
  const [cx, cy] = wheel ? [binnacleX, bowlY + 0.116] : [-13.1, 9.343]
  const cards = [
    [-25.862, 9.737, -0.312, 0.092],
    [cx, cy, -0.55, 0.136],
    [cx, cy, 0.55, 0.136],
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
    detail(eye, Number(day))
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
    blocks.visible = top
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
    contacts(eye)
    light.update(sim, eye, day, dt)
    if (deck < 2) light.sea.visible = false
  }
  return { surfaceStats: pool.stats, cells, ship, sim, walker, stairs, levelAt, levels, beam, update, light }
}
