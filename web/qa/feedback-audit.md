# Walkthrough feedback audit

This review covers the local viewer at f4f9149. The public Firefox shader fix is separate.
The latest geometry and lighting changes target desktop WebGPU. A portable startup or
movement pass cannot establish visual parity with the separately baked WebGL assets.

## Baseline checks at f4f9149

| Observation | Evidence and boundaries |
| --- | --- |
| Camera shifts when opening Ship or other panels | Removed the horizontal projection offset. `browser.mjs` cycles desktop tabs and checks the projection centre. |
| Front crest breaks into coloured tiles | Matched close-up and `fittings-test.mjs` cover opposing face orientations, continuous sky exposure and outward normals. |
| Upper stern trophy looks different | Reworked flags, plumes, guns and moulding in `applied.js`. The reference photos differ from each other. Paint and ornament arrangement remain interpretations. |
| Paper-thin forward floor | Both sets of battens, actual openings and deeper edges in `bowJoinery.js`. Check from above and below. The unit test measures depth and keeps stair openings clear. |
| Bowsprit appears cut off beside foremast | Timber bed, cheeks, metal bands and post relocation. The heel has its own support. A direct mast joint was not assumed. |
| Forecastle openings and roundhouse windows | Check each approach from the upper battery with the installed guns and collision field. `return-test.mjs` covers 18 standing runs. `crossings.mjs` walks from midships to both doors and roundhouses and back in both renderers. `fit-clearance.mjs` checks sightlines through all six lights and the fitted stair, seat and lining in WebGPU. `heads-watch.mjs` records keyboard approaches. |
| Fittings protruding through copper | `inner-envelope.mjs` measures the lower interior fittings against the actual indexed outer skin, including hidden sections. The test reports both penetration and points where the shell is completely absent. |
| Sub-frame flashes | `still-watch.mjs` compares three consecutive uncompressed renders at one fixed station, then redraws the suspect frame without ocean or spray. A clean difference against a water-free frame alone can still miss a material interpolation failure. |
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

## Seven follow-up checks against 10b2d9e

Use the production desktop build with local Chrome. Give each run a fresh directory
under the same external capture parent. From web, run the following commands, building
the baseline before the first capture and the candidate before both subsequent captures.
The capture harness must be identical for all three. The isolated run checks the candidate stern fittings.

```sh
node qa/walkthrough-review.mjs <baseline-dir>
node qa/walkthrough-review.mjs <candidate-dir>
node qa/walkthrough-review.mjs <isolated-dir> --isolate
python -B qa/walkthrough_review.py <baseline-dir> <candidate-dir> <isolated-dir>
```

The comparison needs NumPy and Pillow. The motion tests use simulated 24 Hz steps.
The records include world position, orientation, FOV and exposure. Confirm that
camera poses match before comparing pixels. The optional dry pan pauses the ship.
Use the isolated moving pan for measurements so ship roll matches.

| Area | Regression check and remaining limits |
| --- | --- |
| Rigging | Compare the upper 260 rows to the same orbit without rope ribbons. Count pixels differing by more than 24 luma levels. Preserve visible lines. Check the whole orbit for breakup and shimmer as well. |
| Sea flashes | Hide Sea during the same moving lower battery pan. Require a visible port response and flag large differences in the bottom 120 rows. Recheck these masks when the layout changes. No reliable baseline flash on this path. |
| Manger | Test the exported wall and generated fittings against both swept cable sections plus 15 mm clearance. Also inspect the mess cords and their metal bushes. |
| Stairs | Test nine full-width assemblies for contact at each cheek and riser and review from above. Other open ladder risers are intentional. |
| Magazine | Check backing and jamb contact for every copper strip. Inspect the shelf ends from the entrance and from the passage inside the room. |
| Stern | Six redundant iron balls must be removed. Inspect the two folded crosses, gun pairs, tied stems and moulding from aft and from the quarter. Reconstructed ornament is interpretive. |
| Bread room | Sample 21 points across each of six knee feet, including both corners, with at least 10 mm behind the lining. Both recorded sides were clear at baseline. A different fragment forward would require separate localization. |

The original comparison used Chrome WebGPU High on NVIDIA, 960 by 540 viewport,
1132 by 637 drawing buffer, 14:00, 13 kn wind, 16% cloud. Rendered clips measure
appearance only. No FPS claim or WebGL asset parity follows from these results.

## Interior motion survey

Build the production viewer. From web, use two fresh sibling folders outside the
checkout. Keep the Chrome version, renderer, viewport and GPU fixed.

```sh
node qa/interior-sweep.mjs WET
node qa/interior-sweep.mjs DRY --hide-sea
python -B qa/interior_sweep.py WET DRY
```

Replace WET and DRY with absolute output paths. The script pairs twenty 48-frame
camera probes on five decks. The probes bypass collisions to inspect fittings.
These are not player navigation tests. Inspect the magnified rope and ironwork
beside the lower-deck table in lowerR14 through lowerR16. The baseline flashed in
frame 15 even with the sea disabled. Check the open gunports change in the dry
control. Reject mismatched camera records and shifted images before attributing
any single bright pixel to the sea. The bottom quarter is a screening area only.
Open ports, gaps in furniture, specular reflections and clipped camera poses
require a visual check. Check both bow tracks and the forward stores alongside
both bread-room tracks. The original sacks are aft of the cockpit.

The forward framing check uses 21 samples along each of twelve knee feet on
the exported ship. The aft check includes both cheeks of eight timbers up to
the adjoining cockpit. The lower end needs at least 10 mm of cover.
