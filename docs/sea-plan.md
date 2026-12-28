# HMS Victory at sea | One sea, one wind, one hull

**Goal** — Replace the hand-tuned sea with one physically grounded system. The same wave field is drawn, lit, felt by the ship and shown on both renderers. The same wind drives water, sails, flags and sound. The same hull shape cuts the water, makes the wake and shelters the lee. Each phase retires the heuristic it replaces. Nothing is stacked on top.

This plan follows the [wake plan](wake-plan.md) and keeps its checks. It is a work plan, not a record of finished work. Status marks on sources are in the [last section](#sources). Several figures came through search snippets or garbled extraction. Check each against its paper before it becomes a constant in code.

## Where we start

| Area | Today | Problem |
| --- | --- | --- |
| Open sea | Three 256² FFT cascades at 397, 53 and 9.1 m in [spectrum.js](../web/src/spectrum.js) and [ocean.js](../web/src/ocean.js). JONSWAP-like with hand-set constants. Swell is one blob locked 0.7 rad off the wind. | A wind change swaps the sea instantly. Swell has no heading of its own. No energy check against wave height. |
| Roughness | `W.rough = 0.011 + 0.0024U` plus two distance ramps. | No slope variance is computed. The sun lobe has no masking, so a wide low-sun halo was added and now washes the sea silver toward the sun. |
| Light | Sun and sky in arbitrary units. Indoor exposure is about twice the on-deck value. | The sea through a port blows out. Sun and shade were nearly equal on the gun deck. |
| Wind | One global speed and direction. Gusts are three sines that reach sails and sound only. Five separate wind definitions. | The sea never sees a gust. No cat's paws, no wind shadow. |
| Ship waves | Baked Kelvin atlas, 128 m dispersive window in [dispersive.js](../web/src/dispersive.js), 96 m shallow-water grid in [fluid.js](../web/src/fluid.js), bow mesh. Separate clamps and gains. | Three overlapping layers can count the same wave twice. The shallow-water grid cannot make dispersive wakes. |
| Ship motion | `height()` sums the 130 strongest modes of the longest cascade. | The ship does not feel the sea that is drawn. |
| Portable | [aboardLight.js](../web/src/aboardLight.js) draws no open-sea waves. [aboardShip.js](../web/src/aboardShip.js) moves the hull with an unrelated three-sine model. | Motion and water disagree. Wind barely changes either. |
| Hull shape | `wetBeam` from lining.json and `halfB` from hull.bin. | Two sources for one hull. |

## Design

Three shared inputs feed everything else.

1. **Wind field.** A mean wind vector plus one tileable 256² gust texture at 4 m per texel, generated once on the CPU and kept as an array. It drifts downwind at the mean wind speed. Two samples give large cells of 200 to 600 m and small paws of 30 to 100 m, stretched about 2:1 downwind. Gust factor is clamped to 0.65 to 1.35 with a direction wobble of about 8°. An analytic shadow behind hull and sails multiplies it. Water, sails, flags, spray and sound all sample this field. Waves, streaks and cat's paws use true wind. Pennants, deck spray and sound use apparent wind.
2. **Spectrum core.** One module builds the wind sea and the swell as separate spectra from wind speed, fetch, swell height, swell period and swell heading. Random seeds are fixed per wave number. Desktop compute, the portable fragment path and a CPU mirror all read the same bins.
3. **Hull asset.** One half-breadth and draught map derived from the existing collision field. It drives the water cut-out, the wave source, the obstruction, sheltering and the buoyancy stations.

| Layer | Wavelengths and range | Owns | Replaces |
| --- | --- | --- | --- |
| 0 Ambient FFT | All, everywhere | Wind sea and swell | Current spectrum constants |
| 1 Shelter | Short and mid waves in the lee | Attenuation of layer 0 and of gusts | Nothing today |
| 2 Dispersive window, 128 m | About 2 to 40 m, within about 50 m | Bow, transverse and divergent waves, turning transients, approximate reflection | Shallow-water grid as a wave source |
| 3 Far Kelvin | Same band beyond the window | Steady wake sampled along the ship's past path | Rigidly rotated atlas |
| 4 Hull band | Under 2 m, within 5 m of the hull | Bow mesh, side wash, waterline foam | Unchanged in scope |
| 5 History | 0 to hundreds of metres, world anchored | Foam, bubbles and slick, three decay rates | Two foam fields and hand-warped noise |
| 6 Particles | Impact points | Spray and spindrift, falling into layer 5 | Separate spray rules |

Layers 2 and 3 never add. Bake the atlas from the same source as the live solver and cross-fade with complementary weights in a ring 45 to 60 m out. At 2 to 11 knots the ship stays below Froude 0.25, so the wake keeps the fixed Kelvin half-angle of 19.47°. Transverse wavelength is 2πU²/g, about 0.7, 4, 11 and 20 m at 2, 5, 8 and 11 knots. Below about 4 knots the wake is under grid resolution. Fade it to normals and foam.

## Phases

Work in this order. Each phase ends on both renderers or records why portable waits.

### 0. Harness and targets

- Stop [underway.mjs](../web/qa/underway.mjs) patching source by exact string. Give it debug uniforms or query flags instead. Any edit to ocean.js breaks it today.
- Fix a lighting matrix: wind 2, 7 and 15 m/s, sun elevation 3°, 15° and 50°, looking toward and away from the sun, from outside and through the entry port. Capture it before any change. Reuse [bay.mjs](../web/qa/bay.mjs) `--lighting` for the port and the nine underway cameras outside.
- Add the Beaufort table below as numeric targets. Measure significant wave height as 4√variance from the bins and whitecap fraction from the foam field.

**Exit:** baseline captures and numbers for every cell, and the harness survives a rename in ocean.js.

**Status:** done for the desktop renderer. The underway harness now uses `?qa=` switches defined in the source, and its quick, tow, flood and crossing studies pass. [sea-state.mjs](../web/qa/sea-state.mjs) and [sea-matrix.mjs](../web/qa/sea-matrix.mjs) provide the numbers and the 36 frames. The sun is capped at 41°, so the matrix uses 40° for its high sun. In the baseline, the sea seen through the port toward a 15° sun has a colour saturation of about 0.09, against 0.21 for the same sea from outside. Indoor exposure is 3.0 there, against 1.54 outside. Whitecap coverage is not yet measured. The portable renderer has no open sea to measure.

### 1. Spectrum core and the ship's own sea

- Wind sea: JONSWAP with α = 0.076(U²/(Fg))^0.22, ωp = 22(g²/(UF))^(1/3), γ = 3.3, σ = 0.07 or 0.09. Donelan–Banner spreading. Swell as a second narrow spectrum with its own height, period and heading.
- Convert S(ω,θ) to bins with dω/dk/k and Δk². Zero the DC bins. Keep bands disjoint, with each cascade ending at k = 12π/L of the next. Start from the current three patches and test a fourth longer one near 1 km for swell.
- Wind changes: store an amplitude per bin and relax it toward the target with a time constant that is short for ripples and long near the peak. Phases never depend on wind, so nothing pops. A turn of the wind moves energy between bins. Old sea decays as swell. Compress real growth times to 1 to 3 minutes and keep an instant "established sea" for presets.
- CPU mirror: evaluate the same bins on the CPU for every wavelength down to about 8 m. Invert the horizontal displacement with three or four fixed-point steps. Feed [hydro.js](../web/src/hydro.js) from it. Filter out waves much shorter than the beam.

**Exit:** wave height matches the Beaufort targets within a stated tolerance at three wind speeds and is unchanged across FFT resolutions. CPU and GPU heights agree point for point in a test. The existing hydro, sea-trial and flood tests pass or change with a recorded reason.

**Status:** done on desktop in [spectrum.js](../web/src/spectrum.js). Measured after the change:

| Wind | Height | Target | Energy peak |
| --- | --- | --- | --- |
| 13 kn | 1.02 m | 1 m | 30 m |
| 19 kn | 1.80 m | 2 m | 30 m |
| 25 kn | 2.79 m | 3 m | 69 m |
| 31 kn | 3.94 m | 4 m | 114 m |
| 38 kn | 5.54 m | 5.5 m | 136 m |

- Patches are 1500, 210 and 20 m, each handing over at its sixth harmonic. Three cascades were kept. The strongest gale bin now sits at the eleventh harmonic of the long patch, where it was the second. The peak column is the single strongest bin of one random draw, so it is noisy.
- The default fetch is fitted so heights follow the Beaufort table and is capped at the fully developed sea. `spec.fetch` overrides it. Swell has its own height, wavelength and heading in `spec` and is scaled to its stated height. No control for swell heading exists in the viewer yet.
- Wind changes relax each bin with a time constant from 1.5 s for ripples to 40 s for the longest waves, uploaded ten times a second. A paused, fixed-step or capture view still switches at once. Presets also transition when the viewer is running.
- The ship samples the whole long patch and the middle patch down to 13 m waves, where the plan asked for 8 m. Grids are rebuilt ten times a second and blended in time. Measured cost is about 0.4 ms per frame at 60 fps, with a worst error of 3 cm against an exact sum in a 2.8 m sea.
- Resolved slope variance is still 0.025 to 0.04, below the Cox–Munk targets. The hand-tuned short-wave boost was removed and phase 2 adds the missing variance as roughness.
- Whitecaps are sparser at 29 knots than before. The Jacobian thresholds were not retuned. Phase 5 calibrates them.
- The Node suite takes about a minute longer, because each new sample time builds two grids.
- The sea is not compared across FFT resolutions. The resolution is fixed at 256.

### 2. Slopes and light on the water

- Store slope second moments beside the derivatives and mipmap them with the means. Per cascade, covariance is the mean of squares minus the square of means. Sum cascades. Add the capillaries the spectrum does not resolve as max(0, Cox–Munk variance − resolved variance), and a capped screen-derivative term.
- Sun: Gaussian slope density p at the half-vector slope, radiance = E_sun · F · p / (4 cosθv cos⁴θh (1 + Λv + Λl)), Schlick F with F0 0.02, Smith Λ for a Gaussian surface. p is a slope density. Do not mix it with a normal-space lobe.
- Sky: mean Fresnel 0.02 + 0.98(1 − cosθv)^(5 exp(−2.69σv)) / (1 + 22.7σv^1.5), a sky lookup filtered by slope spread, never black below the horizon.
- Body: one (1 − F) weighting, deep colour times downwelling light, plus crest scatter toward the sun.
- Retire `W.rough`, both distance ramps, the halo and the 0.47 gain in the same change.

**Exit:** toward the sun at 3° and 15°, troughs keep the body colour and crests carry the glitter. Away from the sun the sea is unchanged in tone. The far sea converges to a sheen without shimmer in motion.

**Status:** done on desktop. The roughness formula, both distance ramps, the low-sun halo and the 0.47 gain are gone from [ocean.js](../web/src/ocean.js).

- Slope variance per pixel comes from the spectrum, not from new textures. The sea material is close to the limit of 16 sampled textures, so [spectrum.js](../web/src/spectrum.js) tabulates the slope variance each patch loses at each mip level and the shader reads the table by filter footprint. This is the average for the sea state and does not vary from place to place. The table is split into slopes along the wind and across it, and the sun term uses both, so glitter is wider along the wind. In the matrix the split changes the frames very little.
- Ripples the patches cannot hold are added from Cox and Munk, 0.00316 U along the wind and 0.003 + 0.00192 U across it, less what the spectrum carries on each axis. Below about 6 kn the spectrum with its swell already exceeds the measured slope along the wind, so no ripple is added there.
- The sun term is the Gaussian slope density with Smith shadowing. `sunC` is treated as irradiance, which matches the foam's Lambert term.
- In the matrix the sun path is broader and more solid near the camera, and at a 40° sun it now reaches the horizon. Clipped pixels toward a 15° sun rose from 2% to 4%. The view through the port is unchanged in saturation. That needs phase 3.
- Near the camera the glitter is a smooth patch with little sparkle. Real ripples there are below a pixel too. Discrete glints are the published answer and are not done.
- At 29 kn under a 40° sun the glitter is now a broad pale sheet across much of the near sea. That follows from the measured slopes, but it has less sparkle than before and waits on the glints below.
- Checks with the final shader: lint, build, 62 Node tests, the four smoke tests, the underway quick, tow, flood and crossing studies and the 36-frame matrix all pass. Stills of the distant sea show no speckle. Shimmer in motion has not been measured. A first attempt at fixed-step frames spaced them too far apart to judge.

**Glints, done.** In [ocean.js](../web/src/ocean.js) as described below, at 150 facets per m², set by eye. A clip at 14 kn shows frames that follow one another without boiling, and the far sea changes least from frame to frame. The cost has not been measured.

**Glints as researched.** The published glint methods cost several hundred shader operations per pixel or need a lookup texture, so the plan is a small routine of our own after Zirr and Kaplanyan 2016 and Deliot and Belcour 2023.

- Multiply the smooth sun term by k / λ. λ is the expected number of glinting facets in a cell, cell area × facet density × the slope probability already computed. k is a random count with that mean. The average stays equal to the smooth lobe, and the far sea turns smooth as λ grows.
- Cells are fixed to the undisplaced water in metres, never to the screen. Cell size follows the pixel footprint, with two neighbouring sizes blended.
- Each cell redraws about ten times a second on its own phase. Lynch et al. 2011 measured glint lifetimes under 10 ms, so real glints are unrelated from frame to frame. The slower rate is a choice for looks.
- Facet density is a look control. The figure of about 77 per m² comes second-hand and was not checked against Longuet-Higgins 1960.
- Expected cost is 70 to 100 operations for two cell sizes. This is an estimate.
- Tune by eye for single bright pixels at the edge of the glitter, square cells near the camera and shimmer at grazing angles. Check that the frame average is unchanged.

### 3. One light scale

- Derive sun colour, sun irradiance and sky irradiance from the existing scattering tables in [atmos.js](../web/src/atmos.js) so that the sun-to-sky ratio comes out near 4 to 5 at high sun and near 9 late in the day. Put the result on one scale shared by the ship, the sea and the interiors.
- Set exposure from one metered value. Replace the indoor multiplier with separate indoor and outdoor metering and a local compression of blurred log-luminance, so a port shows a sea that is bright but not white.
- This phase also decides the interior balance. Re-run the gun-bay captures and retire the fixed floors that keep 32 to 48% of daylight with every port shut.

**Status:** partly done on desktop.

- Done: the aerosol load. The model ran at an optical depth of 0.008. At that value the sky gave half the measured light and sunlit ground was 9.8 times its shadow at a 40° sun. `SEA_AIR` in [atmos.js](../web/src/atmos.js) now sets 0.075. Direct sun and sky light then match the measured fits within 12% and 25% from 15° to 40°, and [daylight-test.mjs](../web/qa/daylight-test.mjs) holds them there. The sky is brighter, the sun has a wide aureole and the sunset is softer and dimmer. This changes every outdoor view and is one constant to revert.
- Done: local exposure, by a simpler route than the bilateral grid below. Below decks the sea and sky are drawn darker by three quarters of the indoor exposure gain (`S.eye` in [sky.js](../web/src/sky.js)). It costs nothing and cannot halo. It does not hold back sunlit timber seen through a port or the sun patch on the deck.
- Result: the sea through the entry port gained little colour, 0.25 to 0.28 against 0.47 from outside at a 15° sun behind the camera. Most of the pallor is the grazing view toward the horizon, which exposure cannot change.
- Done: the fixed floors. Four terms in [ship.js](../web/src/ship.js) kept 32 to 48% of a battery's daylight with every lid shut. They now share one value, `SHUT`, at 14%, for light down the hatchways. That figure is a judgement. The open-port view is unchanged. A fifth term that keeps the central aisle lit under the boat deck was left alone.
- Checked: the ship's sun and sky light. The sun lamp takes the atmosphere's sun colour and the surroundings are the sky itself, so both are on the model's scale by construction. Below about 30° the ship's sun was also tinted warmer by hand in [main.js](../web/src/main.js), up to 29% more red and 45% less blue, while the sea's sun was not. The atmosphere already reddens the low sun, so the tint counted it twice. It is removed.
- Not done: exposure from EV100 and any change to the portable renderer.

**Research for this phase.** [atmos.js](../web/src/atmos.js) already follows Hillaire 2020 on the CPU, so the model stays. The work is to check it and put its output on one scale.

- Check the aerosol. The reference code's value gives a vertical optical depth near 0.005, too clean for sea air. About 0.1 suits a clear day and 0.3 a hazy one.
- Check the sun and sky against a measured fit (SERI TR-254-1703): direct sun 127.5 exp(−0.21 / sin h) klx and sky on a horizontal surface 0.8 + 15.5 √(sin h) klx. The value 0.21 is from memory.

| Sun elevation | Direct sun, klx | Sky, klx | Sun to sky on a horizontal surface |
|---|---|---|---|
| 3° | 2.3 | 4.4 | 0.03 |
| 15° | 57 | 8.7 | 1.7 |
| 40° | 92 | 13 | 4.5 |
| 60° | 100 | 15 | 5.7 |

- These ratios fall toward sunset. The figure of 9 late in the day in the first bullet above is wrong for a horizontal surface and should be dropped.
- Set the base exposure from the atmosphere's total illuminance, EV100 = log2(E / 2.5), with one user bias. That gives about 14.8 at 40° and 13.2 at 15°.
- Before any exposure work, view the sea through a port at a quarter exposure. If it is pale there, the cause is reflection or haze and exposure cannot fix it.
- Local exposure: a bilateral grid of log-luminance at about 240 × 135 in eight slices two stops apart, blurred, then read per pixel to pull bright regions down before AgX. Unreal and Ghost of Tsushima use this. A plain blur leaves halos round the port frames. Expected cost is three or four small passes. This is an estimate.
- Proposed targets before the tone curve, in stops from middle grey: interior −2.5 to −1.5, sea through a port +0.3 to +1.3, sky through a port +1.5 to +2.5, glints +4 or more, open deck about 0. These are our own proposals. Photographers quote a window one to two stops over the room, with no standard.
- three.js AgX has no look control. If the sea is still pale after local exposure, a mild look after the curve is the next step.
- Portable path: a smaller grid, one blur and the existing fixed exposure. Half-float targets need `EXT_color_buffer_float`.

**Exit:** a sunlit deck patch is several times its shadow under a clear noon sky. The sea through the entry port holds colour at the same exposure as the bay. Exterior gallery views are reviewed side by side.

### 4. Wind you can see

- Build the wind field and remove the other four wind definitions.
- Water: local wind changes the unresolved slope variance and the whitecap threshold. Cat's paws darken through reflection alone. Gravity waves follow only the smoothed mean wind. Ripples respond in seconds, whitecaps in tens of seconds.
- Sails and flags sample the same field per mast, scaled with height as (z/10)^0.12.
- Shadow: a tapered deficit along apparent wind behind the sails and a calmer patch in the hull's lee. No published figure covers a square-rigger. Tune by eye and say so.

**Exit:** a gust crossing the water reaches the sails when it reaches the ship. The table's cues read correctly at forces 2, 4, 6 and 8.

**Status:** the field, the ship and the water's ripples are done on desktop. The rest is not started.

- [wind.js](../web/src/wind.js) defines the gust field as two sizes of smooth cells, 400 by 200 m and 80 by 40 m, carried downwind at the mean wind speed. The factor spans 0.78 to 1.22, the range of the sine waves it replaces, so the ship's handling is not changed. The planned 0.65 to 1.35 was not tried under sail, and the sailing trials do not exercise gusts. It is computed from integers, not a texture, because the sea material has no texture slots to spare, and the shader repeats the same arithmetic.
- The simulation samples the field at the ship in place of its three sine waves. Sail force, apparent wind, flags, the wind readout and the sound of gusts already followed that one value, so they now follow the field.
- The water adds or removes ripple slope under each gust by the Cox and Munk rate. In light wind this shows as faint bands. The strength has not been compared with and without, so treat the look as unproven.
- The water to leeward of the ship is sheltered: 70% of the wind is taken just behind her and it returns over about 90 m. Both figures are set by eye.
- Measured with the ripple term on and off, the gusts and the lee patch change the frame by one or two levels in 255 from deck height and less from above. They are physically scaled and nearly invisible. Real cat's paws show because ripples vanish altogether in a lull below about 3 m/s, which this linear rate does not model.
- Presets now show an established sea at once. Moving a slider still grows or decays the sea over up to 40 seconds.
- Not done: direction wobble in the field, local whitecap thresholds, per-mast sampling with height, the wind shadow on the sails themselves, and the storm's own gust formula in [tempest.js](../web/src/tempest.js).

### 5. Foam and whitecaps

- Whitecaps from the folding Jacobian, with the threshold calibrated so coverage follows W = 3.84×10⁻⁶ U^3.41 up to about force 8 and is art-capped above.
- Foam lives in world-anchored maps that decay, drift downwind and stretch into streaks about 10:1 along the wind, faint at force 6 and clear from force 7. Filter coverage at distance from the mipmapped Jacobian mean and variance.
- Spindrift spawns only at foamy crests from about 10 m/s.
- Wakes feed the same coverage and roughness inputs. Remove the stacked noise lookups they replace.

**Exit:** measured coverage tracks the table. Foam does not swim with the camera or pop on a wind change.

**Status:** whitecap coverage done on desktop. The rest is not started.

- Foam now reaches full strength eight times as fast once a crest folds past its threshold, so whitecaps are hard-edged and sit on the crests.
- The threshold is a table by wind speed, solved so that the fraction of sea under foam seen from above follows Monahan from 19 to 38 kn. Measured with the dev-only `?waterDebug=white` view, which counts pixels where foam covers at least 0.4 of the surface. Coverage was 0.7, 3.0, 1.9, 5.9 and 12.2% at 19, 25, 29, 33 and 38 kn against 0.9, 2.3, 3.9, 6.0 and 9.7%. Single runs vary by about a factor of two.
- Raising the threshold alone is the wrong lever. It spreads a thin sheet of foam over the whole sea, which a paused frame shows as a white ocean.
- Below about 12 kn there are no whitecaps. An older gate on foam amount removes them.
- A paused view shows only the foam of that instant, without the trails a running sea leaves.

### 6. The ship in the sea

Order: hull asset and cut-out, dispersive window with obstruction, source-matched atlas and blend, three-channel history, shelter, spray.

- Cut-out: transform each water fragment into hull space and discard inside the half-breadth. Keep gunport flooding as an explicit exception. Apply the same test to particles.
- Window: keep the exact per-mode update already in dispersive.js. Drive it from the hull's normal velocity relative to the water, with finite-width sources. Apply a smoothed hull mask to height and potential after each step and add an absorbing border. Snap the window to whole cells.
- History: foam, bubbles and slick with separate lifetimes. The slick calms the short cascades. Published widths and lifetimes are for powered ships. Start well below them.
- Shelter: attenuate each ambient cascade down-wave by about exp(−k·draught), fading with distance. A 10 m wave is nearly blocked and an 80 m swell mostly passes. This is our own approximation.
- Spray and wet line: per hull station, emit when the relative normal velocity passes a threshold and keep a decaying wetness height.
- Do not feed the ship's own waves back into its motion. Add a per-speed sinkage and trim table if wanted.

**Exit:** the wake keeps its shape through a full turn. No water inside the hull from any camera aboard. The kelvin, wake and underway checks pass against the new source.

### 7. The same sea on phones and headsets

- Fragment-shader FFT with the same spectrum and seeds, two cascades at 128², after checking float render-target support. Fall back to the CPU mirror's long waves on a displaced mesh where it is missing.
- Hull motion from the CPU mirror. Remove the three-sine model.
- Gusts as two scrolled samples of the shared wind texture modulating normal strength and roughness.

**Exit:** at the same wind, heading and time, desktop and portable show the same long waves and the hull rides them the same way. Frame time is measured on physical devices or marked untested.

## Beaufort targets

Wind in m/s. Heights are probable and maximum in metres for a developed open sea. Whitecap fraction and mean-square slope are formula values at the midpoint. Rows above force 9 are extrapolated.

| Force | Wind | Height | Whitecaps % | Slope variance | Cue |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.3–1.5 | 0.1 / 0.1 | 0 | 0.008 | Scaly ripples in patches |
| 2 | 1.6–3.3 | 0.2 / 0.3 | <0.01 | 0.016 | Glassy wavelets, distinct cat's paws |
| 3 | 3.4–5.4 | 0.6 / 1 | 0.06 | 0.026 | First crests, scattered whitecaps |
| 4 | 5.5–7.9 | 1 / 1.5 | 0.25 | 0.037 | Frequent whitecaps |
| 5 | 8–10.7 | 2 / 2.5 | 0.8 | 0.051 | Many whitecaps, some spray |
| 6 | 10.8–13.8 | 3 / 4 | 2 | 0.066 | Extensive crests, light spray |
| 7 | 13.9–17.1 | 4 / 5.5 | 4.4 | 0.082 | Heaped sea, streaks, spindrift begins |
| 8 | 17.2–20.7 | 5.5 / 7.5 | 9 | 0.100 | Well-marked streaks, crest edges blow off |
| 9 | 20.8–24.4 | 7 / 10 | 16 | 0.119 | Dense streaks, rolling crests |

The viewer's presets top out near 40 knots. Run `node qa/sea-state.mjs` from web for the current numbers. Measured at the start of this plan:

| Wind | Height now | Target | Resolved slope variance | Target | Energy peak |
| --- | --- | --- | --- | --- | --- |
| 8 kn | 0.37 m | 0.6 m | 0.018 | 0.026 | 10 m |
| 13 kn | 1.02 m | 1 m | 0.027 | 0.037 | 40 m |
| 19 kn | 2.01 m | 2 m | 0.036 | 0.051 | 79 m |
| 25 kn | 3.19 m | 3 m | 0.038 | 0.066 | 199 m |
| 31 kn | 3.88 m | 4 m | 0.039 | 0.082 | 199 m |
| 38 kn | 4.13 m | 5.5 m | 0.039 | 0.100 | 199 m |

Heights already sit near the targets from 13 to 31 knots. Three faults show in the numbers. Resolved slope variance stops growing near 0.04, so the short waves that carry glitter and wind are missing above force 5. From 25 knots the energy peak sits at 199 m, the second bin of the 397 m patch, so the dominant gale wave is two bins wide and tiles. A swell setting of 1 adds 0.147 m² where the formula intends 0.067, because the swell is narrower than one bin and a few random bins set its height.

## Budgets and gates

- Keep the wake plan's gates: at most 10% added GPU p95 and 16 MiB added desktop memory per phase, measured on the same idle machine with alternating runs. Slope moments add one texture set per cascade. A fourth cascade adds about a third to FFT cost.
- Count removed passes and buffers as well as added ones. Phase 6 should remove the shallow-water grid's wave role and phase 5 the stacked foam lookups.
- No new runtime dependency. Port the small parts needed and credit them. Record licences in [THIRD_PARTY.md](../THIRD_PARTY.md) before any ported code lands.
- Blind review for look, as in the [interior plan](interior-plan.md). A generated study can guide colour and surface character. It cannot be evidence for wave or shadow shape.

## Pitfalls

- Counting a band twice between cascades, or a wake twice between atlas, window and bow mesh.
- Leaving the halo or distance roughness in beside filtered variance.
- Dropping dω/dk/k or Δk² when filling bins. Check wave height across resolutions.
- Too much choppiness in a gale folds crests inside out.
- Large time values lose float precision. Wrap phases.
- CPU and GPU drifting apart through different generators, bin order or FFT sign.
- Glitter peaks overflowing half floats or firing bloom. Pre-expose and clamp.
- Sun or sky terms unoccluded near the hull make the water glow under the ship.
- Motorboat foam behind a sailing hull.

## Known issues

- **Wake foam blotches: the wake's foam now comes from the water.** The blotches were the wake's drawing, which cut foam out of smooth noise, on sources that were shapes drawn round the hull. See [the wake plan](wake-plan.md#wake-foam-from-the-water) for the rebuild and its acceptance scenes. Whitecaps are untouched. What remains: at 9 kn white water still lies a length astern, brighter than the lane target allows; the cost against the old wake has not been timed; and a turning course is untested.
- **Gusts and the lee patch barely show on the water.** See phase 4.
- **A paused view shows few whitecaps.** See phase 5.

## Decisions taken

The maintainer asked for these to be settled toward realism.

1. **Order.** Light first, then wind and foam. Done in that order.
2. **Fourth cascade.** Not added. Three patches hold the Beaufort heights and the ship's motion, and tiling has not shown in the captures.
3. **Sea state versus sailability.** The fetch-limited spectrum stays. Its wave heights already follow the Beaufort table up to force 8, and the sailing trials pass with them. The worst case is a 14.5° roll lying beam-on in a 38 kn gale, inside the 25° limit.
4. **Atmosphere.** The existing model stays, with a sea-air aerosol load that matches measured daylight.
5. **Low-sun tint.** Removed from the ship, so she and the sea take the same sunlight.
6. **Gust range.** 0.78 to 1.22, as before. The wider range was not tried under sail.

## Where this stands

Phases 0 to 2 are done on desktop. Phases 3 to 5 are done in part, as each section records. Still to do:

- **Phase 3:** exposure from the atmosphere's total light, and the bilateral-grid local exposure if the per-surface version proves too weak.
- **Phase 4:** the items listed there, and a non-linear ripple response so that lulls read on the water.
- **Phase 5:** foam streaks along the wind, spindrift, and wake foam on the same system.
- **Phase 6:** not started.
- **Phase 7:** not started. The portable renderer still has no open sea.
- The shader cost of the glints and gust cells has not been measured.

## Sources

Opened and read unless marked. *Snippet* means seen only in search results. *Unopened* means the file could not be fetched.

**Code**
- [web-ocean](https://github.com/noniv/web-ocean), MIT, © 2026 Maksymilian Dendura. WebGPU. Six cascades, slope moments, glitter, sky, foam maps, post. No ships. Primary reference for phases 1, 2 and 5.
- [poseidon](https://github.com/owenyuwono/poseidon), MIT. three.js TSL ocean with Horvath spectra and Monahan-targeted foam.
- [clean-room-fft-ocean](https://github.com/booherbg/clean-room-fft-ocean), MIT. three.js WebGL 2 fragment FFT with hull readback. Reference for phase 7.
- [FFT-Ocean](https://github.com/gasgiant/FFT-Ocean), MIT, and [GodotOceanWaves](https://github.com/2Retr0/GodotOceanWaves), MIT. Band splits, foam growth and decay.
- [Brunetons-Ocean](https://github.com/Scrawk/Brunetons-Ocean), BSD-3. Unity port of the 2010 lighting. Its azimuth variance looks wrong. Use the formula in phase 2.
- [UnrealEngineSkyAtmosphere](https://github.com/sebh/UnrealEngineSkyAtmosphere), MIT per listing. Atmosphere constants.
- [NeumannKelvin.jl](https://github.com/weymouth/NeumannKelvin.jl), MIT. Offline check of wake amplitude from our hull.
- [Exposure fusion demo](https://bartwronski.com/2022/02/28/exposure-fusion-local-tonemapping-for-real-time-rendering/), public domain. Local exposure for ports.
- [Zirr and Kaplanyan glint shader](http://alphanew.net/releases/glints/shading.txt), CC BY 3.0, © 2016 NVIDIA Corporation. Read for the method. Nothing copied.
- [Open Water](https://github.com/Leonxlnx/open-water), MIT, © 2026 Leonxlnx. WebGL 2 ocean with a per-cell Poisson glint count. Nothing copied.
- [webgpu-sky-atmosphere](https://github.com/JolifantoBambla/webgpu-sky-atmosphere), MIT, © 2024 Lukas Herzberger. Second reference for the atmosphere.
- [whitecaps](https://github.com/jdupuy/whitecaps). No licence stated. Reimplement from the paper.

**Papers and talks**
- Tessendorf, [Simulating Ocean Water](https://jtessen.people.clemson.edu/reports/papers_files/coursenotes2004.pdf) and [eWave](https://jtessen.people.clemson.edu/reports/papers_files/ewavealgorithm.pdf).
- Horvath 2015, [Empirical directional wave spectra for computer graphics](https://doi.org/10.1145/2791261.2791267). Some signs were lost in extraction.
- Bruneton, Neyret and Holzschuch 2010, [Real-time Realistic Ocean Lighting](https://artis.inrialpes.fr/Publications/2010/BNH10/index.php). *Unopened*. Formulas taken from two ports.
- Dupuy and Bruneton 2012, [Real-time animation and rendering of ocean whitecaps](https://liris.cnrs.fr/Documents/Liris-5812.pdf). Dupuy 2014, [LEADR course slides](https://blog.selfshadow.com/publications/s2014-shading-course/dupuy/s2014_pbs_leadr_slides.pdf).
- Cox and Munk 1954, slope statistics. *Snippet*, with [a recent check](https://arxiv.org/abs/2210.05456). Monahan and O'Muircheartaigh 1980, whitecap fraction. *Snippet*.
- Jeschke and Wojtan 2023, [Generalizing Shallow Water Simulations with Dispersive Surface Waves](https://research-explorer.ista.ac.at/download/14240/14725/2023_ACMToG_Jeschke.pdf). In deep water it reduces to eWave.
- Rabaud and Moisy 2013, [Ship wakes: Kelvin or Mach angle?](https://ar5iv.arxiv.org/html/1304.2653)
- [Arc Blanc 2025](https://arxiv.org/pdf/2503.03326). Excludes a body's own waves from its motion to avoid divergence.
- Ang et al. 2018, [The Technical Art of Sea of Thieves](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf). No wake or gust method.
- [Interactive Water Simulation in Atlas](https://gpuopen.com/gdc-presentations/2019/gdc-2019-agtd6-interactive-water-simulation-in-atlas.pdf), GDC 2019. *Unopened*. The closest production match. Read it by hand before phase 6.
- [Filament documentation](https://google.github.io/filament/main/filament.html). Sun and sky illuminance through a clear day, exposure from EV100.
- Zirr and Kaplanyan 2016, [Real-time Rendering of Procedural Multiscale Materials](https://research.nvidia.com/publication/2016-02_real-time-rendering-procedural-multiscale-materials). Deliot and Belcour 2023, [Real-Time Rendering of Glinty Appearances](https://arxiv.org/abs/2306.05051).
- Lynch, Dearborn and Lock 2011, [Glitter and glints on water](https://csuohio.elsevierpure.com/ws/portalfiles/portal/39955766/Glitter%20and%20Glints%20on%20Water.pdf). Glint lifetimes and clustering.
- [SERI TR-254-1703](https://www.osti.gov/servlets/purl/5761122). Fits for direct and sky illuminance against sun elevation.
- [Unreal local exposure](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine) and Patry 2021, [Ghost of Tsushima](https://www.advances.realtimerendering.com/s2021/jpatry_advances2021/index.html). Bilateral-grid local exposure.
- [Coastal Engineering Manual II-2](https://coastalengineeringmanual.tpub.com/Part-II-Chap2/Part-II-Chap20049.htm). Fetch and duration growth. Text was garbled.
- [Beaufort scale wave heights](https://www.rmets.org/metmatters/beaufort-scale), Royal Meteorological Society.

Nothing published was found for real-time lee sheltering, wind shadow behind a square rig, or cheap spindrift. Those parts are this project's own approximations and should be labelled so in code.
