# Viewer development

For asset changes use the [studio and independent review guide](qa/art-review.md) and [installed material comparisons](qa/material-lab.md).

The [1805 reference and photography workflow](qa/photography.md) covers private comparison sheets, the historical review and the two render paths.

See the [main README](../README.md) for startup, controls and renderer options. Vite serves the application from this directory. The Python launcher serves the latest production build.

In the desktop Detail menu, **High · native** keeps High geometry, ambient occlusion, shadow resolution and the selected renderer’s antialiasing. It uses the display pixel ratio up to the same 1.6 ceiling as High, without High’s minimum 1.18× supersampling. On a 1× display this saves about 28% of the internal pixels. At pixel ratios of 1.18 or higher the settings coincide. Auto remains the default. Pass `--native` to `qa/lighting-run.mjs` for the native comparison or `--draws` for an additional untimed frame grouped by draw type.

## Architecture

- `src/entry.js` selects a renderer before loading its resources. `main.js` runs the desktop experience. `aboard.js` runs the portable walkthrough. `pocket.js` supports the exterior preview.
- `ship.js` assembles the model using the exported GLB, fitted objects and live rigging. `battery.js` fits the guns. Check gun positions and object recognition after changing the Blender export.
- `sky.js`, `ocean.js` and `lens.js` handle the desktop sky, sea and post-processing. `compressedMaps.js` loads supported KTX2 maps with original-image fallbacks.
- `walk.js` uses fitted collision fields. `ladders.js` defines the companionways and shroud paths. The portable mesh and the deck geometry must agree. See [the portable pipeline](../scripts/aboard/README.md).

## Local checks

From a fresh Git checkout, run the following in `web`. Use `python3` on Linux.

```sh
npm ci
python -B qa/paths.py
npm run check
npm run build
npm test
python -B serve.py --check
npm run smoke
```

- **Style**. Biome checks the viewer JavaScript, Vite configuration and Node tests. Run `npm run format` to format them. The generated cloth arrays in `src/woolD.js` and `src/canvasD.js` stay untouched.
- **Coverage**. After building, run `npm run coverage` with Node 22.17+ to run the same tests and write `coverage/lcov.info` relative to `web`. The Linux CI job includes a per-file summary and a 14-day LCOV artifact. Percentages cover only the viewer modules and survey channel loaded by Node tests. Browser smoke tests, shaders and Python are outside these figures. Coverage is informational, with no percentage threshold.
- **Simulation**. The tests cover renderer selection, photo limits, rigging clearance, both directions of every stair, routes across all decks and synthetic XR input. Build first so route tests see current collision assets.
- **Browser**. Install Google Chrome for the smoke tests. Playwright Core uses a temporary profile on a local production preview. It checks the portable walkthrough, camera stops, exported PNG dimensions, manual rescue without automatic teleporting, and miniature controls. To exercise desktop modes on a WebGPU machine, use `npm run smoke -- standard cinema squall`. CI runs the portable and miniature checks on Windows and Ubuntu.
- **Manual inspection**. Paste the expression from `check-contacts.js` into the desktop viewer console to measure nominal carriage contacts in millimetres. Negative values indicate penetration. Inspect the results against the visible planking.

For first loads, performance-map replays and stationary flash controls, see [Startup, visibility and flashes](qa/launch-and-visibility.md). For escape, fitting and motion surveys, see [Walkthrough checks](qa/feedback-audit.md). The [helm, roundhouses and rigging notes](../docs/helm-heads-and-rigging.md) distinguish period evidence from fitting choices.

### Reviewing fitted geometry

After building, run these commands from web. Supply new paths outside the repository. Chrome is required.

```sh
node qa/depth.mjs test
node qa/depth.mjs standard ../../standard-depth.json
node qa/depth.mjs aboard ../../aboard-depth.json
node qa/props.mjs ../../prop-review
```

The depth scan checks triangle pairs for coplanarity within 0.1 mm and projected overlap of at least 0.001 square metres. Optional trailing arguments set those thresholds. It reports mesh names, triangle numbers, bounds and ship-space coordinates. Group repeated findings by location and material, then check the visible side and the reverse in the viewer. Hidden faces, internal joints and alternate detail levels can all produce matches. Transparent surfaces, shader deformation and camera-dependent depth precision need separate visual checks. Follow the [four-view review procedure](qa/props.md) for props and fittings.

