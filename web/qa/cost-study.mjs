// Diagnostic ablations only. Never include these samples in acceptance runs.
export async function study(page, key, save, liveTrial) {
  const trials = []
  for (const variant of ['normal', 'noCopies', 'noDepth', 'noSun', 'normal']) {
    await page.evaluate(async (v) => {
      const a = window.victory
      window.copy ??= a.renderer.copyFramebufferToTexture
      window.cast ??= a.ship.updateCasters
      a.ship.updateCasters = (sun, full) => {
        window.cast(sun, full)
        if (v === 'noSun') sun.shadow.needsUpdate = false
      }
      a.renderer.copyFramebufferToTexture = v === 'noCopies' ? () => {} : window.copy
      a.ship.root.traverse((o) => {
        if (['Depth surfaces', 'Depth shell', 'Depth batch'].includes(o.name))
          o.layers.set(v === 'noDepth' ? 3 : 0)
      })
    }, variant)
    const data = await page.evaluate(liveTrial, { count: 180, warm: 42, turn: false })
    trials.push({ variant, ...data })
    console.log(key, variant, Math.round(data.total / 1.8) / 100, Math.round(data.tail))
  }
  save(key + '_study.json', JSON.stringify(trials))
}
