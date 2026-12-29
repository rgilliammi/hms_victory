// Count transient bright pixels in the uncompressed render. Water and spray
// are separate controls because a gunport genuinely looks out on moving water.
// Fixed deck cameras tolerate a few edge pixels. An orbit sees moving rigging.
export function watchFailures(results) {
  const failures = []
  for (const [name, { pose, records }] of Object.entries(results)) {
    const exterior = Boolean(pose.view)
    const limit = exterior ? 850 : 110
    const bursts = records
      .map((r) => r.peak)
      .filter((p) => p && (p.unknown > limit || p.core > (exterior ? 225 : 60)))
      .sort((a, b) => b.unknown - a.unknown)
    if (bursts.length) {
      const { frame, x, y, unknown } = bursts[0]
      failures.push(
        `${name} frame ${frame} at (${x},${y}): ${unknown} bright transients independent of water`
      )
    }
    if (!exterior && records.some((r) => r.peak?.low || r.peak?.droplets))
      failures.push(name + ' has a water flash on deck or spray inside')
  }
  return failures
}