Storm is available from Weather on desktop and Ship on portable. The desktop section view draws the sea below the keel for clarity. The normal sailing view uses the simulated waterline.

Renderer selection, menu labels, photo limits and weather presets live in `src/settings.js`. The fitted exporter reads the material map returned by `loadShip`. After changing that interface, build the [export page](../scripts/aboard/README.md) and confirm the mesh download appears.

For a texture comparison, append `?render=standard&textures=original&sky=full`. Match camera and weather before comparing images. Test on physical hardware before drawing conclusions about mobile or headset performance.


## Walking and visual checks

On stairs, move along the flight to ascend or descend and release to stop. Strafe to move across a tread. On the shrouds use W and S to climb or descend, and A and D to traverse. On a fighting top, walk back near the rope entry and back up to descend. The touch stick uses the same axes.

Use **I'm stuck** (U on desktop) to find supported ground with room for a step. A climb uses the original deck footing and stairs use their entry landing. If nearby planking fails the test, recovery returns to the quarterdeck. **Filter** (G on desktop) toggles the display grade. Both controls are under Ship on mobile. Escape releases desktop mouse capture.

### Fitting review

Run from the web directory after building. Use a new output folder outside the repository.

```sh
npm test
npm run smoke -- aboard standard model
node qa/fit-review.mjs ../../victory-review
```

Review the HTML gallery against the previous run. Check both sides of gratings, column heads, sleeves, fasteners, paper stacks, table edges and legs. Compare shadow coverage down the same passage at both distances. Inspect the waterline in motion too. The gallery uses a paused desktop simulation and records camera positions in metres. For a broader survey run the [seam scanner](qa/SEAMS.md).

Keep furniture dimensions shared between the surface, trim, cloth and supports. For clothing, probe the finished cloth before adding trim. When moving a prop, move the whole assembly and verify its support. Browser checks count fitted assemblies and test controls. Update expected counts only after inspecting the new views. Re-export the portable mesh after geometry changes, then repeat the walkthrough tests. Screenshots cannot establish tracked comfort or performance on a headset.

## Opening and sound checks

After building, run `npm run inspect` in web with Chrome installed and WebGPU available. This checks both walkthroughs. It tests 87 groups of sightlines in the desktop model and 88 in each portable detail level. The shared checks cover 75 glazed openings, eight cockpit grilles and two entry ports at both walking height and the upper reveal. The portable bake also includes the galley sash in its combined glazing mesh. It has its own sightline check, separate from the ten helm lights. Control rays must hit the central grille bars and both door jambs, so silently skipping those parts of the ship fails the check. Failures report the aperture centre, sample index and blocking batch. This covers static opaque shell geometry. Check both faces visually for reflections, frame alignment, dynamic occlusion and interaction prompts.

The same command meters the final compressor output at each gangway, on the quarterdeck and inside the cabin. Values are median and lower-decile RMS in dBFS over short windows. Both gangways must stay above −42 dBFS at the lower decile and exceed the cabin median by 5 dB. Also listen while walking through the entry port and turning to face the hull. Check stereo direction, wave variation, wind and sea sliders, and the change in shelter without altering device volume.

## Sound, keyboard and gamepad

After boarding, open **Go to** on desktop or **Ship** in Walk. Scroll to Sound mix for separate wind, sea and effects sliders, optional event captions and a switch for letter shortcuts. On desktop, use the Sound slider for overall volume. Audio starts on the boarding gesture. An unavailable audio device should leave navigation usable.

Use WASD to move. On desktop use Left and Right to turn and Page Up or Page Down to look vertically. Walk uses all four arrow keys to look. Tab to the panel buttons for deck jumps. Escape closes portable panels. Disabling letter shortcuts also disables WASD and the photo shortcut.

Connect a standard-mapped gamepad and press a button with the viewer focused. Board using the on-screen button first. Use Start to enter or leave desktop walking. Walk opens directly in first person. Left stick moves, right stick looks, left stick click held runs, B crouches and Y recovers. A interacts on desktop and fires the aimed gun in Walk. Buttons follow standard Xbox positions. This covers movement and primary actions. Menus, boarding and photo controls still need keyboard, pointer or touch. WebXR controllers retain their own bindings.

