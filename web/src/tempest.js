// Camera-relative precipitation with actual scene depth. Streaks are
// advected in world space and recycled beyond the camera's near field.
export function tempest(T, scene, camera, calm, count = 7200) {
  let rain,
    flash,
    clock = 0,
    next = 3.2,
    age = 99,
    strike = 0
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
      return 0
    }
    if (!rain) build()
    clock += dt
    rain.visible = true
    camera.getWorldPosition(rain.position)
    const attr = rain.geometry.attributes.position,
      a = attr.array
    const wind = ((w.dir + 180 - 77) * Math.PI) / 180,
      dx = Math.cos(wind) * w.wind * 0.33,
      dz = Math.sin(wind) * w.wind * 0.33
    const gust = 0.78 + 0.16 * Math.sin(clock * 1.45) + 0.06 * Math.sin(clock * 3.1)
    rain.material.opacity = gust * Math.min(0.28, 0.13 + (w.wind - 34) * 0.022)
    for (let i = 0; i < a.length; i += 6) {
      const speed = 13 + (5 * (i % 17)) / 17 + gust * 2
      a[i] = wrap(a[i] + dx * dt)
      a[i + 1] = wrap(a[i + 1] - speed * dt)
      a[i + 2] = wrap(a[i + 2] + dz * dt)
      a[i + 3] = a[i] + dx * 0.024
      a[i + 4] = a[i + 1] - speed * 0.024
      a[i + 5] = a[i + 2] + dz * 0.024
    }
    attr.needsUpdate = true
    age += dt
    if (clock >= next) {
      age = 0
      next = clock + 7.5 + 4.25 * Math.sin(++strike * 2.39996)
    }
    const pulse = calm ? 0 : Math.exp(-age * 5.6) * (1.25 + 0.48 * Math.cos(age * 22))
    flash.intensity = 2.45 * pulse
    return pulse
  }
}
