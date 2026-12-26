import './glyphs.js'
import { renderMode } from './settings.js'

const load =
  renderMode === 'aboard'
    ? import('./aboard.js')
    : renderMode === 'model'
      ? import('./pocket.js')
      : import('./main.js')
load.catch((error) => {
  document.querySelector('#loadmsg').textContent = 'Unable to load the viewer. ' + error.message
})
