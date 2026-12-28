# HMS Victory underway | Rendering plan

**Goal** — Make the ship feel heavy, moving through the same water and light as its surroundings. Preserve the appearance of Victory, the walking experience, portable rendering and the existing controls.

## Hull waves

[The offline solver](../scripts/kelvin.py) uses the project's measured half-breadths. It solves source strengths on submerged panels and their mirror images in a rigid lid, then applies a linear deep-water correction in Fourier space. It includes a bounded Bernoulli adjustment and a soft limiter near narrow ends. This is a one-way rendering approximation. Wave pressure is not fed back to the panels. It does not predict resistance, overturning or stability.

From the repo root run `python scripts/kelvin.py <new-folder> --pilot` with NumPy and SciPy. Inspect `tow.npy` at 6.5 knots. Omit `--pilot` for the full bake. Compare the new `kelvin.bin` with the shipped version in `web/public/ship` before replacing it. Each 512 by 256 slice covers x from −96 to +31.75 m and z from −32 to +31.75 m. A value of 128 is zero. Red is elevation over ±1.25 m. Green, blue and alpha encode changes over ±0.5 m for 0.085 heel slope, 0.35 m sinkage and 0.012 trim slope. Corrections are linearized and clamped. The speed schedule is shared by the [sampling code](../web/src/kelvin.js) and the bake. Below 3 knots the response decays quadratically. Above 12 knots it is held at the endpoint.

[WebGPU](../web/src/dispersive.js) adds a 128 m moving window with a 128 by 128 inverse FFT. Height and potential evolve with angular frequency √(g|k|). The old spectrum translates with the window origin, while new impulses follow acceleration, pitch, heave, roll, impact and yaw. These sources are approximate. Exponential damping and edge fades limit wraparound. The independent shallow-water patch still supplies local shear and splashing. CPU spray and wet timber sample the steady field directly. Portable WebGL samples the same atlas on a mesh concentrated near the ship and omits the extra FFT.

From `web`, run `node qa/underway.mjs <new-folder> --tow` for the nine fixed-camera views. This isolates the baked field at the design waterline. Wind sea, foam and particles are suppressed. The sails and sky remain illustrative. Check the height of the shoulders, the transverse spacing behind the rudder and both sides for seams. Follow with the full normal sailing sequence and `--profile` serially. A device loss invalidates timing. The browser harness reads back transient energy and checks the imaginary residual. The Node suite checks the shipped field, including its 6.5-knot transverse wavelength and symmetry.

### Spray and free wave checks

The steady field remains unchanged at the hull. Away from contact, two crossing phases offset the sampling position by at most 0.67 m longitudinally and 0.52 m laterally and vary the amplitude by up to 28%. This is visual modulation, not a current solver. WebGPU adds fine slopes where the ship disturbs the surface, even with white water off. A calm tow therefore tests the rendered wake. Use the numerical field for a strictly steady reference.

