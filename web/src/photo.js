import { photos, photoSize } from './settings.js'
// Render the same simulation instant repeatedly. The UI lives outside the
// rendering surface, so it never enters the exported image.
export function photoMode(app, post, optics, anchor, temporal) {
  const { renderer, camera } = app,
    canvas = renderer.domElement
  const launch = document.createElement('button')
  launch.id = 'photoOpen'
  const portable = renderer.isWebGLRenderer
  launch.textContent = portable ? 'Photo mode' : 'Photo mode · K'
  anchor.after(launch)
  const panel = document.createElement('dialog')
  panel.id = 'photo'
  panel.setAttribute('aria-label', 'Photo mode')
  panel.innerHTML = `<form>
    <strong>Photo mode</strong>
    <label>Zoom <output id="mag"></output><input type="range" name="zoom" min="1" max="3" step=".01" value="1"></label>
    <label>Exposure <output id="ev"></output><input type="range" name="light" min="-2" max="2" step=".1" value="0"></label>
    <label>Long edge<select name="edge"></select></label>
    <label>Samples<select name="samples"></select></label>
    <button id="exportPhoto">Save PNG</button><button type="button" id="leavePhoto">Close</button>
    <span role="status"></span><a id="photoDownload" hidden>Download again</a>
  </form>`
  document.body.append(panel)
  const form = panel.querySelector('form'),
    fields = form.elements
  const status = panel.querySelector('[role=status]')
  const link = panel.querySelector('#photoDownload')
  const limit = portable
    ? Math.min(
        1920,
        renderer.capabilities.maxTextureSize,
        renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE)
      )
    : renderer.backend.device.limits.maxTextureDimension2D
  let saved, job, file
  const share = document.createElement('button')
  share.type = 'button'
  share.textContent = 'Share PNG'
  share.hidden = true
  link.after(share)
  share.onclick = async () => {
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      if (e.name !== 'AbortError') status.textContent = 'Use the download link'
    }
  }
  const options = portable ? photos.portable : photos.desktop
  for (const value of options.edges) fields.edge.add(new Option(value, value))
  fields.edge.value = options.edges[1]
  for (const value of options.samples) fields.samples.add(new Option(value, value))
  function clearDownload() {
    file = null
    share.hidden = true
    if (!link.hidden) {
      const old = link.href
      link.hidden = true
      link.removeAttribute('href')
      setTimeout(() => URL.revokeObjectURL(old), 60000)
    }
  }
  function dimensions() {
    return photoSize(innerWidth, innerHeight, Number(fields.edge.value), limit)
  }
  function update() {
    fields.mag.value = Number(fields.zoom.value).toFixed(2) + '×'
    fields.ev.value = Number(fields.light.value).toFixed(1) + ' EV'
    status.textContent = dimensions().join(' × ') + ' px'
  }
  function open() {
    if (panel.open || !app.ui || renderer.xr?.isPresenting) return
    app.beforePhoto?.()
    if (document.pointerLockElement) document.exitPointerLock()
    saved = { zoom: camera.zoom, exposure: renderer.toneMappingExposure, controls: app.ctl?.enabled }
    if (app.ctl) app.ctl.enabled = false
    document.body.classList.add('photograph')
    panel.showModal()
    update()
  }
  function reset(message) {
    job = null
    for (const e of form.querySelectorAll('input,select,button')) e.disabled = false
    fields.leavePhoto.textContent = 'Close'
    camera.clearViewOffset()
    app.size()
    if (message) status.textContent = message
  }
  function leave() {
    if (job) {
      reset('Export cancelled')
      return
    }
    clearDownload()
    panel.close()
    document.body.classList.remove('photograph')
    camera.zoom = saved.zoom
    renderer.toneMappingExposure = saved.exposure
    if (app.ctl) app.ctl.enabled = saved.controls
    reset()
    app.afterPhoto?.()
    saved = null
  }
  launch.onclick = open
  fields.leavePhoto.onclick = leave
  panel.oncancel = (e) => {
    e.preventDefault()
    leave()
  }
  form.oninput = update
  addEventListener(
    'keydown',
    (e) => {
      if (e.key.toLowerCase() === 'k' && document.getElementById('letterKeys')?.checked === false) return
      if (panel.open) {
        e.stopImmediatePropagation()
        if (e.key.toLowerCase() === 'k' && !e.repeat) leave()
      } else if (
        e.key.toLowerCase() === 'k' &&
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.target.matches?.('input,select,textarea')
      ) {
        e.preventDefault()
        open()
      }
    },
    true
  )
  addEventListener('resize', () => {
    if (panel.open) {
      if (job) reset()
      update()
    }
  })
  form.onsubmit = (e) => {
    e.preventDefault()
    if (job) return
    clearDownload()
    try {
      const [width, height] = dimensions(),
        image = document.createElement('canvas')
      image.width = width
      image.height = height
      const ctx = image.getContext('2d', { alpha: false })
      if (!ctx) throw Error('Canvas unavailable')
      job = { width, height, image, ctx, total: +fields.samples.value, i: 0 }
      for (const el of form.querySelectorAll('input,select,button')) el.disabled = el !== fields.leavePhoto
      fields.leavePhoto.textContent = 'Cancel'
      renderer.setDrawingBufferSize(width, height, 1)
    } catch {
      reset('Try a smaller size')
    }
  }
  function finish(j, blob) {
    if (job !== j) return
    if (!blob) {
      reset('Encoding failed. Try a smaller size.')
      return
    }
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = 'Victory-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png'
    link.hidden = false
    if (navigator.share && navigator.canShare && window.File) {
      file = new File([blob], link.download, { type: 'image/png' })
      try {
        share.hidden = !navigator.canShare({ files: [file] })
      } catch {
        share.hidden = true
      }
    }
    link.click()
    reset('PNG ready · ' + j.width + ' × ' + j.height)
  }
  function render() {
    const j = job
    if (j?.encoding) return
    try {
      camera.clearViewOffset()
      camera.zoom = saved.zoom * Number(fields.zoom.value)
      camera.aspect = j ? j.width / j.height : innerWidth / Math.max(1, innerHeight)
      renderer.toneMappingExposure = saved.exposure * 2 ** Number(fields.light.value)
      // Temporal modes supply their own subpixel jitter. In other modes
      // distribute samples over one pixel using a rotated grid.
      if (j && !temporal) {
        const x = (j.i + 0.5) / j.total - 0.5,
          y = (((j.i * 5) % j.total) + 0.5) / j.total - 0.5
        camera.setViewOffset(j.width, j.height, x, y, j.width, j.height)
      }
      camera.updateProjectionMatrix()
      if (app.ship?.updateCasters) {
        app.ship.passage.step(camera, app.cutOn)
        app.ship.updateCasters(app.sun, true)
      }
      optics?.tick(
        'photo-' + canvas.width + '-' + canvas.height + '-' + camera.zoom + '-' + fields.light.value
      )
      post.render()
      if (!j) return
      j.ctx.globalAlpha = 1 / (j.i + 1)
      j.ctx.drawImage(canvas, 0, 0)
      status.textContent = 'Rendering ' + ++j.i + ' / ' + j.total
      if (j.i === j.total) {
        j.encoding = true
        status.textContent = 'Encoding PNG…'
        j.image.toBlob((blob) => finish(j, blob), 'image/png')
      }
    } catch (error) {
      console.warn('Photo mode', error)
      if (j) reset('Export failed. Try a smaller size.')
      else leave()
    }
  }
  return {
    get active() {
      return panel.open
    },
    render,
  }
}
