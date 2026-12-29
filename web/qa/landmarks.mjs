import { lens } from './runtime-lenses.mjs'

// Survey a space from either side of each threshold. The paired landmarks
// remain visible when the camera is too close for the overview to show them.
import views from './landmarks.json' with { type: 'json' }
export function landmarks(originals) {
  return views.map(([key, control, eye, aim, mm]) => {
    const ref = originals.find((s) => s.name === control)
    const source = {
      zone: ref.source.zone,
      deck: ref.source.deck,
      eye,
      aim,
      lens: mm,
      sun: ref.source.sun,
      control,
    }
    return { name: 'Survey_' + key, ...lens({ eye_m: eye, aim_m: aim, lens_mm: mm }), source }
  })
}
