# Walkthrough feedback audit

This review covers the local viewer at f4f9149. The public Firefox shader fix is separate.
The latest geometry and lighting changes target desktop WebGPU. A portable startup or
movement pass cannot establish visual parity with the separately baked WebGL assets.

## What the checks establish

| Observation | Evidence and boundaries |
| --- | --- |
| Camera shifts when opening Ship or other panels | Removed the horizontal projection offset. `browser.mjs` cycles desktop tabs and checks the projection centre. |
| Front crest breaks into coloured tiles | Matched close-up and `fittings-test.mjs` cover opposing face orientations, continuous sky exposure and outward normals. |
| Upper stern trophy looks different | Reworked flags, plumes, guns and moulding in `applied.js`. The reference photos differ from each other. Paint and ornament arrangement remain interpretations. |
| Paper-thin forward floor | Both sets of battens, actual openings and deeper edges in `bowJoinery.js`. Check from above and below. The unit test measures depth and keeps stair openings clear. |
| Bowsprit appears cut off beside foremast | Timber bed, cheeks, metal bands and post relocation. The heel has its own support. A direct mast joint was not assumed. |
| Forecastle openings and roundhouse windows | `openings-test.mjs` traverses both head doors. `return-test.mjs` enters both roundhouses crouched and backs out after releasing crouch. The new access layout is interpretive and desktop only. |
| Forecastle and dining traps, cask ramps and hammock crouch | `return-test.mjs` checks axis-aligned reversal and a synthetic low ceiling. Use the loaded-scene audit below as a separate check. |
| Lanterns give no light and hanging objects are rigid | 27 horn lamps gained flames and local warm return. 40 pendant assemblies and six produce bundles use contact response. The light field stays centred on the resting location. Fixed lamps do not swing. |
| Hoisted cask line ends in space | Main hatch close-up shows the line routed over a sheave and belayed on a pin. Static display, no lifting simulation. |
| Large cables pass through a wall | Framed openings at the two manger crossings. `lowerBattery-test.mjs` checks a representative wall. The viewer close-up checks the actual wall. This does not rule out every clipping rope. |
| Stair to floor gaps | Added nine landing treads. Browser checks traverse a gun deck link both ways. Verify every lip visually at grazing angles before closing the whole class. |
| Floating strips in barrel store | Backed copper laps in the magazine. The close-up is from inside. Recheck at the exact original approach before declaring all floating strips gone. |
| Triangular fragments near sacks | Matched both sides of the aft bread room. `framing-test.mjs` compares the cheeks of six knee feet against the shell. A separate forward defect cannot be ruled out from the description alone. |
| Wireframe-like edges and brief sea flashes | Distant strand coverage and the inboard water mask changed. Still open. Replay moving cameras at multiple distances and compare synchronized frames with the sea and rigging individually disabled. |

## Earlier visual comments

- Dark fasteners, pitch and uneven planks are recorded in [interior detail](../../docs/interior-detail.md). The height effect is primarily shading over deck camber.
- Table slings have measured eyes and feet. The portfolio count of 160 lines cannot prove clearance along every segment.
- [Opening tests](openings-test.mjs) cover the capstan grating and galley access. Exact lens registration of the two middle-deck tour frames and the overhead light path need separate visual review.
- [Finish review](finish-review.md) records glass, wine, iron, bedding, tool shadows, sponge heads, buckets and mess kit. The [prop review](props.md) samples the inventory. It cannot establish every jug or other missing object. Keep the moving light shafts, moonlit gold, light switches and Cycles texture comparisons in the visual review.
- [Frame pacing](frame-pacing.md) records the earlier performance shortfall. No new full-coverage FPS claim follows from these tests.

## Loaded-scene escape check

From `web`, run `npm run build` and then `node qa/escape.mjs` with desktop Chrome installed.
Pass `standard` or `aboard` to isolate a renderer. This is a separate local diagnostic.
It samples supported starting positions and advances the live walker in eight directions
at a simulated 60 Hz. Gun transforms and fitted collision objects come from the loaded
scene. It releases crouch before attempting to leave low-clearance positions.

A departure counts when a heading moves the walker 30 cm, or 85% of a shorter approach.
A cask climb is a net rise above 45 cm in the hold or cask test areas. Failure examples
record start XYZ, horizontal input XZ and end XYZ in metres. Passing establishes local
mobility at sampled endpoints. It cannot prove a connected path back to the companionway,
cover all possible inputs, or identify the exact object overhead from clearance alone.

## Local results on f4f9149

Headless Chrome on Windows, default daylight and initial gun positions, simulated input.
Both renderers used the same starting grid. These are repeated trials across two builds of
the scene, not 18,000 unique positions.

| Viewer | Attempts | Moved at least 3 cm | Ended under low clearance | Failed departures | Rises above 45 cm in cask areas |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard WebGPU | 9,000 | 8,586 | 425 | 0 | 0 |
| Aboard WebGL | 9,000 | 8,586 | 425 | 0 | 0 |

Each viewer had 414 attempts with less than 3 cm travel, excluded from departure scoring.
Starting points with no supported standing pose are skipped before attempting a movement.