Spray uses the velocity projected into each eye to orient a tapered strip. Review it against dark planking in all four normal bow frames and under heavy impacts. Verify that the strip still faces the camera, with fine glints and visible water at the root. The dedicated velocity attribute adds 31,200 bytes at full capacity. It shares the existing draw. Compare against [Rare’s water demonstration](https://www.youtube.com/watch?v=9nxlmCq4220) for broken highlights and L’Hermione for spray density.

Run `python scripts/wake_audit.py <before> <after>` on matching pairs of normal studies and separately on matching pairs of tow studies. The first normal bow view reports the brightest 16-pixel square and the number of glints against a fixed strip of dark hull. The calm views report correlation alongside contrast. Inspect the crops too. A low score can also mean excess noise or missing spray.

Design references include [Tessendorf’s eWave notes](https://jtessen.people.clemson.edu/reports/index.html), [dispersive surface waves](https://research.nvidia.com/labs/prl/shallow-water-simulation/) and [NeumannKelvin’s hull example](https://github.com/weymouth/NeumannKelvin.jl). The solver and shaders here are original implementations. [L’Hermione underway](https://www.youtube.com/watch?v=FwKsH3n4-9s&t=25s) provides qualitative guidance about where white water persists. Her hull, loading and speed differ.

## Sea trials

From `web` use these checks when changing ship motion, weather, deck cameras or water materials.

- `npm test` checks loaded equilibrium, response to a sloping surface, propagation direction, wave energy and clearance on two short routes.
- `node qa/sea-trials.mjs --matrix` prints 37 simulated voyages. Each samples 60 seconds at 20 Hz after 15 seconds of settling. The matrix holds heading and forward speed fixed, with a prescribed heel term. Angles for heading and wave direction are radians, peak roll and pitch are degrees, ship speed is m/s and wind is knots. Vertical clearances are metres. Check the raised gangways, weather deck and all 30 lower gunport sills. Negative sill or gangway clearance is a warning about exposure. Add `--coupled` to include intake and drainage during settling and measurement, assert conservation each step and feed added weight back to the hull. Volumes are cubic metres. Solver time is the mean in milliseconds per update.
- Run `node qa/underway.mjs <new-folder> --flood` for a 1280 × 720 Chrome WebGPU check. Add `--film` to export a 20 fps sequence. The first 100 film frames force immersion to isolate lid travel and drainage. The next 140 use the free hull in a gale. Compare the 2.06 m forced draft offset with the lids shut and open. Check the lower battery, hold and both ends. GPU probes use the measured breadth grid 10 cm inside the skin and 1 m outside. These test the shader against the table, not the accuracy of the table itself.
- In standard mode each of 88 hinged ports samples the long waves at its moving sill. Water is stored by gun bay. The finite opening, 8 m² effective bay area, cross-deck threshold, non-return drains and 47 L/s combined pump rate are modelling assumptions. Wetting and foam stay on existing planking. Load feedback caps at 45 cm extra draft and 0.09 radian list contribution. The crew orders the lids shut after at least 4 m³ has entered since closure with over 2 m³ still on deck. You can reopen them. The forced immersion fixture disables this response. No capsize or damage model. Short spray, hatch cascades and crew actions do not add to the balance. Portable mode uses the measured hull mask without the battery solver.
- `node qa/underway.mjs <new-folder> --crossing` replays the starboard gangway from 10 to 15 seconds at 24 fps after a switch to 38 kn wind and 2.65 m swell from the preset. It samples the WebGPU displacement shader at the moving eye, including the short waves and local patch. Readback happens only in this test. Fail below 20 cm of clearance, on unexpected submersion, or if the horizontal inversion residual reaches 20 cm. This samples the shader surface before rasterization.
- Review a side view as well as the deck. The pressure response integrates paired immersion samples at the loaded waterplane stations, using effective inertia and damping. The wind spectrum uses an assumed limited fetch. These approximations target a convincing motion envelope and are not validated hydrostatic predictions. The drainage locations and flow rates are illustrative.


Use the scale, transmitted light and motion in [Rare’s SIGGRAPH talk](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf) as a visual benchmark. Keep natural sea colours and check the ship from the deck as well as from a distance.

From web, run `node qa/underway.mjs <new-folder> --sea` on a WebGPU machine. Compare the 21 fixed-step frames in daylight, low sun and gale conditions. Check the horizon against the rails, the width of the sun path, cloud shadows on sail and sea, and the transition below the surface. The gangway is outside despite its middle-deck address. The underwater camera approximates sky refraction and depth absorption. It does not trace rays through submerged geometry.

Use `--profile --heavy` separately with the same GPU, viewport and background workload. Compare median and p95 frame times across multiple runs. A fixed-step video does not measure real-time playback.

## Breaking water at the bow

In medium and high WebGPU settings, both sides share one transparent draw (4,096 triangles). Each row of the curl samples the same displacement and local pressure field as the sea. The edges extend into the surface. A changing mask breaks the lip into short sections. A close camera sees ballistic drops and slower mist from the existing particle pool. The emission rate follows immersion and relative rise, with extra weight near the stem. The effect fades from 52 to 88 m and the mesh is culled beyond 100 m from the bow. The portable renderer keeps its existing water.

Check frames 03, 09, 10, 12 and 14 in the underway replay. Look for daylight under the lip, spray hanging in space and repetitive arcs. Frame 02 checks distant culling. The [L’Hermione sailing footage](https://www.youtube.com/watch?v=FwKsH3n4-9s) is useful for comparing the low, intermittent wash. The two ships differ in hull shape and displacement. This is a surface and particle approximation, with no volume conservation or two-way coupling to ship motion.

For rough water add `--heavy` to capture just the bow cameras in 29 kn wind from 295° and 2.1 m swell. Combine with `--profile` for a fixed bow benchmark. Compare spray against the dark hull over successive impacts. Each particle group has 14 small beads on a mipmapped mask, with two groups per launch and a wider fan on steep impacts. Check for repeated clusters and an unbroken white stripe at the stem. The [North Atlantic trawler sequence around 00:29](https://www.youtube.com/watch?v=Jno2DawFSfg&t=29s) illustrates the timing of a hard impact and the dispersal that follows. Avoid scaling the splash directly from that vessel.

## Wake foam from the water

Wake foam used to come from shapes drawn round the hull: a rim, a bow arm, a stern trail and a core, each a Gaussian in ship coordinates. Drawn foam reads as drawn. Crest, Unity's HDRP water and Atlas all take foam from where the simulated surface breaks or shears, carry it with the flow and draw it by one rule. This follows them. Nothing was copied from any of them.

- **Sources.** In the wake maps, foam appears where the ship's steady wave field and the middle band of the sea together stand steeper than a slope of 0.3, reaching full strength at 0.6, provided the ship's own wave contributes a slope of at least 0.1. That marks the bow shoulder, the diverging waves and the closure astern, and a passing sea makes it come and go. The local shallow-water patch adds foam in proportion to the shear and convergence it cannot resolve. A share of breaking foam goes under as air, and the hull's boundary layer leaves air where it closes behind the sternpost, as wide as the after body in the measured hull table.
- **Spreading.** Reed and Milgram (2002) report that a ship's turbulent wake widens as the fifth root of distance. Water a distance z off the track's centre therefore moves outward at z / 5t, with t the time since the stern passed plus four seconds. This replaces a hand-set outward push.
- **Drawing.** One rule draws all foam the ship makes. The amount is also its age: dense foam is new, sharp-edged and hides 0.9 of the water, and as it thins its edge feathers and it hides 0.35, until the last of it goes between amounts of 0.3 and 0.06. The pattern is the baked lace, laid at two sizes. Past the size of a pixel the lace fades to plain cover.
- **The lane.** Air under the surface is drawn as grey-green light scattered back up through it, weaker at a low angle. Where air remains, the finest waves lose three quarters of their slope, the middle waves a fifth and unresolved ripples 0.7 of their variance. The wide wake map is centred 95 m astern of the ship so the lane runs to about four lengths.
- **Unchanged.** The ship-wave field and its height, the wash and lip drawn against the hull, spray, and all whitecap code.

### Acceptance scenes

From `web` run `node qa/wake-profile.mjs <new-folder>` in desktop Chrome with WebGPU. It runs four fixed scenes, 90 s each at 1280 × 720 on `?render=standard`: 4.5, 6.5 and 9 kn held through a light air (6 kn of wind, swell 0.15) by the dev-only `?qa=pace` switch, and free sailing in 19 kn (swell 0.68), all with wind from 295°, time 855 and cloud 0.63. From 420 m overhead it measures, at stations astern, the band's width at half maximum, its brightness against the sea beside it and the share of bright foam, and saves eight views of each scene. The targets were written before the rebuild. They are this project's reading of Reed and Milgram and of aerial film of square riggers, not measurements.

| Target | 4.5 kn | 6.5 kn | 9 kn |
| --- | --- | --- | --- |
| No white water at 3 lengths and beyond | met | met | met |
| Lane at 1 length is 1.15 to 2.5 times the sea | 2.2 | 2.5 | 5.9, missed |
| Lane fades with distance | met | met | met |
| Band at half a length is 0.5 to 1.6 beams wide | 11 m | 8 m | 12.5 m |
| Band at 2 lengths is 1 to 1.8 times as wide | 1.3 | 2.6, missed | 2.0, missed |

White water at the stern grows with speed, and in the 19 kn scene wake foam past half a length is no brighter than the whitecaps. Both were met. Thirteen of sixteen targets were met. At 9 kn white water still reaches one length, which the source allows and the lane bound did not foresee. The width at half a length measures the narrow foam and at two lengths the wider lane of air, so their ratio overstates the spreading. The bounds were left as written.

## Implementation and replay

The local viewer includes the local water solver and rendering changes below. Run `node qa/underway.mjs <new-folder>` from `web` with desktop Chrome and WebGPU. Use an output folder outside Git. Add `--quick` for the broadside, overhead, bow and stern only. The script starts a loopback development server, freezes startup, sets the weather and seed, advances in fixed steps, and uses the viewer's own photo exporter. It records the actual speed, simulation time, exposure, camera and adapter alongside the images. The stern check rejects either a missing trail or a near-solid bright band. It measures brightness, which includes reflected sky and highlights.

For development, open `?render=standard&waterDebug=history`. Red shows surface foam and green shows bubbles. Use `fluid` for elevation and horizontal velocity. Add `&exposureDebug` to show a neutral 18% test patch and pink marks on display channels above 0.992. Other views are `crest`, `coverage`, `hull`, `height`, `slope` and `reflection`. The production build omits the debug selection. Use the regular viewer when checking the strength of spray and the color of the sea.

- **Diagnosis** — Isolating the old accumulated and instantaneous terms reproduced the white stripe with stored foam alone. The instantaneous contribution by itself was sparse.
- **Water** — Paired wave sources, a sampled turn history, two world-aligned fields, separate foam and bubble lifetimes, outward transport and hull probes replace the single persistent stripe. The extra resident wake buffers and surfaces total approximately 8 MiB over the original, excluding driver overhead. The hull responds only to incident waves. The portable renderer samples the same hull wave atlas and measured hull breadths. It shades a curved foam trail analytically.
- **Light and surface** — Refined contact occlusion, exposure response, water reflections, glints, wet paint, pane reflections, sail transmission and rope shading. Retained the existing ship-local irradiance field, atmospheric scattering, cloth fold maps and shadow filter.
- **Local flow** — Medium and high WebGPU settings add a 96 m square world-aligned grid of 256 × 256 cells. The hull drives elevation and horizontal velocity through a linear shallow-water approximation. A damping layer absorbs outgoing waves. Local currents advect both foam fields and convergence and curl replenish foam. The solver advances at most twice per frame. Two four-component float buffers and a half-float surface cost another 2.5 MiB before driver overhead. Low skips the dispatch and samples with zero weight. Portable omits the local flow grid.
- **Lighting and motion** — The bow lip deforms the water mesh. Forty-two long-wave probes maintain separate port and starboard wet marks that drain with a seven-second time constant. Rain changes roughness and color on exposed surfaces. Loose lines move with pinned ends. The optional reflection modes now use the longest two wave bands to reflect visible geometry over the existing analytic fallback. Desktop stills offer 8 or 32 samples.
- **Offline comparison** — With the Python packages `bpy` 5.3.1 and NumPy, run `python scripts/underway.py path/to/study.json new-output-directory` from the repository root. Four daylight Cycles views reuse the recorded camera offsets, field of view and aspect. The scene uses the portable mesh with its own rig pose, a separate ocean and procedural sky. Use the comparison for shape, contact and shading. It cannot establish exact hydrodynamic loads or match a particular wave phase.
- **Verification** — The capture harness reads the GPU state in development only. It rejects missing or out-of-range motion, changes while the same instant is viewed from different cameras and a frozen field after time advances. Use `node qa/underway.mjs new-output-directory --profile` separately to benchmark without capture or readback.
- **Limits** — The local solver approximates a surface layer. It does not simulate overturning volumes or feed pressure forces back into the ship. The largest perturbations hit the 0.52 m height limit. Sail motion remains procedural. The viewer uses its existing irradiance field and local lighting approximations. Test physical phones and headsets separately.

### Hybrid foam bake

The offline stage in [foam.py](../scripts/foam.py) solves for the periodic velocity field of a 384 × 384 vorticity grid over 192 steps and transports dye at 1536 × 1536. Reproduce it with `python scripts/foam.py new-foam.webp` using NumPy, SciPy and OpenCV. The flow tracer uses a 694 kB WebP (about 12 MiB as RGBA with mipmaps). Bake the independent 512 × 512 bubble walls and the foam lace with `python scripts/foam.py --cells new-rafts.webp`. The walls, in red, are two sizes of warped Voronoi cells. The lace, in green, is curving threads at three sizes, the zero lines of smooth random fields, ranked to a flat histogram so that a threshold at 1 − c covers the fraction c. Straight cell walls read as flakes once their edges were feathered. The file is lossless, because lossy WebP shares chroma between the channels, and adds 0.4 MB compressed, about 1.33 MiB decoded with mipmaps. The portable renderer keeps its procedural alternative.

From the repository root run `python scripts/wake_audit.py before-folder after-folder` on two full normal-sailing captures (NumPy and OpenCV). The tool verifies matching cameras, times, weather and sampling. It reports the largest connected area above 170, fraction above 180 and the brightest 48-pixel square on the 0–255 luma scale. Trail widths are equivalent bright widths across four fixed overhead bands, ordered from most distant to nearest. Use autocorrelation peaks as leads for visual inspection. A low peak cannot rule out stretched or repeated shapes.

The far map carries air concentration and concentration times age in seconds. Transport and dilute the two together, add one time step to the surviving air and inject new bubbles at age zero. Divide the moment by concentration to drive dispersion. Three pads the two far storage buffers to four floats per cell, adding up to 4 MiB. The near field still uses two channels. Neither field needs an extra dispatch. Spray starts along contiguous intervals at the measured waterline. Use the normal overhead capture to check dispersion, then inspect the bow and stern frames at 1.2-second intervals for repeated spray clumps and white ridges.

Visual checks use [L’Hermione sailing](https://www.youtube.com/watch?v=FwKsH3n4-9s&t=25s) for broken side wash and the persistence and breakup described in [Rare’s technical art notes](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf). Compare the trawler sequence only for impact timing.

A fixed wake movie would keep turning with the stern and would need separate footage for each sea state. Instead the GPU uses two rotated samples at different scales and phase speeds. Their motion integrates the wind vector, so changing the wind does not relocate the texture. The tile is periodic. The evolving wake has no playback loop.

The near and far fields record the vessel’s track in world space. A central plume of bubbles drifts downwind with less diffusion than the faster wash from the quarters. Incident waves, speed and pitch affect injection. Wind and swell shorten both lifetimes. Once the ship stops, old bubbles keep moving and fading. The 320 m field tapers near its edges, limiting useful trail length. The calm setting still permits residual way and swell.

At the standard replay instant, the 720 × 405 overhead check measured mean luma of 103 along the trail and 66 and 62 in the neighboring sea. This supplements the close stern crop, which alone could pass a diffuse fan of foam. The same crop measured 25.7% bright pixels after the hybrid pass. Camera and weather are fixed for both assertions.

### Measured results before the hybrid foam bake

Three 30-second stern runs per version in headless Chrome on a Blackwell GPU. The viewport was 1280 × 720 on the high preset with standard MSAA and adaptive resolution disabled. Each rendered frame advanced 0.05 simulated seconds. The numbers below are the median of three runs for each statistic. These are local development measurements and include ordinary system load.

| Metric | Original | First pass | Local flow |
| --- | ---: | ---: | ---: |
| Frame interval p50 | 16.7 ms | 16.6 ms | 6.5 ms |
| Frame interval p95 | 18.2 ms | 18.4 ms | 14.9 ms |
| GPU p50 | 10.78 ms | 11.33 ms | 6.99 ms |
| GPU p95 | 13.69 ms | 14.81 ms | 15.12 ms |
| CPU p95 | 8.5 ms | 8.7 ms | 13.6 ms |

Frame pacing changed between sessions. The three new median GPU times ranged from 6.58 to 12.05 ms. Treat these as local budget observations, with no inference of a speedup. The harness records each interval distribution in `profile.json`.

In a separate same-session comparison, eight 5.5-second windows alternated the local flow dispatch in balanced order. With all other high settings fixed, the median of four GPU medians was 6.66 ms disabled and 6.85 ms enabled. The median p95 values were 9.26 and 9.80 ms. Both cases retain sampling code, the two foam fields and the FFT. These numbers exclude mobile and headset performance.

For the fixed stern crop, resize to 960 × 540, select the 365 × 158 rectangle at (595, 382), then count pixels above 55% luma. The bright fraction changed from about 79% to 35% to 29.4%. At 19 kn wind and 0.68 m swell, speed was 6.48 kn at 45.2944 seconds. The bow lip builds and falls with pitch. The distant trail remains shorter and the offshore surface more uniform than the artistic target. Compare footage from several sea states before changing the balance further.

## Original work plan

> The sections below record the initial design options. For current behavior and test commands, see Hull waves and Implementation and replay above.

## What to fix first

Start with the bright, straight stern streak. A convincing wake should still communicate speed, displacement and direction with all white foam disabled. Next make foam and spray respond to the moving hull. Then match the light on water, hull, sails and sky. Reserve additional geometry and expensive optical effects for problems that remain visible in motion.

| View | Current concern | Acceptance test |
| --- | --- | --- |
| High overhead | Solid stripe, weak lateral structure | Separate diverging shoulders and crossing crests, dark gaps in foam, curved history after a turn |
| Stern quarter | Uniform bright trail | Two broken streams peel off the quarters, merge irregularly and fade through submerged bubbles |
| Close bow | A clean seam between hull and sea | Water piles up, peels away and breaks intermittently at impacts. No continuous spray emitter |
| Broadside | Flat contact and weak scale | Moving reflection, intermittent wetting and shadow tie the hull to the waves. No bright leaks from inside |
| Low sun and distant silhouette | Uniform canvas and hard fine lines | Lit cloth reveals seams, shaded sails retain volume, ropes remain stable during a slow pan |
| On deck and below | Even light or crushed recesses | Hatches, gunports and projecting timbers show directional bounce and contact without light leaking between decks |

## 0 · Establish evidence and isolate causes

- Reproduce the existing 15-frame study using the saved camera transforms. Baseline at 2560 × 1440, 14:15, wind 19 kn from 295°, swell 0.68 m, ship speed 6.47 kn at the common frame. Match the nine views and two follow-up sequences at 1.2 s intervals. Capture both eight-sample photo mode and normal playback. Store camera, seed, simulation tick, device, viewport, exposure and quality preset with each result. Keep private source material outside Git.
- Add a repeatable 20-second playback with a turn and a coast-down. Lock resolution, adaptive quality and exposure for comparisons, then repeat with normal adaptation. Include stationary, light air, baseline, hard sailing, head seas, following seas, gusts, dawn, midday and storm cases. Change one variable per comparison.
- Use [L’Hermione under sail](https://www.youtube.com/watch?v=FwKsH3n4-9s) and [onboard Atlantic footage](https://vimeo.com/177157473) to study timing, relative size and the distribution of white water. Record timestamps and flag unknown propulsion or speed before using a shot. A frigate is only a qualitative comparison. Use the generated edits for visual direction only. Reject invented rigging, changed hull proportions and unexplained increases in sea state.
- Add development views in [ocean.js](../web/src/ocean.js) for hull distance, wave height, surface slope, breaking threshold, accumulated foam, instantaneous foam, bubble tint, reflection and spray. Compare four identical runs with neither foam source, each alone and both. Count saturated pixels inside a stern region against a neighboring open-water control. Keep background whitecaps constant.

**Decision gate** — Attribute the stripe to a source, blending rule or missing displacement before replacing components. Preserve the fastest acceptable version as a control for the next step.

## 1 · Repair the wake foundation

The existing three-band FFT already supplies waves and breaking whitecaps. The separate 512² wake field spans 320 m, giving 62.5 cm per cell. Its smoothing runs per update while decay uses elapsed time. Accumulated foam and a fresh ship-relative breaker term both contribute near the stern. Their overlap and the final brightness mapping are candidates for saturation. The analytic shoulder slope of 0.33 already implies about 18.3°. Widening that line alone is unlikely to solve the problem.

1. Separate generation, transport and shading. Use speed through water and signed local hull velocity. Suppress fresh ship wake at rest in calm water while allowing existing turbulence to decay and incoming waves to break.
2. Convert smoothing, injection and decay to elapsed simulation time with bounded substeps. A zero time step must leave history unchanged. Verify grid scrolling, world-origin shifts, restart and teleport handling. Persist old disturbances in water coordinates as the ship turns.
3. Fit paired bow and stern sources to measured sections of the loaded hull. First test a cheap analytic height and derivative field with transverse and diverging components, phase offsets, attenuation and a smooth low-speed cutoff. Sample recent hull poses at fixed travel intervals for curved tracks. Cull old segments by age and bounds. Derive normals from the displaced surface and keep buoyancy sampling independent of the ship’s own disturbance in [voyage.js](../web/src/voyage.js) and [sim.js](../web/src/sim.js).
4. Use the ideal deep-water Kelvin half-angle of about 19.5° as a reference envelope. At 6.47 kn the ideal transverse wavelength is about 7.1 m from λ = 2πU²/g. Check the trend across speeds in flat water. Finite hull length, bow and stern interference and sea state change where the brightest crests appear. See [Pethiyagoda et al. on apparent wake angle](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/what-is-the-apparent-angle-of-a-kelvin-ship-wave-pattern/B54C3B590DE65F8AA3D6FBB4D9B85061) and [bow and stern interference](https://www.sciencedirect.com/science/article/pii/S0997754614000478).
5. Only if the analytic result loses structure during turns, trial a small local dispersive wave patch driven by hull pressure. Compare timing, stability and cost against the tracked-source version. Avoid a full ocean rewrite.

**Gate** — In a calm-water turn, old crests stay behind, new crests follow the hull and the wake remains legible without foam. No feedback-driven roll or heave. At 30, 60 and 120 updates per second compare equal simulated times, targeting less than 5% spread in integrated foam and trail length.

## 2 · Give the water texture, depth and impact

- Prototype a 512² near field over 64 m alongside the existing far field. This gives 12.5 cm cells near the ship. Blend by world position and conserve coverage at the transition. Budget about 1 MiB for two RG8 near buffers if supported, then measure actual allocation. Separate short-lived white surface coverage and longer-lived blue-green bubbles. Advect with local water motion and vary breakup with strain and age. Avoid counting fresh foam twice.
- Place paired probes at the bow, shoulders and stern. Evaluate surface height against the moving waterline including heel, pitch and roll. Drive sheets and sparse ballistic droplets from relative impact speed. Use pooled instances, gravity, wind drag, water re-entry and a strict screen-size limit. Keep the foam source visible at lower quality when particles are disabled.
- Filter fine wave slopes into roughness with distance to stop glitter crawling. Check spectral overlap before adding chop. Use the same sun, sky radiance, shadowing and exposure for glints and foam as the ship. Test a hull-shaped reflection distorted by local normals against a short screen-space trace with an environment fallback. Inspect [lens.js](../web/src/lens.js) material eligibility first. The existing reflection pass cannot be assumed to see custom water.
- Check the water exclusion mask against hull cross-sections through the full motion range. Inspect from the orlop, hold, open ports and gangplank in storms. Distinguish leaking water from pinholes in the inner planking with a solid-color water debug pass.

**Gate** — No grid seams, foam that rotates with the ship, spray during calm rest, sustained white rail along the hull, or popping reflections as the hull leaves frame. A bow impact must show a rise, release and settling sequence.

### Ocean implementations worth testing

The first four projects below surfaced in a GitHub search restricted to repositories created in 2026. These are design references, with no third-party code or assets imported and no performance claims assumed.

| Project or paper | Experiment for Victory |
| --- | --- |
| [Directed Ocean compute](https://github.com/directed-games/directed-ocean/blob/main/compute.js) and [checks](https://github.com/directed-games/directed-ocean/blob/main/tests/checks.js) | Adapt the impact-probe idea to our waterline. Add isolated frequency-band tests and check that band contributions sum correctly. |
| [Noniv simulation](https://github.com/Noniv/web-ocean/blob/main/js/wgsl/sim.js) and [surface shader](https://github.com/Noniv/web-ocean/blob/main/js/wgsl/ocean.js) | Test two world-aligned foam scales and filtered slopes against one field at equal memory. |
| [Poseidon](https://github.com/owenyuwono/poseidon) | Compare disjoint spectral ranges and breaking thresholds with our existing three bands. |
| [Inkwell WebGPU Water](https://github.com/siliconjungle/inkwell-webgpu-water) | Transfer fine ripple energy into distant highlights. Leave the shoreline solver out of open-ocean work. |
| [Ocean Forge](https://github.com/TheIrumStudio/ocean-forge) | Compare hull-scaled visual wake controls and motion. Treat them as artistic approximations. |
| [Dupuy and Bruneton, ocean whitecaps](https://liris.cnrs.fr/Documents/Liris-5812.pdf) | Compare filtered breaking coverage across zoom levels and separate ambient whitecaps from ship foam. |
| [Rendering Water in Horizon Forbidden West](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Water-Malan.pdf) | Study how a production renderer divides work between water geometry, shading and local effects. |

## 3 · Unify light, reflections and atmosphere

1. Trace linear input, lighting, AgX, exposure adaptation and display conversion through [main.js](../web/src/main.js), [sky.js](../web/src/sky.js), [atmos.js](../web/src/atmos.js), [lens.js](../web/src/lens.js) and [photo.js](../web/src/photo.js). Add a neutral test patch, exposure readout and clipped-highlight overlay. Follow [Three.js color management](https://threejs.org/manual/pages/color-management.html). Test filter on and off, sunsets, cloud changes, wind scrubbing and the transition below decks.
2. Align the sun disk, direct light, reflection direction and atmospheric extinction. Compare cloud shading against [Hillaire’s atmosphere model](https://diglib.eg.org/items/8a3e5350-18b3-46bd-9274-3add5af88c75) and [Takram’s cloud renderer](https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/clouds). Inspect the existing cloud crossfade under rapid wind changes. Integrate wind offsets over time and invalidate stale history on discontinuities. Add depth-dependent haze while preserving a clear nearby hull.
3. Stabilize direct shadows during roll and walking by inspecting shadow projection, texel movement, bias, caster culling and resolution changes separately. Tune the existing GTAO against unoccluded reference views. Check beneath channels, gun carriages, rail caps and gallery overhangs for detached shadows and dark halos.
4. Compare a cheap sky, sea and deck directional bounce model with a small ship-local probe grid carrying visibility and directional lighting. Bake static occlusion and update daylight weights at runtime. Use [Majercik et al.](https://jcgt.org/published/0008/02/01/) for visibility and [three-vpl](https://github.com/bhouston/three-vpl) as a comparison for indirect light placement. Trial [Three.js SSGI](https://threejs.org/docs/pages/SSGINode.html) separately on desktop against GTAO. Reject leakage, temporal trails and double darkening.

**Gate** — In a fixed-exposure sweep from sun to shadow, black paint retains detail, canvas holds highlights and the sea reflects the correct sky. Walking down a gun deck shows no moving shadow boundary. Night and storm lighting remain readable.

## 4 · Make the ship hold up close

Work in [ship.js](../web/src/ship.js) and the existing material and Blender pipeline. Review a single representative asset of each type before propagating it. Use [Filament’s material guide](https://google.github.io/filament/main/materials.html) for roughness, metal and cloth response.

- **Hull and fittings** — Layer plank-scale color and grain, end grain, paint wear at contact edges, streaks below fittings and roughness variation. Add a moving wet line with slower drying above the water. Test wet darkening separately from reflection. Distinguish painted timber, tar, aged iron, brass and copper. Keep weathering restrained where hardware is maintained.
- **Geometry and glazing** — Bevel silhouette and highlight edges on gunports, channels, rails, galleries and cannon fittings. Bake fine relief into filtered normals. Give glass subtle pane variation, grazing reflection and clear transmission. Check sightlines from both sides in daylight and shade.
- **Canvas** — Confirm yard dimensions, attachment points and sail cut before changing apparent width. Compare shape at equal wind angle. Fit tension from head, clews and sheets, broad belly, edge curl and fine seam puckering. Vary transmitted light through overlapping cloth, seam strips and patches. Try [XPBD](https://mmacklin.com/xpbd.pdf) offline for a few tension poses if procedural folds fail. Blend poses in the viewer. Test reefing, bracing and flag clearance.
- **Rigging** — Separate standing and running rigging by color, thickness, sag and wear. Reserve strand geometry for close ropes, use filtered twist normals at middle distances and stable coverage at distance. Compare camera-facing strips with tapered tubes at grazing angles. Check stays at both ends and inspect blocks, deadeyes, coils and lashings in profile.
- **Finish** — Test restrained highlight bloom and optical softness last. Keep rigging readable and avoid sharpening foam into noise. Review temporal history rejection on water, spars, moving sails, glass and particles. Keep the standard view available.

**Gate** — Compare matched front-lit, backlit and overcast renders plus moving close-ups. Require stable attachment, believable scale, continuous detail transitions and no newly introduced clipping or z-fighting.

## 5 · Delivery and regression checks

Each row is a separately reviewable change. Take the first acceptable low-cost result before funding a more expensive alternative.

| Order | Deliverable | Decision |
| --- | --- | --- |
| 1 | Capture harness, debug layers, four foam ablations | Identify the cause of the stripe and establish frame cost |
| 2 | Time-based wake transport, paired displacement and turn history | Approve overhead and stern motion with foam disabled |
| 3 | Foam breakup, bow impact and spray | Approve close motion and distant fading |
| 4 | Water reflections, wetting, glints and hull exclusion | Approve exterior contact and dry interior |
| 5 | Exposure, atmosphere, shadows and bounce | Select the cheapest lighting path that passes the cabin and deck tests |
| 6 | Hull materials, glass, sails and rigging | Approve close and distant art sheets and motion |
| 7 | Portable equivalents, full replay and profiling | Record residual differences and device limits |

- **Performance** — At every step run three warmed 30-second replays at fixed resolution. Record median and 95th-percentile CPU and GPU frame times, allocations, draw calls, triangles and adaptive resolution via [budget.js](../web/src/budget.js). Initial working limits are 10% total additional p95 frame time over baseline and 16 MiB additional persistent GPU memory on desktop. Where the baseline meets 60 fps desktop or 30 fps portable, preserve that target. Where it misses, optimize first. For XR use the actual headset refresh budget and check both eyes. These are proposed gates, not measured results.
- **Portable parity** — Provide a tracked ribbon with broken coverage, analytic shoulders and inexpensive sky reflections in [aboardLight.js](../web/src/aboardLight.js). Check [aboardShip.js](../web/src/aboardShip.js) and [pocket.js](../web/src/pocket.js) for silhouette and material parity. Cap spray, reflection steps and extra lighting first. Keep direction, waterline and wake history consistent. Test the exterior preview separately.
- **Automation** — Extend [browser checks](../web/qa/browser.mjs) and [frame checks](../web/qa/frame.mjs) with deterministic calm, underway and turning cases. Unit-test speed conversion, wavelength trend, pause invariance, bounded foam, origin shifts and emitter placement. Compare masked foam coverage, longest bright run, wake width by distance and temporal variation. Calibrate tolerances from repeated captures. Deliberately restore a solid stripe, freeze history and remove hull masking to confirm the tests fail. Keep cross-device comparisons tolerant of shader variation.
- **Review** — For each milestone save matched baseline, candidate and difference views plus a short real-time clip. Inspect at full size and thumbnail scale. Include a broadside, cabin, gun deck and a route between decks on both standard and aboard renderers. Record physical device tests separately from emulation. Follow [viewer checks](../web/README.md) and the repository test sequence before integrating any renderer change.
- **Scope** — Keep changes local to the wake branch. Document licenses before reusing any external assets or code. No additional runtime dependencies, WebAssembly port or model re-export is assumed.
