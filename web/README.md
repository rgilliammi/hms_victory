# Viewer development

See the [main README](../README.md) for startup, controls and renderer options. Vite serves the application from this directory. The Python launcher serves the latest production build.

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

After building, run `npm run inspect` in web with Chrome installed and WebGPU available. This checks both walkthroughs. It samples clear paths across 83 glazed openings per model, including angled roundhouse windows and the skylight. Failures report the aperture centre, sample index and blocking batch. This covers static opaque shell geometry. Check both faces visually for reflections, frame alignment, dynamic occlusion and interaction prompts.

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

The WebGPU smoke test exercises the study views, sail extensions, heading agreement, day and night lighting and muzzle particles. For visual review, also watch the entry port during a broadside and sweep wind direction after several minutes at sea.

## Capture storage

Give the underway and browser survey scripts a fresh folder under one existing scratch parent outside Git. Each run creates a zero-byte marker named `.victory-capture`. The writer counts files directly in marked sibling folders at startup and adds each new write. Run captures sequentially. The default shared limit is 512 MiB with 1 GiB of free space reserved. Review the old runs if the writer stops, including partial runs. It never deletes earlier captures.

For a deliberately larger study set `VICTORY_CAPTURE_MIB` for that command. Older unmarked runs, nested folders and external video encoders are outside the budget. Remove disposable source frames after checking the final movie.