### Release checks

- Run `npm test` for routing, stick dead zone, button edges, disconnects, shelter, apparent wind and seam fixtures. Run `npm run smoke -- aboard standard model` to measure wind before, during and after muting its bus and exercise a bell caption. Headless measurements do not establish perceived loudness.
- In each walkthrough compare a sheltered cabin, open deck, mast, galley and hold. Turn into the wind, furl canvas, change weather, ring the bell and enter Storm weather. Confirm independent faders, phone interruption recovery, keyboard focus, captions and clean controller disconnect.
- Repeat a joint survey with `node qa/seams.mjs standard NEW_PREFIX 4 targets.json` and another fresh prefix for aboard. Optional targets are a JSON array of objects with id, view, axis (the original along field) and xyz in ship metres. Results include a depth preview and nearby matching runs within 40 mm for each requested point. Check occlusion and construction before treating a depth change as a leak.
- Test current Chrome or Edge on Windows, Safari and Chrome on macOS, and Chrome or Firefox on Linux. Use `sh Sail_Victory.sh` with Python 3 on macOS and Linux. Check both accelerated and WebGL 2 paths. Test iPhone and iPad Safari and Android Chrome over HTTPS, including rotation, touch scrolling and resume. Check controller mapping separately on each browser. Feature detection alone cannot validate hardware or WCAG conformance.

The sail control uses an orthographic projection of the project's roadstead model. Choose a marker to trim that sail. The filled fraction follows the set canvas. Double-click to toggle. Hide and Show share a fixed location.

At the shrouds move sideways to traverse and stop to hang. Walk across the top and back up at either set of ropes to descend. Space, gamepad X or the portable Jump button returns from the rigging. In XR use the right trigger while climbing. Reduced motion and XR skip the falling animation. Both entry ports on the middle gun deck have temporary viewing gangways for exploration. These are a viewer convenience.

The museum mount is part of the Model scene in WebGL and WebXR. Native Quick Look uses its separate packaged asset.

## Studding sails and the labelled section

In the desktop viewer, open **Ship → Explore labelled cutaway**. Select the full length or a region, then choose a label to magnify its anchor and read about it. Select it again to zoom out. Escape or Return to ship restores the previous weather and sailing state. The illustration uses the live model in daylight with the sea and upper rig removed.

