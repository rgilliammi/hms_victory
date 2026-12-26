import * as T from 'three'

// All poses here are in the session's local metres. Parent under the same
// locomotion rig as the XR camera so tracked limbs move with the sailor.
export function tracking(parent) {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({ toneMapped: false }),
    128
  )
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.visible = false
  parent.add(mesh)
  const unit = new T.Vector3(0, 1, 0),
    temp = new T.Object3D(),
    axis = new T.Vector3()
  const ink = new T.Color(),
    memory = new Map()
  const fingers = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
  const paths = fingers.map((f, i) => [
    'wrist',
    ...[
      'metacarpal',
      'phalanx-proximal',
      ...(i ? ['phalanx-intermediate'] : []),
      'phalanx-distal',
      'tip',
    ].map((j) => f + '-' + j),
  ])
  function draw(a, b, r, color) {
    if (mesh.count >= 128) return
    if (b) {
      axis.subVectors(b, a)
      temp.position.lerpVectors(a, b, 0.5)
      temp.scale.set(r, axis.length() * 0.5 + r * 0.65, r)
      temp.quaternion.setFromUnitVectors(unit, axis.normalize())
    } else {
      temp.position.copy(a)
      temp.scale.setScalar(r)
      temp.quaternion.identity()
    }
    temp.updateMatrix()
    mesh.setMatrixAt(mesh.count, temp.matrix)
    mesh.setColorAt(mesh.count++, ink.setHex(color))
  }
  function reset() {
    mesh.visible = false
    memory.clear()
  }
  function sample(frame, space) {
    mesh.count = 0
    const controls = [],
      seen = new Set()
    for (const source of frame.session.inputSources) {
      const left = source.handedness === 'left',
        color = left ? 0x71c9dc : 0xf4ba64
      const prior = memory.get(source)
      if (source.hand) {
        const joints = new Map()
        for (const path of paths) {
          let last
          for (const name of path) {
            const joint = source.hand.get(name)
            const pose = joint && frame.getJointPose(joint, space)
            const p = pose && new T.Vector3().copy(pose.transform.position)
            if (p) {
              if (last) draw(last, p, 0.006, color)
              if (name.endsWith('tip')) draw(p, null, 0.008, color)
              joints.set(name, p)
            }
            last = p
          }
        }
        const index = joints.get('index-finger-tip'),
          thumb = joints.get('thumb-tip')
        if (!index || !thumb) continue
        const down = index.distanceTo(thumb) < (prior?.down ? 0.032 : 0.021)
        const point = index.lerp(thumb, 0.5)
        if (down) draw(point, null, 0.013, 0xfff7ce)
        const control = { source, left, point, down, pressed: down && !prior?.down }
        controls.push(control)
        seen.add(source)
        memory.set(source, control)
      } else if (source.gripSpace) {
        const pose = frame.getPose(source.gripSpace, space)
        if (!pose) continue
        const t = pose.transform
        const p = new T.Vector3().copy(t.position)
        draw(p, new T.Vector3(0, -0.084, 0.034).applyQuaternion(t.orientation).add(p), 0.021, color)
        const ray = frame.getPose(source.targetRaySpace, space)?.transform
        if (ray)
          draw(
            p,
            new T.Vector3(0, 0, -0.18).applyQuaternion(ray.orientation).add(ray.position),
            0.003,
            0xfff7ce
          )
      }
    }
    for (const s of memory.keys()) if (!seen.has(s)) memory.delete(s)
    mesh.visible = mesh.count > 0
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
    }
    return controls
  }
  return { sample, reset }
}

// Keep the keel fixed on the plane during scale and yaw changes.
export function miniature(origin) {
  let grab,
    previous = 0
  const scale = (f) => origin.scale.setScalar(T.MathUtils.clamp(f, 0.0025, 0.033))
  function update(time, sources, hands) {
    const dt = previous ? T.MathUtils.clamp((time - previous) * 0.001, 0, 0.06) : 0
    previous = time
    const pair = hands.filter((h) => h.down).sort((a, b) => Number(b.left) - Number(a.left))
    if (pair.length === 2) {
      const v = pair[1].point.clone().sub(pair[0].point)
      const distance = Math.max(0.06, v.length()),
        angle = Math.atan2(v.z, v.x)
      grab ??= { distance, angle, start: origin.scale.x, yaw: origin.rotation.y }
      scale((grab.start * distance) / grab.distance)
      if (Math.hypot(v.x, v.z) > 0.04) origin.rotation.y = grab.yaw + grab.angle - angle
    } else grab = null
    for (const { gamepad, hand } of sources) {
      if (hand || !gamepad) continue
      const a = gamepad.axes,
        i = a.length >= 4 ? 2 : 0
      if (Math.abs(a[i]) > 0.18) origin.rotation.y -= a[i] * dt * 1.7
      if (Math.abs(a[i + 1]) > 0.18) scale(origin.scale.x * Math.exp(-a[i + 1] * dt))
    }
  }
  return {
    update,
    scale,
    reset() {
      grab = null
      previous = 0
    },
  }
}
