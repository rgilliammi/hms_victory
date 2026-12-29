// Inlined by sightlines.py. Project viewer rays onto the tour lens. Drawing
// through an affine mesh works for private file URLs without pixel access.
function tourRay(x, y, [fx, fy, cx, cy, k1, k2, k3, k4, roll]) {
  const a = (x - 960) / fy,
    b = (y - 540) / fy
  const r = Math.hypot(a, b),
    t = Math.atan(r),
    u = t * t
  const s = r === 0 ? 1 : (t / r) * (1 + u * (k1 + u * (k2 + u * (k3 + u * k4))))
  const c = Math.cos(roll),
    d = Math.sin(roll)
  return [cx + fx * s * (c * a - d * b), cy + fy * s * (d * a + c * b)]
}

function lensView(image, lens) {
  const surface = document.createElement('canvas')
  surface.width = 1920
  surface.height = 1080
  surface.setAttribute('aria-label', 'Levelled tour photograph')
  const ctx = surface.getContext('2d', { alpha: false })
  ctx.fillStyle = '#0b1516'
  ctx.fillRect(0, 0, 1920, 1080)
  const step = 30
  function triangle(x, y, h) {
    const [u, v] = tourRay(x, y, lens)
    const [p, q] = tourRay(x + h, y, lens)
    const [s, t] = tourRay(x, y + h, lens)
    const det = (p - u) * (t - v) - (q - v) * (s - u)
    if (det <= 0) throw Error('Lens model folds in this view')
    const a = (h * (t - v)) / det,
      b = (-h * (q - v)) / det,
      c = (-h * (s - u)) / det,
      d = (h * (p - u)) / det
    ctx.save()
    // Overlap the shared edge by a pixel to cover antialiased seams.
    const pad = Math.sign(h)
    ctx.beginPath()
    ctx.moveTo(x - pad, y - pad)
    ctx.lineTo(x + h + 2 * pad, y - pad)
    ctx.lineTo(x - pad, y + h + 2 * pad)
    ctx.closePath()
    ctx.clip()
    ctx.setTransform(a, b, c, d, x - a * u - c * v, y - b * u - d * v)
    ctx.drawImage(image, 0, 0, 1920, 1080)
    ctx.restore()
  }
  for (let y = 0; y < 1080; y += step)
    for (let x = 0; x < 1920; x += step) {
      triangle(x, y, step)
      triangle(x + step, y + step, -step)
    }
  return surface
}

for (const button of document.querySelectorAll('[data-lens]')) {
  button.addEventListener('click', async () => {
    const source = button.closest('section').querySelector('.source')
    const info = button.nextElementSibling
    button.disabled = true
    try {
      const active = !source.classList.contains('rectified')
      if (active) {
        const image = source.querySelector('img')
        image.loading = 'eager'
        await image.decode()
        source.prepend(lensView(image, JSON.parse(button.dataset.lens)))
      } else source.querySelector('canvas').remove()
      source.classList.toggle('rectified', active)
      info.textContent = active ? 'Levelled perspective' : 'Original tour view'
      button.textContent = active ? 'Show original' : 'Match lens'
      button.setAttribute('aria-pressed', String(active))
    } catch (err) {
      info.textContent = err.message
    } finally {
      button.disabled = false
    }
  })
}