Under **Sails**, use Make all sail and enable Studding sails to extend the fore and main topsails in fair winds. The additional canvas follows both supporting spars and comes in as soon as either supporting sail is reduced. Its dimensions and extra drive are illustrative. [Wharton’s history](https://www.gutenberg.org/files/40847/40847-h/40847-h.htm) describes studding sails during the approach to Trafalgar.

The coral triangle on the helm display marks true north. The blue arrow indicates wind. Both walkthroughs use a starting heading of 077°. Set a new course to watch the three compass cards follow the heading. These are simulated true bearings without magnetic deviation.

## Smoke, spray and reflections

On WebGPU, the sea surface comes from a spectral wave simulation. Breaking spray and shot impacts use moving particles. Each strike throws 24 particles with gravity and drag, and its expanding ring follows the waves. The extra detail in a splash is independent of the resolution of the wave field.

Each gun sends seven billows from the muzzle and a smaller puff from the vent. Wind, rise and drag move them. WebGPU marches up to ten samples through each billow, clips the ray against opaque depth and accounts for shadows within and between billows. The portable WebGL viewer draws the moving smoke as camera-facing sprites. Both use a bounded pool of effects.

For screen-space reflections choose Reflections, Cinema or Squall. Reflections trace against visible depth at half resolution and blend with the existing lighting according to surface roughness. The sea supplies its own normal. Offscreen objects cannot appear in this trace. Standard skips this pass even at High.

The WebGPU smoke test exercises the study views, sail extensions, heading agreement, day and night lighting and gun discharge. For visual review, also watch the entry port during a broadside and sweep wind direction after several minutes at sea.

## Lighting inspection and reference renders

Build first. From web, capture the same middle-battery camera and generate a Blender reference in a dedicated Python environment with NumPy and bpy. The Blender script clears its own background scene. Run it as a separate process.

```sh
node qa/bay.mjs ../../study --study
python -B qa/bay-cycles.py ../../study
node qa/bay.mjs ../../channels --channels
python -B qa/light-check.py ../../channels
node qa/bay.mjs ../../gallery --gallery
node qa/bay.mjs ../../late --gallery --rake
node qa/bay.mjs ../../underway --gallery --underway
node qa/bay.mjs ../../profiles --trial
node qa/bay.mjs ../../cost --mode=reflection --bench
node qa/bay.mjs ../../sun --study --rake
python -B qa/bay-cycles.py ../../sun --neutral
python -B qa/bay-cycles.py ../../sun --sky
node qa/bay.mjs ../../sky --study --rake --sky
python -B qa/bay-detail.py
python -B qa/bay-cycles.py ../../sun
```

The trial locks exposure and varies the sun and gunports. Add `--mode=standard` to run one desktop profile. The benchmark varies reflection, AO and sampling costs. The raking study uses the Weather panel's Raking light preset at 16:00 (+88 degrees). For the opposite gallery side the harness defaults to -64 degrees. Pass `--gallery --rake --sun=-47` to move the reflection off the centre of the gangway. Compare the same rotation on both builds when assessing changes to lighting. Gallery captures allow eye adaptation. `--underway` captures the nine on-board views first, then sails for ten simulated seconds to develop the wake before capturing the three exterior views. The report records the simulation time and speed for each shot. Auto target adjusts adaptive resolution for 30, 60 or 90 fps. It does not limit the frame rate or change fixed resolution.

For a skylight comparison, pair the Cycles sky image with the WebGPU sky study. The latter hides the directional light but retains ambient sky, port bounce approximations and lamp contributions. The detail script uses Blender mesh and ray queries to print the six rope sectors and beam bevel midpoint used by the viewer. Rerun after changing the strand lay or timber profile.

To regenerate the oak map, put the Poly Haven 2K JPGs for Oak Veneer 01 (diff, nor_gl and rough, original filenames) together in a source folder. Run `python -B ../scripts/aboard/oak.py ../../source ../../sawn.webp 1024` with NumPy and Pillow. The RG channels store amplified normal slopes, B carries grain and A carries roughness. Keep this texture in linear data space. For the denser offline transport comparison use `python -B ../scripts/aboard/transport.py ../../dense --dense` with NumPy, SciPy and Numba. Omit the switch to reproduce the regular sampling budget.

Use fresh sibling output directories outside Git. The Pillow check flags blank outputs and excessive additive fill on the overhead, gun and deck at this fixed camera. The study writes a cropped binary mesh from the running viewer, a camera report and eight diagnostic frames. The channels option skips the mesh. Gallery renders twelve named views at 1672 x 941. Run each mode separately.

For interactive WebGPU inspection, add `&inspectLight` to `?render=standard`, then set `victory.ship.inspection.value` in the developer console. Zero restores the normal image. The other values show the following contributions.

| Value | Output |
| --- | --- |
| 1 | Surface colour before lighting |
| 2 | View-space normal |
| 3 | Roughness |
| 4 | Material ambient occlusion |
| 5 | Emissive channel including extra fill, window reflections and lamps |
| 6 | Direct diffuse and specular |
| 7 | Indirect diffuse and specular including the ship-local light field |
| 8 | Indirect specular only, including room reflections |

These are display previews with exposure and postprocessing. The shared ship materials and line shader participate. Independent effects, sky, sea and custom artwork keep their normal colours. Use this to find lighting imbalances. Do not add pixel values together to reconstruct radiance.

Cycles uses the live projection and ship-local camera, vertex stock colours and approximate finish groups. It substitutes round curves for the lines and a fixed oblique sun and open sky for the simulation. The cropped shell can admit light from beyond the cut. This tests occlusion and daylight falloff without the viewer's baked illumination, lamps or weathering. The export is disposable and stays outside Git.

### Interior detail and gun gear

The [interior detail notes](../docs/interior-detail.md) list the changed surfaces, the repairs, the gear beside the guns and the known limits. `node qa/tour.mjs ../../tour` photographs the saved viewpoints and `node qa/tour.mjs ../../walk walk` the plain views along each deck.

## Middle battery review

From web, build the viewer, then run the following with Chrome and WebGPU. Use two new sibling folders outside Git, rebuilding the viewer after making the change. The comparison uses Python with NumPy and Pillow.

```sh
node qa/bay.mjs ../../before
# After editing and rebuilding
node qa/bay.mjs ../../candidate
python -B qa/bay-review.py ../../before ../../candidate
node qa/bay.mjs ../../walk --route
```

Open candidate.html beside the two runs. The report links the original JPEGs. Keep both runs until the review is complete. It checks the recorded camera transforms, simulation time, quality, frame hashes and dimensions. The tile ranking combines luminance, edge and colour changes in display space. Inspect the strongest changes visually. Also check the full-resolution starboard battery at the gun, fire bucket, breeching, tackle, knees and doorway. Review both sun directions. A wide shot alone can hide a smooth casting, detached rope, flat leather or clipped glint. A large difference can be a repair. The frame intervals include browser pacing, so use draw counts and triangles alongside a hardware profile.

The optional route samples nine camera positions, revisits eight in reverse order and adds two low-light views. It bypasses player collision. Portable uses its dusk setting for both low-light frames. Check actual walking separately. The [interior plan](../docs/interior-plan.md) describes the evidence and review boundaries.

## Ship lighting

Run `python -B scripts/aboard/transport.py OUTDIR` from the repository root with NumPy, SciPy and Numba. Choose a new directory outside Git. The baker reads the current walkable shell and visibility survey. Review the resulting `transport.bin` before promoting it into `web/src/materials`. Rebuild after changes to bulkheads, ports or the survey.

The static shell supplies two diffuse bounces and 448 low-resolution octahedral room probes in two roughness bands. The shaders weight daylight and lantern responses separately. Moving objects and changing port lids do not update the baked geometry. WebGPU packs the data beside visibility to conserve bindings. WebGL 2 uses two smaller volumes. The optional inspection pass includes indirect specular light from both local probes and the environment.

## Sea checks

`node qa/sea-state.mjs` prints significant height, resolved slope variance and the energy peak for a range of winds beside the Beaufort targets in the [sea plan](../docs/sea-plan.md). It needs no browser. `npm test` includes the matching checks.

After a production build, `node qa/sea-matrix.mjs ../../matrix` captures 36 frames with Chrome and WebGPU. It covers winds of 4, 14 and 29 knots, sun elevations of 3, 15 and 40 degrees, looking toward and away from the sun, from outside the hull and through the entry port. The viewer caps the sun at 41 degrees. Eye adaptation is allowed and the settled exposure is recorded. Compare the same cell between runs. Add `--mode=cinema` for another desktop profile.

The underway harness selects its studies with `?qa=` switches on the development server. The switches and readbacks are defined in `src/qa.js`, `src/ocean.js` and `src/main.js`. Production builds ignore them. Add a new switch there when a study needs one. Do not patch source text from a harness.

`npm test` also checks the atmosphere's direct sun and sky light against measured clear-sky daylight in `qa/daylight-test.mjs`. On the development server, `?waterDebug=white` draws the sea white where foam covers at least 0.4 of the surface, for counting whitecap coverage from above.

## Capture storage

Use one dedicated scratch parent outside Git across reviews. Each command writes to a fresh sibling directory. Run commands sequentially. Set `VICTORY_REVIEW_SET` to a unique ID for the whole review, including before, after, map and gallery runs. For example, in PowerShell use `$env:VICTORY_REVIEW_SET = [guid]::NewGuid().ToString()` before starting and `Remove-Item Env:VICTORY_REVIEW_SET` when finished. Without the variable each capture process creates its own set.

The writer checks retention before opening a run and on process exit. It keeps the two newest sets per parent, expiring a set 14 days after its first run even if fewer than two remain. To remove expired sets between runs, use `node ../scripts/review-retention.mjs <parent>`. The checks use the writer's recorded time, paths and SHA-256 file hashes. A changed, extra, missing or linked file protects the whole set. Empty legacy markers and unmarked folders stay untouched. Keep permanent outputs and original assets separate. Use the writer for encoded movies as well. External files in a managed folder prevent automatic removal.

The shared limit is 512 MiB with 1 GiB of free space reserved. For a deliberately larger study set `VICTORY_CAPTURE_MIB` for that command. The limit includes flat files in older marked folders even when they are protected from automatic cleanup.
