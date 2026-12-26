// Camera-relative precipitation with actual scene depth. Streaks are
// advected in world space and recycled beyond the camera's near field.
export function tempest(T, scene, camera, calm, count = 7200) {
  let rain,
    flash,
    clock = 0
  const span = 44
  function build() {
    const a = new Float32Array(count * 6)
    for (let i = 0; i < a.length; i++) a[i] = (Math.random() - 0.5) * span
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage))
    rain = new T.LineSegments(
      g,
      new T.LineBasicMaterial({ color: 0xc6dcf0, transparent: true, opacity: 0.17, depthWrite: false })
    )
    rain.frustumCulled = false
    rain.name = 'Driven rain'
    flash = new T.DirectionalLight(0xcbdfff, 0)
    flash.position.set(-30, 35, 13)
    scene.add(rain, flash)
  }
  const wrap = (x) => x - span * Math.round(x / span)
  return (dt, w, indoors) => {
    const active = !indoors && w.wind >= 34 && w.cloud >= 1.8
    if (!active) {
      if (rain) {
        rain.visible = false
        flash.intensity = 0
      }
      return
    }
    if (!rain) build()
    clock += dt
    rain.visible = true
    camera.getWorldPosition(rain.position)
    const attr = rain.geometry.attributes.position,
      a = attr.array
    const wind = (w.dir * Math.PI) / 180,
      dx = Math.sin(wind) * w.wind * 0.33,
      dz = Math.cos(wind) * w.wind * 0.33
    for (let i = 0; i < a.length; i += 6) {
      const speed = 13 + (5 * (i % 17)) / 17
      a[i] = wrap(a[i] + dx * dt)
      a[i + 1] = wrap(a[i + 1] - speed * dt)
      a[i + 2] = wrap(a[i + 2] + dz * dt)
      a[i + 3] = a[i] + dx * 0.024
      a[i + 4] = a[i + 1] - speed * 0.024
      a[i + 5] = a[i + 2] + dz * 0.024
    }
    attr.needsUpdate = true
    const beat = clock % 13.7
    flash.intensity = calm
      ? 0
      : 4 * Math.exp(-8 * Math.abs(beat - 3.2)) + 1.7 * Math.exp(-5 * Math.abs(beat - 10.4))
  }
}
