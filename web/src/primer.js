import {
  BufferAttribute,
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Group,
} from 'three/webgpu'

// The real workshop streams are still being assembled. Request the opaque
// pipelines with their final attribute layouts using one triangle per format.
// Nothing is presented and none of the ship's buffers are uploaded here.
function layout(packed, wideFinish, instanced, rgba = false) {
  const g = new BufferGeometry()
  const put = (name, type, size) =>
    g.setAttribute(name, new BufferAttribute(new type(3 * size), size, type !== Float32Array))
  put('position', Float32Array, 3)
  put('normal', packed ? Int16Array : Float32Array, 3)
  put('color', instanced ? Float32Array : Uint16Array, rgba ? 4 : 3)
  put('uv', packed ? Uint16Array : Float32Array, 2)
  put('uv1', packed && !wideFinish ? Uint16Array : Float32Array, 2)
  if (instanced) g.setAttribute('iLight', new InstancedBufferAttribute(new Float32Array(2), 2))
  g.setIndex([0, 1, 2])
  return g
}

// Compile against the real material and vertex format. The actual meshes
// may contain hundreds of thousands of vertices or instances. Nothing from
// their geometry is needed here except the layout of a single triangle.
function formatOf(source) {
  const g = new BufferGeometry()
  for (const [key, a] of Object.entries(source.attributes)) {
    if (a.isInterleavedBufferAttribute) return null
    const Attribute = a.isInstancedBufferAttribute ? InstancedBufferAttribute : BufferAttribute
    const n = a.isInstancedBufferAttribute ? 1 : 3
    g.setAttribute(key, new Attribute(new a.array.constructor(n * a.itemSize), a.itemSize, a.normalized))
  }
  if (source.index) g.setIndex([0, 1, 2])
  return g
}

function examples({ body, rig, sails, ropes, flags, props, probeMaterial }, add) {
  const seen = new Set()
  function sample(o, key) {
    if (!o || seen.has(key)) return
    const g = formatOf(o.geometry)
    if (!g) return
    seen.add(key)
    add(o.material, g, o.receiveShadow, !!o.isInstancedMesh)
  }
  for (const s of Object.values(sails)) sample(s.mesh, s.type === 'square' ? 'square' : 'fore')
  sample(ropes, 'ropes')
  for (const o of Object.values(flags)) sample(o, o.name)
  rig.traverse((o) => {
    if (o.geometry?.attributes.bP) sample(o, 'blocks')
    if (o.isInstancedMesh && o.material.isMeshStandardNodeMaterial && !o.receiveShadow) sample(o, 'turns')
  })
  // First approach to the guns enables depth queries and contact shading.
  add(probeMaterial, layout(false, false, false), false)
  body.traverse((o) => {
    const m = o.material
    if (
      m?.name === 'Spyglass lens' ||
      o.geometry?.attributes.hookIndex ||
      o.name === 'Moving truck contacts' ||
      o.name === 'Loose fall contact'
    ) {
      sample(o, o.id)
      return
    }
    if (
      !o.isMesh ||
      !o.layers.isEnabled(0) ||
      !props.has(m) ||
      !m.isMeshStandardNodeMaterial ||
      m.transparent
    )
      return
    const format = Object.entries(o.geometry.attributes)
      .map(([k, a]) => k + a.itemSize)
      .join('/')
    sample(
      o,
      [
        m.side,
        m.metalness > 0.3,
        !!m.userData.print,
        !!o.isInstancedMesh,
        format,
        !!m.colorNode,
        !!m.normalNode,
      ].join(':')
    )
  })
}

export async function primeShip(renderer, scene, pass, M, fittings, horizon = []) {
  const group = new Group()
  const formats = new Set()
  const add = (name, g, receive = true, instanced = false) => {
    const mat = typeof name === 'string' ? M[name] : name
    formats.add(g)
    const mesh = instanced ? new InstancedMesh(g, mat, 1) : new Mesh(g, mat)
    if (name === 'clothI') mesh.setColorAt(0, mat.color)
    mesh.frustumCulled = false
    mesh.receiveShadow = receive
    group.add(mesh)
  }
  if (fittings) examples(fittings, add)
  else {
    for (const o of horizon) {
      const format = formatOf(o.geometry)
      if (format) add(o.material, format, o.receiveShadow)
    }
    const simple = layout(true, false, false),
      wide = layout(true, true, false),
      source = layout(false, false, false, true),
      battery = layout(false, false, true)
    for (const k of ['wood', 'paint', 'cloth', 'metal', 'carved', 'gold']) add(k, simple)
    for (const k of ['cloth', 'paint']) add(k, wide)
    if (M.lining) add('lining', simple)
    for (const k of ['deck', 'grating', 'hull', 'copper', 'flame']) add(k, source)
    for (const k of ['woodI', 'metalI', 'paintI', 'clothI']) add(k, battery, true, true)
    for (const k of ['metal', 'wood', 'paint']) add(k, simple, false)
    // The close gun restraints and small joinery flames have uncompressed
    // vertex colours. A different vertex stride makes a separate GPU pipeline.
    const live = layout(false, false, false)
    live.setAttribute('color', new BufferAttribute(new Float32Array(9), 3))
    add('cloth', live)
    add('flame', live)
    // The carried instruments retain their original four-channel dye.
    const fine = layout(false, false, false, true)
    fine.setAttribute('color', new BufferAttribute(new Float32Array(12), 4))
    add('paint', fine)
  }
  function release() {
    // Release the instance buffers like the geometry attributes below.
    // Disposing the object drops the last use of an off-camera pipeline
    // in r188. Leave that cache entry with the material until its disposal.
    for (const o of group.children)
      if (o.isInstancedMesh) {
        o.instanceMatrix.dispose()
        o.instanceColor?.dispose()
      }
    for (const g of formats) g.dispose()
  }
  scene.add(group)
  try {
    performance.mark(fittings ? 'victory:primeOutfit' : 'victory:prime')
    // A long synchronous fitting pass can separate two browser yields
    // by seconds. Schedule a few short lists so each yield advances
    // multiple formats. The renderer snapshots each list before yielding.
    const lists = []
    const lanes = 4
    for (let lane = 0; lane < lanes; lane++) {
      for (let i = 0; i < group.children.length; i++) group.children[i].visible = i % lanes === lane
      lists.push(pass.compileAsync(renderer))
    }
    // Keep the captured objects alive but exclude the last lane from
    // any following pass which starts before the driver finishes.
    group.visible = false
    const finished = await Promise.allSettled(lists)
    for (const item of finished) if (item.status === 'rejected') throw item.reason
    performance.mark(fittings ? 'victory:primed' : 'victory:primedHull')
    return release
  } catch (e) {
    release()
    throw e
  } finally {
    scene.remove(group)
  }
}
