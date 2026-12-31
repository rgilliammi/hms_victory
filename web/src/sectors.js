import * as T from 'three/webgpu'
import { clusterStream, casterVolume } from './clusterStream.js'
import { earlyDepth } from './earlyDepth.js'
import { batchSectors } from './batchSectors.js'
import { trimOptics } from './glassBounds.js'
import { behindShell } from './hold.js'
import { weld } from './sectorData.js'
import { components } from './components.js'
import { prepareSurfaces, stageSurfaces } from './sectorJobs.js'

function restore(attributes, { buffers, indices }) {
  const g = new T.BufferGeometry()
  for (const [name, array] of Object.entries(buffers)) {
    const { itemSize, normalized } = attributes[name]
    g.setAttribute(name, new T.BufferAttribute(array, itemSize, normalized))
  }
  index(g, indices)
  return g
}
function index(g, a) {
  g.setIndex(new T.BufferAttribute(g.attributes.position.count < 65535 ? new Uint16Array(a) : a, 1))
}
// These attributes are read as floats in both rendering and the fitted export.
// Keep positions in metres. Leave animated data and out-of-range values alone.
// Use signed normalized 16-bit normals and unsigned normalized light/finish.
export function surfacePacker(stats = { attributeBytesSaved: 0 }, rgbInput = false) {
  const seen = new Set(),
    encoded = new Map()
  function encode(name, a) {
    if (encoded.has(a)) return encoded.get(a)
    encoded.set(a, a)
    const v = a.array
    // The imported spar colours are unorm8. Replicating the byte is
    // exact in unorm16 and shares the workshop vertex layout.
    if (
      name === 'color' &&
      a.normalized &&
      (v instanceof Uint8Array || v instanceof Uint16Array) &&
      !a.isInterleavedBufferAttribute &&
      !a.isInstancedBufferAttribute &&
      a.usage === T.StaticDrawUsage
    ) {
      // The imported opaque surfaces have a fourth channel. A vec4 input
      // costs a second vertex program for every RGB workshop material.
      // Only drop constant full opacity. Never strip a real alpha sample.
      const byte = v instanceof Uint8Array
      let size = a.itemSize
      if (size === 4) {
        size = 3
        const full = byte ? 255 : 65535
        for (let i = 3; i < v.length; i += 4)
          if (v[i] !== full) {
            size = 4
            break
          }
      }
      if (!byte && size === a.itemSize) return a
      const pixels = new Uint16Array(size * a.count)
      const factor = byte ? 257 : 1
      for (let src = 0, dst = 0; src < v.length; src += a.itemSize)
        for (let j = 0; j < size; j++) pixels[dst++] = v[src + j] * factor
      const packed = new T.BufferAttribute(pixels, size, true)
      encoded.set(a, packed)
      stats.attributeBytesSaved += v.byteLength - pixels.byteLength
      return packed
    }
    if (
      a.isInterleavedBufferAttribute ||
      a.isInstancedBufferAttribute ||
      a.normalized ||
      !(v instanceof Float32Array) ||
      a.usage !== T.StaticDrawUsage
    )
      return a
    const signed = name === 'normal',
      limit = signed ? 32767 : 65535,
      min = signed ? -1 : 0
    // Draco's quantized sky/lamp samples can overshoot white by two
    // unorm16 steps. Clamp only this channel, never a rope's lay or
    // the signed finish markers that also use texture coordinates.
    const top = name === 'uv' ? 1 + 2 / 65535 : 1
    for (let i = 0; i < v.length; i++) if (!(v[i] >= min && v[i] <= top)) return a
    const out = signed ? new Int16Array(v.length) : new Uint16Array(v.length)
    for (let i = 0; i < v.length; i++) out[i] = Math.round(Math.min(1, v[i]) * limit)
    const raw = new T.BufferAttribute(out, a.itemSize, true)
    const packed = name === 'color' ? colorView(raw) : raw
    encoded.set(a, packed)
    stats.attributeBytesSaved += v.byteLength - out.byteLength
    return packed
  }
  function colorView(c) {
    // Only the six opaque hull finishes in ship.js read dye as vec3.
    // Draco alpha can land one step below white. Keep all four samples
    // in storage, but give those shaders the very same RGB input as the
    // other sections, even on tiny fittings below the packing threshold.
    if (
      rgbInput &&
      c?.itemSize === 4 &&
      c.normalized &&
      c.array instanceof Uint16Array &&
      !c.isInstancedBufferAttribute &&
      !c.isInterleavedBufferAttribute &&
      c.usage === T.StaticDrawUsage
    ) {
      if (!encoded.has(c)) {
        const buffer = new T.InterleavedBuffer(c.array, 4)
        encoded.set(c, new T.InterleavedBufferAttribute(buffer, 3, 0, true))
      }
      return encoded.get(c)
    }
    return c
  }
  function store(g, spar = false) {
    if (seen.has(g)) return
    seen.add(g)
    const { position: p, color: c } = g.attributes
    if (rgbInput && c?.itemSize === 4 && c.array instanceof Uint16Array) g.setAttribute('color', colorView(c))
    if (!p || (!spar && p.count < 300)) return
    // Smaller workshop assemblies never went through the section welder.
    // Preserve the same geometry object, triangle order, groups and bounds.
    if (
      !spar &&
      !g.index &&
      p.count % 3 === 0 &&
      !g.isInstancedBufferGeometry &&
      !Object.keys(g.morphAttributes).length &&
      Object.values(g.attributes).every(
        (a) =>
          !a.isInterleavedBufferAttribute &&
          !a.isInstancedBufferAttribute &&
          a.count === p.count &&
          a.usage === T.StaticDrawUsage &&
          a.array instanceof Float32Array
      )
    ) {
      const faces = new Uint32Array(p.count / 3)
      for (let i = 0; i < faces.length; i++) faces[i] = 3 * i
      const welded = restore(g.attributes, weld(g.attributes, faces))
      const stride = Object.values(g.attributes).reduce((s, a) => s + 4 * a.itemSize, 0)
      const saved = (p.count - welded.attributes.position.count) * stride - welded.index.array.byteLength
      if (saved > 0) {
        stats.attributeBytesSaved += saved
        g.attributes = welded.attributes
        g.setIndex(welded.index)
      }
    }
    for (const k of ['normal', 'color', 'uv', 'uv1']) {
      const a = g.attributes[k]
      if (a) g.setAttribute(k, encode(k, a))
    }
  }
  return store
}
function packSurfaces(body, node, materials, stats, live) {
  const store = surfacePacker(stats, live)
  body.traverse((o) => {
    if (o.isMesh && materials.has(o.material) && !o.material.positionNode) store(o.geometry)
  })
  for (const [name, group] of Object.entries(node))
    if (name.startsWith('Spar_'))
      for (const o of group.children)
        if (o.isMesh && materials.has(o.material) && !o.material.positionNode) store(o.geometry, true)
  return store
}
// Distant anchor cables were always drawing every strand, even from shore.
// Keep the original Frenet frames, end rings, colour and normals. The coarser
// index stream takes every other ring and every other vertex around it.
function cableLevel(mesh) {
  const { n, k } = mesh.userData.cableGrid,
    near = mesh.geometry,
    far = new T.BufferGeometry()
  // Section photography can look in the opposite direction from the
  // viewer. Retain the fine cable indices even for an occluded cell.
  mesh.userData.sectionGeometry = near
  if (k % 2) return () => {}
  const Index = near.attributes.position.count > 65535 ? Uint32Array : Uint16Array
  const ids = new Index(Math.ceil(n / 2) * k * 3 + (k / 2 - 2) * 6)
  for (let i = 0, t = 0; i < n; i += 2) {
    const next = Math.min(n, i + 2)
    for (let j = 0; j < k; j += 2) {
      const a = i * (k + 1) + j,
        b = next * (k + 1) + j
      ids[t++] = a
      ids[t++] = b
      ids[t++] = a + 2
      ids[t++] = b
      ids[t++] = b + 2
      ids[t++] = a + 2
    }
  }
  const last = n * (k + 1)
  for (let j = 2, t = Math.ceil(n / 2) * k * 3; j < k - 2; j += 2, t += 6)
    ids.set([0, j, j + 2, last, last + j + 2, last + j], t)
  near.computeBoundingBox()
  near.computeBoundingSphere()
  far.attributes = { ...near.attributes }
  far.setIndex(new T.BufferAttribute(ids, 1))
  far.boundingBox = near.boundingBox
  far.boundingSphere = near.boundingSphere
  const box = near.boundingBox,
    b = box.getCenter(new T.Vector3()),
    d = box.getSize(new T.Vector3()).multiplyScalar(0.5)
  return (p, pixel, blocked, cut) => {
    const hide = (box.max.y < 0.4 && behindShell(p, box, cut)) || blocked(b.x, b.y, b.z, d.x, d.y, d.z)
    mesh.layers.set(hide ? 2 : 0)
    const distant = box.distanceToPoint(p) * pixel > (mesh.geometry === far ? 0.006 : 0.008)
    mesh.geometry = hide || distant ? far : near
  }
}
// Three r188 publishes a new WeakSet per completed GPU readback. isOccluded()
// alone can repeat the same verdict for many frames during a queued turn or a
// synchronous photo burst. Require separate results and fail open if the backend
// stops exposing a generation, or if a readback stalls for four draws.
export function observeOcclusion(cell, renderer) {
  const context = renderer._currentRenderContext
  const generation = context && renderer.backend?.getOcclusionData?.(context)?.occluded
  if (!generation || !cell.generation || cell.camera !== context.camera) {
    cell.camera = context?.camera
    cell.score = cell.repeats = 0
  } else if (generation === cell.generation) {
    if (++cell.repeats >= 4) cell.score = 0
    return
  } else {
    cell.repeats = 0
    cell.score = renderer.isOccluded(cell.proxy) ? Math.min(4, cell.score + 1) : 0
  }
  cell.generation = generation
}

