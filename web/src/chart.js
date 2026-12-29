import { facsimile, releasePrints } from './bellin.js'
import { cabinChart, paperMesh, seatPapers, levelChartTable, chartTableY, chartRise } from './cabinDetails.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three/webgpu'
import {
  materialReference,
  attribute,
  select,
  vec3,
  normalize,
  normalWorld,
  cameraPosition,
  positionWorld,
  dot,
  abs,
  pow,
} from 'three/tsl'
import { components, replaceParts } from './components.js'
import { S } from './sky.js'

const V = (...a) => new T.Vector3(...a)
export function charts(body, cutMask, node, M, lightwork, deckY, illuminate) {
  const props = [],
    papers = new Map(),
    volumes = []
  // A fresh mask node makes Three rebuild the entire cabin lighting
  // graph for each book board and instrument. Share within each lighting
  // model only. interiorLight adds the port highlight above 0.3 metalness.
  const timber = cutMask(),
    brass = cutMask()
  const fittingMask = (m) => (m.metalness > 0.3 ? brass : timber)
  const ink = materialReference('map', 'texture')
  const shade = attribute('pageShade', 'float')
  const printed = ink.rgb.mul(0.86).mul(select(shade.lessThan(0), 1, shade))
  function paper(name) {
    if (papers.has(name)) return papers.get(name)
    // Preserve the facsimile albedo. Direct sun, the moving ship shadow
    // and the actual room light also reach the paper and the turned leaf.
    const m = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.84 })
    m.maskNode = fittingMask(m)
    m.name = 'Cabin printing'
    // Read the current material's sheet on every draw. A turn or a
    // higher-resolution scan changes the texture, not the shader.
    facsimile(name).bind((t) => (m.map = t))
    m.colorNode = printed
    illuminate(m)
    m.userData.print = name
    papers.set(name, m)
    return m
  }
  function movable(obj, name) {
    obj.updateMatrixWorld(true)
    const box = new T.Box3()
    obj.traverse((o) => {
      if (!o.geometry) return
      o.userData.decorative = true
      if (o.material?.isMeshStandardNodeMaterial) {
        o.receiveShadow = true
        illuminate(o.material)
      }
      const p = o.geometry.attributes.position,
        v = V()
      for (let i = 0; i < p.count; i++)
        box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld))
    })
    const home = box.getCenter(V()),
      size = box.getSize(V()),
      group = new T.Group()
    obj.position.sub(home)
    group.add(obj)
    group.position.copy(home)
    group.name = name
    body.add(group)
    props.push({ group, name, home, half: size.multiplyScalar(0.5), v: V(), moving: false })
    return props.at(-1)
  }
  const paint = node.Static_inside.children.find((o) => o.material === M.paint).geometry
  const near = (a, b) => Math.abs(a - b) < 0.002
  const list = components(paint, (r, g) => [0.49, 0.4, 0.866, 0.1732, 0.8124, 0.6481].some((n) => near(r, n)))
  const covers = list.filter(
    (b) =>
      (near(b.r, 0.49) || near(b.r, 0.4)) && near(b.size[1], 0.007) && Math.min(b.size[0], b.size[2]) > 0.15
  )
  const erase = new Set()
  let count = 0
  for (const cover of covers) {
    let [x, y, z] = cover.mid
    const nearby = list.filter(
      (p) =>
        Math.abs(p.mid[1] - y - 0.017) < 0.006 &&
        Math.hypot(p.mid[0] - x, p.mid[2] - z) < 0.03 &&
        near(p.r, 0.866) &&
        near(p.g, 0.8246)
    )
    // A closed stack can have almost identical cover dimensions.
    if (
      !nearby.length ||
      !list.some(
        (p) =>
          near(p.r, 0.1732) && near(p.mid[1] - y, 0.0325) && Math.hypot(p.mid[0] - x, p.mid[2] - z) < 0.17
      )
    )
      continue
    // Derive the binding direction from the long edge of the exported cover.
    const p = paint.attributes.position,
      idx = paint.index.array
    let angle = 0,
      width = 0
    for (const j of cover.faces)
      for (let i = 0; i < 3; i++) {
        const a = idx[j + i],
          b = idx[j + ((i + 1) % 3)],
          dx = p.getX(b) - p.getX(a),
          dz = p.getZ(b) - p.getZ(a)
        const len = Math.hypot(dx, dz)
        if (Math.min(Math.abs(len - 0.4), Math.abs(len - 0.22)) < 0.003 && len > width) {
          angle = Math.atan2(-dz, dx)
          width = len
        }
      }
    if (!width) continue
    const w = width > 0.3 ? 0.19 : 0.1,
      h = width > 0.3 ? 0.27 : 0.15
    for (const b of list)
      if (near(b.r, 0.1732) && near(b.mid[1] - y, 0.0325) && Math.hypot(b.mid[0] - x, b.mid[2] - z) < h * 0.8)
        erase.add(b)
    erase.add(cover)
    nearby.forEach((b) => erase.add(b))
    if (Math.abs(x + 25.98) < 0.03 && y > 9) {
      x = -25.92
      z = 0.259
      y = 9.6373
      angle = 0
    } else if (x < -30 && y > 7) {
      z = -1.36
      angle = Math.PI / 2
    } else if (Math.cos(angle) < 0) angle += Math.PI
    const book = new T.Group(),
      voyage = z < 0 || x > 0,
      spreads = voyage ? [51, 53, 55] : [19, 59, 89]
    let page = count++ % 3
    const spread = spreads[page],
      leaves = []
    function board(w, h, d, y, color) {
      const m = new T.MeshStandardNodeMaterial({ color, roughness: 0.65 })
      m.maskNode = fittingMask(m)
      const o = new T.Mesh(new T.BoxGeometry(w, h, d), m)
      o.position.y = y
      book.add(o)
    }
    board(w * 2 + 0.02, 0.009, h + 0.02, 0, cover.r > 0.45 ? 0x76251c : 0x542f1c)
    board(w * 2, 0.012, h, 0.0105, 0xc6aa79)
    for (const side of [-1, 1]) {
      const g = new T.PlaneGeometry(w, h, 36, 4).rotateX(-Math.PI / 2),
        a = g.attributes.position
      const fold = new Float32Array(a.count)
      for (let i = 0; i < a.count; i++) {
        const u = T.MathUtils.clamp(0.5 + (side * a.getX(i)) / w, 0, 1)
        const v = a.getZ(i) / h + 0.5
        const lift = 0.009 * u ** 7 * v ** 5
        a.setY(i, 0.017 + 0.019 * Math.sin(Math.PI * u ** 0.71) ** 0.8 + lift)
        fold[i] = 0.97 - 0.48 * Math.exp(-u * 18) + 0.055 * Math.sin(u * 5.5)
      }
      g.computeVertexNormals()
      g.translate(side * w * 0.5, 0, 0)
      const leaf = paperMesh(g, paper(side < 0 ? spread : spread + 1), fold)
      leaves.push(leaf)
      book.add(leaf)
    }
    book.rotation.y = angle
    book.position.set(x, y, z)
    const volume = movable(book, voyage ? 'Cook’s Voyage' : 'Falconer’s Marine Dictionary')
    volumes.push({ position: volume.group.position, spread: () => spreads[page] })
    volume.turn = () => {
      page = (page + 1) % spreads.length
      leaves.forEach((o, i) => (o.material = paper(spreads[page] + i)))
    }
  }
  levelChartTable(node, M)
  const tables = [
    [-26.6, 9.6313, 0, 1.9, 1.1],
    [-26.8, chartTableY, 1.7, 1.26, 1.26],
  ]
  for (const [i, [x, y, z, w, d]] of tables.entries()) {
    for (const b of list) {
      const [a, H, c] = b.mid
      if (
        Math.abs(a - x) < w / 2 &&
        Math.abs(c - z) < d / 2 &&
        H > y &&
        H < y + 0.052 &&
        (near(b.r, 0.8124) || near(b.r, 0.1732) || near(b.r, 0.6481))
      )
        erase.add(b)
    }
    const width = i ? 0.731 : 0.922,
      depth = (width * 2133) / 3000
    const g = new T.PlaneGeometry(width, depth, 60, 32).rotateX(-Math.PI / 2),
      p = g.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = (2 * p.getX(j)) / width,
        v = (2 * p.getZ(j)) / depth
      p.setY(
        j,
        i
          ? chartRise(u, v)
          : 0.0004 +
              0.00031 * Math.cos(17 * v + 4 * u) +
              0.00076 * (1 + Math.cos(10 * u - 5 * v)) * v ** 4 +
              u ** 18 * (0.003 + 0.021 * (v * 0.5 + 0.5) ** 6) +
              0.001 * v ** 10
      )
    }
    g.computeVertexNormals()
    // A visible rag-paper edge, with a soft underside at the turned corners.
    const edge = new T.BufferGeometry(),
      positions = []
    const pt = (idx, dh) => [p.getX(idx), p.getY(idx) + dh, p.getZ(idx)]
    for (const [a, n, stride] of [
      [0, 60, 1],
      [32 * 61, 60, 1],
      [0, 32, 61],
      [60, 32, 61],
    ])
      for (let j = 0; j < n; j++) {
        const l = a + j * stride,
          r = l + stride
        positions.push(
          ...pt(l, 0),
          ...pt(r, 0),
          ...pt(r, -0.0006),
          ...pt(r, -0.0006),
          ...pt(l, -0.0006),
          ...pt(l, 0)
        )
      }
    edge.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, color: 0x8a704f, roughness: 0.82 })
    material.maskNode = fittingMask(material)
    const sheet = paperMesh(g, paper('bellin'))
    const edging = new T.Mesh(edge, material)
    illuminate(material)
    edging.receiveShadow = true
    sheet.receiveShadow = true
    sheet.add(edging)
    sheet.position.set(i ? -26.726 : -26.585, y + 0.0004, i ? 1.65 : -0.042)
    body.add(sheet)
    sheet.userData.decorative = true
  }
  // The loose chart on the cabin floor follows the camber of the painted canvas.
  for (const b of list) {
    const [x, y, z] = b.mid
    if (
      Math.abs(x + 25.35) < 0.69 &&
      Math.abs(z + 0.25) < 0.68 &&
      Math.abs(y - deckY(x, 5.1, z)) < 0.054 &&
      (near(b.r, 0.1732) || near(b.r, 0.6481) || (near(b.r, 0.8124) && b.size[0] > 0.9))
    )
      erase.add(b)
  }
  replaceParts(paint, list, (b) => erase.has(b))
  seatPapers(node, M, deckY)
  const floorChart = cabinChart(deckY, paper('bellin'), cutMask)
  floorChart.receiveShadow = true
  body.add(floorChart)
  // Separate the original baked instruments, preserving their vertex material channels.
  // Pair the exported mug handles with their bowls before separating them.
  const metal = node.Static_inside.children.find((o) => o.material === M.metal).geometry
  const pewter = components(metal, (r) => near(r, 0.5657))
  const mugs = pewter.filter(
    (b) =>
      near(b.size[1], 0.1) && b.size[0] > 0.08 && b.size[0] < 0.09 && b.size[2] > 0.08 && b.size[2] < 0.09
  )
  const finish = new T.MeshStandardNodeMaterial({
    color: 0x938c7e,
    roughness: 0.32,
    metalness: 0.52,
    side: T.DoubleSide,
  })
  finish.maskNode = fittingMask(finish)
  const paired = new Set()
  for (const b of mugs) {
    const [x, , z] = b.mid
    const handle = pewter.find(
      (q) =>
        !paired.has(q) &&
        near(q.size[1], 0.078) &&
        Math.abs(q.mid[1] - b.mid[1]) < 0.005 &&
        Math.abs(Math.hypot(q.mid[0] - x, q.mid[2] - z) - 0.06) < 0.008
    )
    if (!handle) continue
    paired.add(handle)
    paired.add(b)
    const cup = new T.Group(),
      y = x < -27.3 && x > -27.4 && b.mid[1] > 9 ? 9.6318 : b.lo[1]
    const profile = [
      [0, 0],
      [0.041, 0],
      [0.043, 0.003],
      [0.039, 0.01],
      [0.041, 0.077],
      [0.044, 0.096],
      [0.044, 0.1],
      [0.039, 0.1],
      [0.036, 0.01],
      [0, 0.01],
    ]
    cup.add(
      new T.Mesh(
        new T.LatheGeometry(
          profile.map(([r, h]) => new T.Vector2(r, h)),
          40
        ),
        finish
      )
    )
    for (const h of [0.005, 0.012, 0.079, 0.097])
      cup.add(
        new T.Mesh(
          new T.TorusGeometry(h > 0.075 ? 0.043 : 0.041, 0.0018, 8, 40)
            .rotateX(Math.PI / 2)
            .translate(0, h, 0),
          finish
        )
      )
    const path = new T.CatmullRomCurve3([
      V(0.04, 0.087, 0),
      V(0.07, 0.082, 0),
      V(0.077, 0.059, 0),
      V(0.068, 0.03, 0),
      V(0.039, 0.019, 0),
    ])
    cup.add(new T.Mesh(new T.TubeGeometry(path, 22, 0.0058, 10), finish))
    cup.rotation.y = Math.atan2(z - handle.mid[2], handle.mid[0] - x)
    const combined = new T.Mesh(mergeGeometries(cup.children.map((o) => o.geometry)), finish)
    combined.rotation.copy(cup.rotation)
    const at = x < -22.6 && x > -22.8 && z < -3 && z > -3.1 && y < 3 ? x + 0.18 : x
    combined.position.set(at, y, z)
    movable(combined, 'Pewter mug')
    if (y < 9 || x > -27.3) tables.push([at, y, z, 0.21, 0.21])
  }
  replaceParts(metal, pewter, (b) => paired.has(b))
  // Every cup uses the same turned profile. Retain the individual logical
  // objects for hands, picking and section export. Submit only one pewter
  // draw with the current transforms, including a lifted or rotated mug.
  const cups = props.filter((p) => p.name === 'Pewter mug').map((p) => p.group.children[0])
  let updateCups = () => {}
  if (cups.length > 1) {
    const g = cups[0].geometry
    g.computeBoundingSphere()
    const instances = new T.InstancedMesh(g, finish, cups.length)
    instances.name = 'Table pewter'
    instances.receiveShadow = true
    instances.frustumCulled = false
    instances.userData.drawOnly = true
    instances.raycast = () => {}
    instances.instanceMatrix.setUsage(T.DynamicDrawUsage)
    body.add(instances)
    for (const cup of cups) cup.layers.set(2)
    const matrix = new T.Matrix4(),
      sphere = new T.Sphere()
    updateCups = (frustum, blocked) => {
      let n = 0
      for (const cup of cups) {
        if (!cup.visible || !cup.parent.visible) continue
        cup.parent.updateMatrix()
        cup.updateMatrix()
        matrix.multiplyMatrices(cup.parent.matrix, cup.matrix)
        sphere.copy(g.boundingSphere).applyMatrix4(matrix)
        if (!frustum.intersectsSphere(sphere)) continue
        const { center: p, radius: r } = sphere
        if (!blocked(p.x, p.y, p.z, r, r, r)) instances.setMatrixAt(n++, matrix)
      }
      instances.count = n
      instances.visible = n > 0
      instances.instanceMatrix.needsUpdate = true
    }
  }
  const groups = new Map()
  for (const o of node.Static_inside.children) {
    if (![M.paint, M.wood, M.metal, M.cloth].includes(o.material)) continue
    const geo = o.geometry,
      idx = geo.index.array
    const parts = components(geo, (r, g) =>
      [0.4243, 0.8485, 0.5657, 0.1414, 0.6708, 0.866].some((n) => near(n, r))
    )
    replaceParts(geo, parts, (b) => {
      const [x, y, z] = b.mid
      const i = y > 9 ? 0 : 1,
        [cx, top, cz, w, d] = tables[i]
      if (
        Math.abs(x - cx) > w / 2 ||
        Math.abs(z - cz) > d / 2 ||
        y < top ||
        y > top + 0.27 ||
        Math.max(...b.size) > 0.5
      )
        return false
      // Legacy solid rod baked into the base round table.
      if (i && near(x, -26.775) && near(z, 1.825) && near(b.size[1], 0.028)) return true
      let name = ''
      if (!i && z > 0.32 && x > -27.1 && x < -26.25) name = 'Spyglass'
      else if (!i && x < -27.2 && z < 0) name = 'Pewter cup'
      else if (!i && x > -25.91 && z < 0) name = 'Inkwell and quill'
      else if (i ? x > -26.5 && z > 1.91 : x < -26.91 && z < -0.24) name = 'Sextant'
      else if (i ? x < -26.8 && x > -27.18 && z < 1.72 : x > -26.57 && x < -26.16 && z < 0)
        name = 'Parallel rule'
      else if (i ? x > -26.8 && x < -26.56 && z > 1.62 : x < -26.58 && x > -26.82 && z < 0.1)
        name = 'Dividers'
      if (!name) return false
      const k = i + name
      if (!groups.has(k)) groups.set(k, { name, i, pieces: new Map() })
      const { pieces } = groups.get(k)
      if (!pieces.has(o)) pieces.set(o, [])
      for (const j of b.faces) pieces.get(o).push(idx[j], idx[j + 1], idx[j + 2])
      return true
    })
  }
  for (const { name, i, pieces } of groups.values()) {
    const item = new T.Group()
    if (name === 'Parallel rule') fitRule(item, fittingMask, i ? 0.5 : -0.4)
    else if (name === 'Inkwell and quill') fitInkstand(item, fittingMask)
    else if (name === 'Sextant') fitSextant(item, fittingMask)
    else
      for (const [src, ids] of pieces) {
        const g = new T.BufferGeometry()
        for (const [key, a] of Object.entries(src.geometry.attributes)) {
          const dst = new T.BufferAttribute(new Float32Array(ids.length * a.itemSize), a.itemSize)
          ids.forEach((id, j) => {
            for (let k = 0; k < a.itemSize; k++) dst.setComponent(j, k, a.getComponent(id, k))
          })
          g.setAttribute(key, dst)
        }
        const o = new T.Mesh(g, src.material)
        o.castShadow = true
        item.add(o)
      }
    if (name === 'Spyglass') {
      // Surveyed end centres in export space. Include the two bezels in the grab bounds.
      const start = V(-26.97535, 9.68054, 0.44788),
        end = V(-26.4145, 9.68054, 0.39105)
      const axis = end.clone().sub(start).normalize()
      const view = normalize(cameraPosition.sub(positionWorld))
      const reflected = normalWorld.mul(dot(normalWorld, view).mul(2)).sub(view)
      const gleam = pow(abs(dot(reflected, normalize(vec3(0.62, 0.65, -0.45)))), 41)
      const lens = new T.MeshBasicNodeMaterial()
      lens.colorNode = vec3(0.007, 0.013, 0.014).add(vec3(0.46, 0.63, 0.71).mul(S.day).mul(gleam.add(0.078)))
      lens.maskNode = cutMask()
      lens.name = 'Spyglass lens'
      const bezel = new T.MeshStandardNodeMaterial({ color: 0xa0793b, metalness: 0.53, roughness: 0.31 })
      bezel.maskNode = fittingMask(bezel)
      for (const [p, sign, r] of [
        [start, -1, 0.0295],
        [end, 1, 0.0198],
      ]) {
        const n = axis.clone().multiplyScalar(sign)
        const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n)
        const mount = new T.Mesh(new T.TorusGeometry(r, 0.003, 12, 48), bezel)
        mount.position.copy(p).addScaledVector(n, 0.001)
        mount.quaternion.copy(q)
        item.add(mount)
        const disc = new T.Mesh(new T.SphereGeometry(1, 48, 18).scale(r - 0.001, r - 0.001, 0.0024), lens)
        disc.position.copy(p).addScaledVector(n, 0.0011)
        disc.quaternion.copy(q)
        item.add(disc)
      }
    }
    const p = movable(item, name),
      onMap = ['Parallel rule', 'Dividers'].includes(name)
    const pos = p.group.position
    const rest = i ? (onMap ? 0.0007 : 0.00005) : onMap ? 0.00155 : 0.0005
    pos.y = tables[i][1] + p.half.y + rest
    if (name === 'Sextant') {
      pos.x = i ? -26.73 : -27.238
      pos.z = i ? 2.081 : -0.34
    }
    if (name === 'Inkwell and quill') {
      pos.x = -25.79
      pos.z = -0.071
    }
    if (name === 'Spyglass') pos.z = 0.417
    if (name === 'Parallel rule' && !i) {
      pos.x = -26.38
      pos.z = -0.12
    }
    if (name === 'Parallel rule' && i) {
      pos.x = -26.835
      pos.z = 1.52
    }
    if (name === 'Dividers' && i) {
      pos.x = -26.59
      pos.z = 1.78
    }
    p.home.copy(pos)
  }
  // Rolled chart and folded dispatch, including selvage, tie and wax.
  const note = new T.Group(),
    roll = new T.Group()
  const mat = (color, roughness = 0.84) => {
    const m = new T.MeshStandardNodeMaterial({ color, roughness, side: T.DoubleSide })
    m.maskNode = fittingMask(m)
    return m
  }
  const rag = mat(0xd5c3a6),
    reverse = mat(0xaf9674),
    cord = mat(0x7e5c39),
    wax = mat(0x842616, 0.38)
  for (let i = 0; i < 4; i++) {
    const leaf = new T.BoxGeometry(0.228, 0.00118, 0.121)
      .rotateY((i - 2) * 0.011)
      .translate(0.0006 * i, 0.00134 * i, 0)
    note.add(new T.Mesh(leaf, i % 2 ? rag : reverse))
  }
  const flap = new T.BufferGeometry()
  flap.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.111, 0.0051, -0.06, 0.111, 0.0051, -0.06, 0, 0.006, 0.024], 3)
  )
  flap.computeVertexNormals()
  note.add(new T.Mesh(flap, rag))
  note.add(new T.Mesh(new T.CylinderGeometry(0.014, 0.016, 0.003, 24).translate(0, 0.007, 0.012), wax))
  note.add(
    new T.Mesh(new T.TorusGeometry(0.011, 0.001, 6, 24).rotateX(1.571).translate(0, 0.0086, 0.012), wax)
  )
  note.position.set(-26.57, 9.6328, -0.459)
  movable(note, 'Sealed dispatch')
  const spiral = new T.PlaneGeometry(1, 1, 144, 20),
    pts = spiral.attributes.position
  for (let i = 0; i < pts.count; i++) {
    const u = (i % 145) / 144,
      v = Math.floor(i / 145) / 20,
      t = u * 5.84 * Math.PI,
      r = 0.029 + 0.008 * u + 0.0004 * Math.sin(11 * v + t) + 0.0013 * (2 * v - 1) ** 8
    pts.setXYZ(i, r * Math.sin(t), r * Math.cos(t), 0.365 * (v - 0.5) + 0.002 * Math.sin(t))
  }
  spiral.computeVertexNormals()
  roll.add(paperMesh(spiral, paper('bellin')))
  for (const dz of [-0.002, 0.002])
    roll.add(new T.Mesh(new T.TorusGeometry(0.0375, 0.002, 8, 56).translate(0, 0, dz), cord))
  roll.add(new T.Mesh(new T.SphereGeometry(0.005, 14, 9).translate(0, 0.039, 0), cord))
  roll.position.set(-27.482, 9.6716, 0.202)
  const rolled = movable(roll, 'Rolled chart')
  for (const entry of lightwork.loose) movable(entry.obj, entry.name)
  // Keep the bound volumes seated on their original supports after lifting.
  for (const p of props)
    if (p.turn && p.home.y < 9)
      tables.push([p.home.x, p.home.y - p.half.y, p.home.z, 2 * p.half.x + 0.04, 2 * p.half.z + 0.04])
  const maps = [
    V(-26.585, 9.631, -0.042),
    V(-26.726, 7.475, 1.65),
    V(-25.35, 7.3, -0.25),
    V(-18.959, 7.329, 2.45),
    rolled.group.position,
  ]
  // Use the local eye and current object positions. This also follows a
  // lifted book, an inspection zoom and the freely moving roll.
  function focus(eye, camera) {
    const now = performance.now()
    const scale = T.MathUtils.clamp(
      ((innerHeight / 900) * 0.345) / Math.tan((camera.getEffectiveFOV() * Math.PI) / 360),
      1,
      4
    )
    for (const book of volumes)
      if (eye.distanceToSquared(book.position) < (2.2 * scale) ** 2) {
        const p = book.spread()
        facsimile(p).focus(now)
        facsimile(p + 1).focus(now)
      }
    if (maps.some((p) => eye.distanceToSquared(p) < (3.5 * scale) ** 2)) facsimile('bellin').focus(now)
    releasePrints(now)
  }
  return { props, tables, focus, updateCups }
}
// Match the two surveyed footprints. The links rotate about the
// same centres as the round-headed pins, including when carried.
function fitRule(item, fittingMask, angle) {
  function mount(parts, color, metalness) {
    const mat = new T.MeshStandardNodeMaterial({ color, metalness, roughness: 0.39 })
    mat.maskNode = fittingMask(mat)
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = true
    item.add(mesh)
  }
  const rails = [],
    links = [],
    pins = []
  const yaw = Math.atan2(0.048, 0.051)
  for (const sign of [-1, 1]) {
    rails.push(new T.BoxGeometry(0.36, 0.007, 0.039).translate(0, 0.0035, sign * 0.0255))
    const x = sign * 0.099
    links.push(new T.BoxGeometry(0.014, 0.003, 0.07).rotateY(yaw).translate(x, 0.0085, 0))
    for (const side of [-1, 1]) {
      const X = x + side * 0.024,
        Z = side * 0.0255
      links.push(new T.CylinderGeometry(0.009, 0.009, 0.0036, 18).translate(X, 0.0085, Z))
      pins.push(new T.CylinderGeometry(0.004, 0.005, 0.0045, 16).translate(X, 0.0095, Z))
    }
  }
  mount(rails, 0x93552b, 0)
  mount(links, 0x372918, 0.46)
  mount(pins, 0xc49344, 0.68)
  item.rotation.y = angle
}
function fitInkstand(item, fittingMask) {
  const mount = (geo, color, metalness = 0, roughness = 0.48) => {
    const mat = new T.MeshStandardNodeMaterial({ color, metalness, roughness, side: T.DoubleSide })
    mat.maskNode = fittingMask(mat)
    const o = new T.Mesh(geo, mat)
    o.castShadow = true
    item.add(o)
  }
  const pot = new T.LatheGeometry(
    [
      [0, 0],
      [0.03, 0],
      [0.031, 0.005],
      [0.028, 0.009],
      [0.028, 0.03],
      [0.024, 0.036],
      [0.014, 0.038],
      [0.014, 0.044],
      [0.017, 0.045],
      [0.017, 0.049],
      [0.01, 0.049],
      [0.009, 0.036],
      [0, 0.036],
    ].map(([r, h]) => new T.Vector2(r, h)),
    32
  )
  mount(pot, 0x534336, 0.18, 0.24)
  mount(
    new T.TorusGeometry(0.016, 0.0016, 8, 36).rotateX(Math.PI / 2).translate(0, 0.048, 0),
    0xb88b46,
    0.67,
    0.27
  )
  mount(new T.CircleGeometry(0.0098, 32).rotateX(-Math.PI / 2).translate(0, 0.04, 0), 0x130f0c, 0.1, 0.14)
  // The feather and its shaft share the same curved centreline.
  const axis = (t) => V(0.005 + 0.044 * t + 0.033 * t * t, 0.039 + 0.207 * t - 0.009 * t * t, -0.033 * t)
  const geo = new T.PlaneGeometry(1, 1, 2, 44)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const s = (i % 3) - 1,
      u = Math.floor(i / 3) / 44
    const a = axis(0.27 + 0.73 * u)
    const width = (s < 0 ? 0.013 : 0.009) * Math.sin(u * Math.PI) ** 0.68 * (1 + 0.038 * Math.sin(u * 96 + s))
    pos.setXYZ(i, a.x + s * width, a.y - width * (s * 0.45 + Math.abs(s) * 0.24), a.z + s * width * 0.56)
  }
  geo.computeVertexNormals()
  mount(geo, 0xb2976e)
  mount(new T.TubeGeometry(new T.CatmullRomCurve3([0, 0.3, 0.7, 1].map(axis)), 16, 0.00135, 7), 0xecd5ac)
}
// Assemble in local space. Both optics seats meet the frame at the
// right radial arm. Batch hardware by finish before registering pickup.
function fitSextant(item, fittingMask) {
  const metal = [],
    ebony = [],
    glass = []
  const point = (r, a, h = 0.031) => V(r * Math.sin(a), h, r * Math.cos(a))
  function rod(a, b, r, parts = metal, r2 = r) {
    const d = b.clone().sub(a)
    const g = new T.CylinderGeometry(r2, r, d.length(), 18)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
    parts.push(g.translate(...a.clone().lerp(b, 0.5).toArray()))
  }
  function ring(a, b, r) {
    rod(V(...a), V(...b), r)
  }
  const arc = (r, t) =>
    metal.push(
      new T.TorusGeometry(r, t, 8, 56, 1.12)
        .rotateZ(Math.PI / 2 - 0.56)
        .rotateX(Math.PI / 2)
        .translate(0, 0.031, 0)
    )
  arc(0.17, 0.005)
  arc(0.16, 0.004)
  arc(0.081, 0.003)
  for (const sign of [-1, 1]) {
    rod(point(0, 0), point(0.17, 0.54 * sign), 0.005)
    const foot = point(0.158, sign * 0.54)
    rod(foot, foot.clone().setY(0), 0.007, ebony)
  }
  rod(point(0, 0, 0), point(0, 0, 0.048), 0.01)
  rod(point(0.08, -0.54), point(0.08, 0.54), 0.004)
  for (let i = -30; i <= 30; i++)
    rod(point(i % 5 ? 0.166 : 0.161, i * 0.018, 0.035), point(0.171, i * 0.018, 0.035), 0.00045, ebony)
  rod(point(0, 0, 0.04), point(0.18, -0.15, 0.04), 0.004)
  rod(point(0.165, -0.15, 0.031), point(0.165, -0.15, 0.049), 0.01)
  ring([0.028, 0.031, 0.046], [0.028, 0.061, 0.046], 0.006)
  ring([0.028, 0.061, 0.046], [0.082, 0.061, 0.046], 0.004)
  rod(V(0.012, 0.061, 0.046), V(0.12, 0.061, 0.046), 0.012, ebony, 0.009)
  for (const x of [0.012, 0.025, 0.078, 0.11])
    ring([x, 0.061, 0.046], [x + 0.006, 0.061, 0.046], x < 0.04 ? 0.014 : 0.0115)
  rod(V(0.01, 0.061, 0.046), V(0.013, 0.061, 0.046), 0.01, glass)
  for (const p of [point(0.082, -0.54), point(0, 0)]) {
    rod(p, p.clone().setY(0.056), 0.006)
    metal.push(new T.BoxGeometry(0.006, 0.035, 0.033).translate(p.x, 0.06, p.z))
    glass.push(new T.BoxGeometry(0.002, 0.03, 0.028).translate(p.x + 0.0035, 0.06, p.z))
  }
  for (const [parts, color, m, r] of [
    [metal, 0xb68849, 0.63, 0.32],
    [ebony, 0x281f18, 0.08, 0.55],
    [glass, 0x709297, 0.68, 0.14],
  ]) {
    const mat = new T.MeshStandardNodeMaterial({ color, metalness: m, roughness: r })
    mat.maskNode = fittingMask(mat)
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = true
    item.add(mesh)
  }
}
