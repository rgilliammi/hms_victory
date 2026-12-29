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

export async function primeShip(renderer, scene, pass, M) {
  const group = new Group()
  const simple = layout(true, false, false),
    wide = layout(true, true, false),
    source = layout(false, false, false, true),
    imported = layout(true, false, false, true),
    battery = layout(false, false, true)
  const add = (name, g, receive = true) => {
    const mat = M[name]
    const mesh = g === battery ? new InstancedMesh(g, mat, 1) : new Mesh(g, mat)
    mesh.frustumCulled = false
    mesh.receiveShadow = receive
    group.add(mesh)
  }
  for (const k of ['wood', 'paint', 'cloth', 'metal', 'carved']) add(k, simple)
  for (const k of ['cloth', 'paint']) add(k, wide)
  for (const k of ['metal', 'cloth', 'wood', 'paint', 'carved', 'gold']) add(k, imported)
  for (const k of ['deck', 'grating', 'hull', 'copper', 'flame']) add(k, source)
  for (const k of ['woodI', 'metalI', 'paintI']) add(k, battery)
  for (const k of ['metal', 'wood', 'paint']) add(k, simple, false)
  function release() {
    for (const o of group.children) if (o.isInstancedMesh) o.dispose()
    for (const g of [simple, wide, source, imported, battery]) g.dispose()
  }
  scene.add(group)
  try {
    performance.mark('victory:prime')
    await pass.compileAsync(renderer)
    performance.mark('victory:primed')
    return release
  } catch (e) {
    release()
    throw e
  } finally {
    scene.remove(group)
  }
}
