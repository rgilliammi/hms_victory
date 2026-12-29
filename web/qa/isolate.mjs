// Cache a shadow at a different field of view without changing the projection or pose.
export async function shadowHistory(page, name, save) {
  for (const fov of [34, 36, 39, 40, 42, 44, 58, 65, 0]) {
    await page.evaluate(async (f) => {
      const a = window.victory,
        s = a.ship
      const prev = a.camera.fov
      window.originalCasters ??= s.updateCasters
      s.updateCasters = (sun) => {
        window.originalCasters(sun, true)
        sun.shadow.needsUpdate = true
      }
      a.camera.fov = f || prev
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      a.camera.fov = prev
      s.updateCasters = f
        ? (sun) => {
            sun.shadow.needsUpdate = false
          }
        : window.originalCasters
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      await a.renderer.backend.device.queue.onSubmittedWorkDone()
    }, fov)
    save(name + '_fov' + fov + '.jpg', await page.screenshot({ type: 'jpeg', quality: 97 }))
  }
}
// Inspect the same paused pose, resetting each experimental switch afterwards.
export async function isolate(page, name, save) {
  const rect = { high: [2432, 1216], beam: [1936, 1536], quarter: [1648, 1760] }[name]
  for (const variant of ['normal', 'depthOff', 'full', 'both', 'mask', 'restore']) {
    const tri = await page.evaluate(async (v) => {
      const a = window.victory
      const ship = a.ship
      const full = v === 'full' || v === 'both'
      const depth = v !== 'depthOff' && v !== 'both'
      window.originalCasters ??= ship.updateCasters
      ship.updateCasters = full ? (sun) => window.originalCasters(sun, true) : window.originalCasters
      ship.root.traverse((o) => {
        if (['Depth surfaces', 'Depth shell', 'Depth batch'].includes(o.name)) o.layers.set(depth ? 0 : 3)
      })
      ship.cutMaterials(v === 'mask')
      a.sun.shadow.needsUpdate = true
      for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
      await a.renderer.backend.device.queue.onSubmittedWorkDone()
      return a.renderer.info.render.triangles
    }, variant)
    console.log(name, variant, tri)
    save(name + '_' + variant + '.jpg', await page.screenshot({ type: 'jpeg', quality: 97 }))
    save(
      name + '_' + variant + '.png',
      await page.screenshot({ clip: { x: rect[0] - 128, y: rect[1] - 128, width: 272, height: 272 } })
    )
  }
}
