import { lens } from './runtime-lenses.mjs'

// Re-lighting a whole room can disguise a pale fastening or a flat joint.
// Include a near-normal view, a raking one and independent bays in other tiers.
import sites from './surface-views.json' with { type: 'json' }
export function surfaceViews(views) {
  return sites.map(([key, control, eye, aim, mm]) => {
    const ref = views.find((s) => s.name === control)
    const source = {
      zone: ref.source.zone,
      deck: ref.source.deck,
      eye,
      aim,
      lens: mm,
      sun: ref.source.sun,
      control,
    }
    return { name: 'Surface_' + key, ...lens({ eye_m: eye, aim_m: aim, lens_mm: mm }), source }
  })
}