export function visibilityTestMaterial() {
  return new T.MeshBasicNodeMaterial({ side: T.DoubleSide, colorWrite: false, depthWrite: false })
}

function surfaceJobs(body, M, importedGroups, eligible) {
  const sources = []
  for (const parent of [...body.children, ...importedGroups]) {
    if (
      !parent.isMesh ||
      parent.isInstancedMesh ||
      !eligible.has(parent.material) ||
      parent.material.positionNode ||
      !parent.visible ||
      parent.children.length ||
      parent.userData.cull ||
      !parent.matrixAutoUpdate
    )
      continue
    const src = parent.geometry,
      imported = parent.parent !== body
    if (src.isInstancedBufferGeometry || src.drawRange.count !== Infinity || !!src.index !== imported)
      continue
    if (
      !parent.position.equals(new T.Vector3()) ||
      parent.quaternion.w !== 1 ||
      !parent.scale.equals(new T.Vector3(1, 1, 1))
    )
      continue
    const p = src.attributes.position
    if ((src.index?.count ?? p.count) < (imported ? 240000 : 145000)) continue
    if (
      !imported &&
      Object.values(src.attributes).some(
        (a) => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute
      )
    )
      continue
    sources.push({ parent, imported, protect: [M.metal, M.wood].includes(parent.material) })
  }
  return sources
}

