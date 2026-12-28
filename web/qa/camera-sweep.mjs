// A short, deliberately cold jump to each mapped location. Synchronize
// between cells so earlier expensive views cannot contaminate later cells.
// Never use this as the 95% acceptance test.
export async function probeBatch({ batch, steps }) {
  const a = window.victory,
    queue = a.renderer.backend.device.queue
  const results = []
  a.fixed = 1 / 60
  a.paused = false
  await queue.onSubmittedWorkDone()
  const axis = a.camera.position.clone()
  for (const pose of batch) {
    if (pose.eye) {
      if (!a.fp.on) throw Error('Lost deck camera')
      a.fp.perch = true
      a.fp.p.fromArray(pose.eye)
      a.fp.deck = pose.deck
      a.fp.x = pose.pitch
      a.fp.y = pose.yaw
    } else {
      if (a.fp.on) throw Error('Lost orbit camera')
      const r = pose.distance * Math.cos(pose.pitch)
      axis.set(r * Math.cos(pose.yaw), pose.distance * Math.sin(pose.pitch), r * Math.sin(pose.yaw))
      a.ctl.target.copy(a.ship.root.position)
      a.ctl.target.y += pose.height
      a.camera.position.copy(a.ctl.target).add(axis)
      a.camera.fov = pose.fov
      a.camera.updateProjectionMatrix()
    }
    const t = performance.now()
    let cpu = 0,
      peak = 0,
      tri = 0,
      calls = 0
    for (let j = 0; j < steps; j++) {
      await new Promise(requestAnimationFrame)
      a.frame()
      if (document.hidden || window.lost || a.metrics.auto || a.q !== 2 || !a.metrics.shadow)
        throw Error('Invalid sweep')
      cpu += a.metrics.cpu
      peak = Math.max(peak, a.metrics.cpu)
      tri += a.renderer.info.render.triangles
      calls += a.renderer.info.render.drawCalls
    }
    await queue.onSubmittedWorkDone()
    const ms = (performance.now() - t) / steps
    if (a.renderer.domElement.width !== 4531 || a.renderer.domElement.height !== 2548 || !tri)
      throw Error('Invalid buffer or draw')
    const local = a.ship.root.matrixWorld.clone().invert().multiply(a.camera.matrixWorld).toArray()
    if (pose.eye && Math.hypot(...pose.eye.map((v, i) => local[i + 12] - v)) > 0.001)
      throw Error('Camera departed probe')
    results.push({
      ...pose,
      ms,
      cpu: cpu / steps,
      peak,
      tri: Math.round(tri / steps),
      calls: Math.round(calls / steps),
      local,
      fov: a.camera.getEffectiveFOV(),
    })
  }
  a.paused = true
  return results
}

export function probes(grid) {
  const walk = grid.map(({ deck, eye, cost, x, z }, i) => {
    const peak = cost.indexOf(Math.max(...cost))
    // Keep an independent set of headings among the predicted extrema.
    const heading = i % 4 === 0 ? (peak + 3 + (i % 5)) % 8 : peak
    return {
      deck,
      eye,
      x,
      z,
      predicted: cost[heading],
      yaw: (heading * Math.PI) / 4,
      pitch: i % 5 === 0 ? (i % 10 === 0 ? 0.26 : -0.48) : -0.12,
    }
  })
  const orbit = []
  for (const [distance, height] of [
    [46, 8],
    [88, 17],
    [145, 27],
  ])
    for (const pitch of [0, 0.22, 0.74, 1.18])
      for (const fov of [34, 58])
        for (let j = 0; j < 24; j++) orbit.push({ distance, height, pitch, fov, yaw: (j * Math.PI) / 12 })
  return { walk, orbit }
}
