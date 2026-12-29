import './glyphs.js'
import { renderMode } from './settings.js'

// Start the desktop-only transfer while its renderer module downloads.
// A portable launch or a failed adapter probe must never pay for this hull.
async function desktopAvailable() {
  try {
    if (!(await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }))) return false
  } catch {
    return false
  }
  const hint = document.createElement('link')
  hint.rel = 'preload'
  hint.as = 'fetch'
  hint.crossOrigin = 'anonymous'
  hint.href = 'ship/ship.glb'
  document.head.append(hint)
  performance.mark('victory:requestHull')
  return true
}

function desktop() {
  const check = desktopAvailable()
  return import('./main.js').then(({ launch }) => launch(check))
}

const load =
  renderMode === 'aboard' ? import('./aboard.js') : renderMode === 'model' ? import('./pocket.js') : desktop()
load.catch((error) => {
  document.querySelector('#loadmsg').textContent = 'Unable to load the viewer. ' + error.message
})