export function stageFittings(body, M, leads) {
  const fixed = surfaceJobs(body, M, [], new Set([M.cloth, M.wood]))
  return stageSurfaces(fixed, leads)
}

export async function sectors(
  body,
  M,
  node,
  leads = [],
  loading,
  hold,
  test = visibilityTestMaterial(),
  staged
) {
  performance.mark('victory:fittings')
  await loading?.(69, 'Joining the timbers')
  const report = {
    batches: 0,
    sections: 0,
    triangles: 0,
    reduced: 0,
    maxError: 0,
    bytesSaved: 0,
    sources: [],
    hidden: 0,
    queries: 0,
    culled: 0,
    far: 0,
  }
  const eligible = new Set([M.paint, M.wood, M.metal, M.cloth, M.gold, M.carved])
  const batches = new Map(),
    below = new Map(),
    cells = [],
    v = new T.Vector3()
  // Occlusion bounds are drawn after the opaque ship. They never write depth
  // or colour. A hidden cell still gets a query, including when moving back.
  const cube = new T.BoxGeometry()
  const add = (mesh, geo, low, enclosed = false) => {
    const box = geo.boundingBox,
      center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3())
    mesh.userData.sectionGeometry = geo
    const cell = { mesh, geo, low, box, center, size, score: 0, far: false, enclosed }
    if (enclosed) mesh.userData.belowSill = true
    cells.push(cell)
    if (geo.index.count >= 240000 && size.y < 10) {
      const proxy = (cell.proxy = new T.Mesh(cube, test))
      proxy.name = 'Visibility bounds'
      proxy.position.copy(center)
      proxy.scale.copy(size).addScalar(0.86)
      proxy.occlusionTest = true
      proxy.renderOrder = 2000
      proxy.raycast = () => {}
      proxy.onAfterRender = (r) => observeOcclusion(cell, r)
      mesh.parent.add(proxy)
    }
  }
  const sources = surfaceJobs(
    body,
    M,
    [...node.Static_inside.children, ...node.Static_outside.children],
    eligible
  )
  const workshop = sources.filter((s) => !s.imported)
  const prepared = staged
    ? await staged(workshop, report)
    : await prepareSurfaces(workshop, leads, !!loading, report)
  performance.mark('victory:weld')
  for (const { parent, imported } of sources) {
    const src = parent.geometry,
      p = src.attributes.position
    const count = src.index?.count ?? p.count
    const parts = imported
      ? splitImported(src, parent.material === M.paint && !!M.lining)
      : prepared.get(parent)
    let sum = 0
    const source = {
      name: parent.name || parent.parent.name || 'Fitting',
      material: Object.keys(M).find((k) => M[k] === parent.material),
      triangles: count / 3,
      parts: [0, 0, 0, 0],
      shadow: 0,
    }
    report.sources.push(source)
    for (const part of parts) {
      const { key, indices: faces, reduced } = part
      let geo
      if (imported) {
        geo = new T.BufferGeometry()
        geo.attributes = { ...src.attributes }
        index(geo, new Uint32Array(faces))
        geo.boundingBox = new T.Box3()
        for (const i of faces) geo.boundingBox.expandByPoint(v.fromBufferAttribute(p, i))
      } else {
        geo = restore(src.attributes, part)
        geo.computeBoundingBox()
        for (const a of Object.values(geo.attributes))
          report.bytesSaved += (geo.index.count - a.count) * a.itemSize * a.array.BYTES_PER_ELEMENT
      }
      geo.boundingSphere = geo.boundingBox.getBoundingSphere(new T.Sphere())
      let low = geo
      if (reduced) {
        low = new T.BufferGeometry()
        low.attributes = { ...geo.attributes }
        index(low, reduced.ids)
        low.boundingBox = geo.boundingBox
        low.boundingSphere = geo.boundingSphere
        report.reduced += (geo.index.count - reduced.ids.length) / 3
        report.maxError = Math.max(report.maxError, reduced.error)
      }

      sum += geo.index.count
      const highest = geo.boundingBox.max.y
      source.parts[highest < 0.4 ? 0 : highest < 5 ? 1 : highest < 7.2 ? 2 : 3] += geo.index.count / 3
      if (parent.castShadow && (imported || highest > 5)) source.shadow += low.index.count / 3
      if (!imported) {
        // Separate vertex buffers, not just draw ranges. An exterior
        // detail or shadow caster sharing a vertex stream uploads all of it.
        // Only interior workshop parts, never skin, keel or rudder.
        const { min, max } = geo.boundingBox
        const store =
          highest < 0.45 && min.x >= -25.3 && max.x <= 24.5 && min.z >= -7 && max.z <= 7 ? below : batches
        let batch = store.get(parent.material)
        if (!batch) store.set(parent.material, (batch = []))
        batch.push({ key, geo, low, cast: parent.castShadow && geo.boundingBox.max.y > 5 })
      } else {
        const mesh = new T.Mesh(geo, part.key === 'lining' ? M.lining : parent.material)
        mesh.name = 'Section ' + ++report.sections
        mesh.receiveShadow = parent.receiveShadow
        mesh.castShadow = parent.castShadow
        parent.add(mesh)
        add(mesh, geo, low)
      }
    }
    if (count !== sum) throw Error('Incomplete sector assignment')
    report.triangles += sum / 3
    report.batches++
    // Keep the mesh object as a group so parent visibility and picking survive.
    parent.layers.disableAll()
    if (!imported) {
      parent.geometry = new T.BufferGeometry()
      // Lantern fittings joined the ordinary opaque cells. The empty
      // source has neither optics nor an independent range to cull.
      delete parent.userData.opticalBounds
      prepared.delete(parent)
    }
  }
  // One vertex store per surface. Adjacent workshops sharing a surface use a
  // single index stream per cell. The sun uses one low-detail stream per surface.
  for (const [mat, batch] of [...batches, ...below]) {
    const attrs = {},
      groups = new Map(),
      shadow = []
    let total = 0
    for (const item of batch) {
      item.offset = total
      total += item.geo.attributes.position.count
      if (item.cast) shadow.push(item)
      let group = groups.get(item.key)
      if (!group) groups.set(item.key, (group = []))
      group.push(item)
    }
    for (const [k, a] of Object.entries(batch[0].geo.attributes)) {
      const array = new a.array.constructor(total * a.itemSize)
      for (const item of batch) {
        const x = item.geo.attributes[k]
        if (x.itemSize !== a.itemSize || x.array.constructor !== a.array.constructor)
          throw Error('Incompatible sector surface ' + k)
        array.set(x.array, item.offset * a.itemSize)
      }
      attrs[k] = new T.BufferAttribute(array, a.itemSize, a.normalized)
    }
    const join = (items, level) => {
      const g = new T.BufferGeometry()
      g.attributes = { ...attrs }
      g.boundingBox = new T.Box3()
      const ids = new Uint32Array(items.reduce((n, a) => n + a[level].index.count, 0))
      let i = 0
      for (const item of items) {
        const part = item[level],
          idx = part.index.array
        g.boundingBox.union(part.boundingBox)
        for (let j = 0; j < idx.length; j++) ids[i++] = item.offset + idx[j]
      }
      index(g, ids)
      report.bytesSaved -= g.index.array.byteLength
      g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere())
      return g
    }
    if (shadow.length) {
      const caster = new T.Mesh(join(shadow, 'low'), mat)
      caster.name = 'Sun proxy'
      caster.castShadow = true
      caster.layers.set(2)
      body.add(caster)
    }
    for (const group of groups.values()) {
      const geo = join(group, 'geo')
      const low = group.some((c) => c.low !== c.geo) ? join(group, 'low') : geo
      const mesh = new T.Mesh(geo, mat)
      mesh.name = 'Section ' + ++report.sections
      mesh.receiveShadow = true
      body.add(mesh)
      add(mesh, geo, low, below.get(mat) === batch)
    }
  }
  batches.clear()
  below.clear()
  performance.mark('victory:batch')
  await loading?.(75, 'Preparing the hull')
  report.attributeBytesSaved = 0
  const store = packSurfaces(body, node, eligible, report, !!loading)
  // Fixed rope returns span both sides and three batteries. Their custom
  // index stream bypasses the workshop welder above.
  const returns = body.children.find((o) => o.name === 'Breeching returns')
  if (returns?.geometry.index && !returns.material.positionNode) {
    returns.geometry.computeBoundingBox()
    returns.geometry.computeBoundingSphere()
    add(returns, returns.geometry, returns.geometry)
  }
  const sunMeshes = body.children.filter((o) => o.name === 'Sun proxy')
  // Both levels share attributes with the sun pass. Pack each source once.
  for (const cell of cells) {
    store(cell.low)
    // Imported meshes double as casters and must retain geometry behind the eye.
    if (cell.mesh.castShadow || cell.geo.index.count < 60000) continue
    cell.fineStream = clusterStream(cell.geo)
    cell.lowStream = cell.low === cell.geo ? cell.fineStream : clusterStream(cell.low)
  }
  const shellDepth = earlyDepth(cells, node, M)
  const submit = batchSectors(cells, report)
  const casters = sunMeshes
    .filter((o) => o.geometry.index.count >= 60000)
    .map((mesh) => ({
      mesh,
      full: mesh.geometry,
      select: clusterStream(mesh.geometry, 384, { depthOnly: true }),
    }))
  const volume = new T.Frustum(),
    sunDir = new T.Vector3()
  const budget = { remaining: 0, trim: true },
    sunBudget = { remaining: 0, trim: true }
  // The sun pass includes surfaces behind the eye. Refit even when
  // paused if moving the camera changes the potential caster set.
  function updateCasters(sun, fullScene) {
    casterVolume(
      volume,
      frustum,
      sunDir.copy(sun.position).sub(sun.target.position).transformDirection(matrix)
    )
    for (const { mesh, full, select } of casters) {
      const before = mesh.geometry,
        version = before.index.version,
        start = before.drawRange.start,
        count = before.drawRange.count
      const next = fullScene ? full : select(volume, null, null, sunBudget)
      if (
        before !== (next ?? full) ||
        mesh.visible !== !!next ||
        before.index.version !== version ||
        start !== before.drawRange.start ||
        count !== before.drawRange.count
      )
        sun.shadow.needsUpdate = true
      mesh.geometry = next ?? full
      mesh.visible = !!next
    }
    report.sunFallback = sunBudget.fallback
    report.sunIndices = sunBudget.indices
  }
  const cables = body.children.filter((o) => o.userData.cableGrid).map(cableLevel)
  const optics = body.children.filter((o) => o.userData.opticalBounds)
  // Cabin screens share a material and one distant bounding sphere. A
  // false positive forces an MSAA resolve and framebuffer copy even for
  // a single off-camera pane. Test the original quads in ship space.
  const windows = body.children
    .filter((o) => o.name === 'Cabin lights' || o.name === 'Gallery lights')
    .map((mesh) => {
      const p = mesh.geometry.attributes.position
      const panes = []
      for (let i = 0; i < p.count; i += 6) {
        const box = new T.Box3()
        for (let j = i; j < Math.min(i + 6, p.count); j++) box.expandByPoint(v.fromBufferAttribute(p, j))
        panes.push(box.expandByScalar(0.02))
      }
      return { mesh, panes }
    })
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    last = new T.Vector3(),
    forward = new T.Vector3(),
    dir = new T.Vector3()
  const projection = new T.Matrix4()
  let stillFrames = 0,
    opening = !!loading
  function step(camera, p, cut, blocked) {
    budget.indices = budget.fallback = sunBudget.indices = sunBudget.fallback = 0
    shellDepth(cut)
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(body.matrixWorld)
    frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    hold?.step(p, cut, frustum)
    camera.getWorldDirection(dir).transformDirection(matrix.copy(body.matrixWorld).invert())
    const travel = last.distanceToSquared(p),
      facing = dir.dot(forward)
    // During motion a full immutable stream is cheaper than uploading
    // megabytes of slightly different indices every frame. A proven-valid
    // previous crop can still be used. Resume refinement after settling.
    stillFrames = travel < 0.000025 && facing > 0.9999995 ? stillFrames + 1 : 0
    budget.remaining = stillFrames >= 3 ? 4200 : 0
    sunBudget.remaining = stillFrames >= 3 ? 4800 : 0
    const reset = cut || travel > 0.012 || facing < 0.999 || !projection.equals(camera.projectionMatrix)
    projection.copy(camera.projectionMatrix)
    last.copy(p)
    forward.copy(dir)
    report.hidden = report.culled = report.far = report.queries = report.belowSkipped = 0
    const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, innerHeight)
    for (const update of cables) update(p, pixel, blocked, cut)
    const canSeePane = (box) => {
      if (!frustum.intersectsBox(box)) return false
      const { min: a, max: b } = box
      return !blocked(
        (a.x + b.x) * 0.5,
        (a.y + b.y) * 0.5,
        (a.z + b.z) * 0.5,
        (b.x - a.x) * 0.5,
        (b.y - a.y) * 0.5,
        (b.z - a.z) * 0.5
      )
    }
    for (const { mesh, panes } of windows) mesh.layers.set(panes.some(canSeePane) ? 0 : 2)
    for (const mesh of optics) {
      const { center: b, extent: d, box } = mesh.userData.opticalBounds
      mesh.visible =
        frustum.intersectsBox(box) &&
        !blocked(b.x, b.y, b.z, d.x, d.y, d.z) &&
        trimOptics(mesh, canSeePane, cut)
    }
    for (const c of cells) {
      const { mesh, geo, low, box, center: b, size: d, proxy } = c
      const dist = box.distanceToPoint(p)
      const closed = c.enclosed && behindShell(p, box, cut)
      if (closed) report.belowSkipped += geo.index.count / 3
      const reject =
        closed || !frustum.intersectsBox(box) || blocked(b.x, b.y, b.z, d.x * 0.5, d.y * 0.5, d.z * 0.5)
      if (proxy) {
        proxy.visible = !cut && !reject && dist > 1.15 && dist < 50
        if (!proxy.visible || reset) {
          c.score = 0
          c.generation = null
        }
        if (proxy.visible) report.queries++
      }
      const hidden = reject || c.score >= 4
      if (hidden) report.hidden++
      if (!reject && hidden) report.culled++
      mesh.layers.set(hidden ? 2 : 0)
      c.far = geo !== low && dist * pixel > (c.far ? 0.01 : 0.014)
      const full = c.far ? low : geo
      const stream = c.far ? c.lowStream : c.fineStream
      const draw = stream && !hidden && !cut ? stream(frustum, p, blocked, budget) : full
      if (!draw) mesh.layers.set(2)
      mesh.geometry = draw ?? full
      if (c.depth) {
        const { item, near, far } = c.depth
        const depth = c.far ? far : near
        item.visible = !!depth && !cut && !hidden && !!draw
        if (item.visible) item.geometry = depth
      }
      if (c.far) report.far++
    }
    report.cameraFallback = budget.fallback
    report.cameraIndices = budget.indices
    submit(cut, stillFrames < 3, opening)
    opening = false
    if (hold?.stats.stonesActive)
      for (const o of hold.ballast) {
        const s = o.boundingSphere
        o.visible =
          frustum.intersectsSphere(s) &&
          s.distanceToPoint(p) < (o.visible ? 7 : 5.8) &&
          !blocked(s.center.x, -6.15, s.center.z, s.radius, 0.35, s.radius)
      }
  }
  return { report, step, updateCasters, frustum }
}

// The lining is one sheet on each side, from keel to rail.
export const liningSheet = ({ size }) => size[0] > 55 && size[1] > 16

// Imported meshes retain the original attribute streams and pick IDs.
function splitImported(src, lined) {
  const p = src.attributes.position,
    idx = src.index.array,
    bins = new Map(),
    lining = [],
    sheet = new Uint8Array(idx.length / 3)
  if (lined)
    for (const part of components(src)) if (liningSheet(part)) for (const i of part.faces) sheet[i / 3] = 1
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i],
      b = idx[i + 1],
      c = idx[i + 2]
    if (sheet[i / 3]) {
      lining.push(a, b, c)
      continue
    }
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
    const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3
    const key = Math.floor((x + 32) / 21) * 2 + (y < 5 ? 0 : 1)
    let list = bins.get(key)
    if (!list) bins.set(key, (list = []))
    list.push(a, b, c)
  }
  const small = []
  for (const [key, list] of bins)
    if (list.length < 21000) {
      small.push(...list)
      bins.delete(key)
    }
  if (small.length) bins.set('rest', small)
  if (lining.length) bins.set('lining', lining)
  return [...bins].map(([key, indices]) => ({ key, indices }))
}
