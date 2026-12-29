# Interior material and prop review

The comparison uses the desktop WebGPU viewer. The portable renderer and exterior preview are regression controls. Blender renders the fitted geometry through its own materials. Match by shot, camera, sun, and object inventory before using a Cycles frame to judge a finish.

## Evidence and decisions

Use the local reference catalogue for study. The numbers below are source frame IDs. The object-set labels need inspection. In particular, three crops in the hammock_cot set show buckets. Modern displays establish visible construction details, but do not by themselves establish the exact distribution of stores in 1805.

| Subject | Evidence | Decision and remaining checks |
| --- | --- | --- |
| Fire buckets | 2019 middle 002076, lower 094468, upper 044960 | The three views show flat straps over rails, ring connections and a vertical line of rivets. Reworked the existing bucket handles and side seams. Check front, side, raised and oblique views with the firebuckets prop sheet. Keep the existing distribution and cypher. |
| Mess kit | 2019 lower 089414, 090174 and 086618 | Handled vessels, food bowls and a small cask occur in different settings. The messKit sheet shows a plate, handled mug, cutlery, candle and other vessels. The generator in scripts/clutter.py assigns jugs to selected messes. Individual jug, food and cask positions still require bay registration. Avoid duplicating a whole table setting on every board. |
| Buckets beside guns | 2022 lower 020200 | Check lidded vessels separately from suspended fire buckets. The pail fit in survey.js rejects intersecting duplicates. Exact incidence of lids and proximity to sacks remain open. |
| Gun sponges | 2022 lower 020200 and GunStudy_coil | Retain the pale head and dark shaft. Shape irregular clumps over the former. Reuse the packed Material Maker brush field at a smaller scale for pile relief and staining. Check silhouette and highlight from both directions. |
| Sick berth | SickBerth_daycot | Check medicine bottles on the shelf and side table, shoes and bowl before comparing bedding. Preserve coloured glass separately from the liquid in the section export. Evaluate the raised nap and woven canvas at full size. Denoising and depth of field can erase weave. |
| Table crystal | ChartLight_meridian and QuarterGallery_log | Vary absorption with the optical path through wine, catch the meniscus and reflect glazing on curved crystal. Keep the chimney and wick separate. Screen sampling cannot reproduce off-screen transmission or focused caustics. |
| Iron and carriage | GunStudy_coil and Skylight_haze | Reduce the Cycles coat and increase blacking roughness. Check the barrel hoop and edge of the port, then the wheel end grain separately. Leave the live iron finish and fitted wood textures in place. |
| Lamps and sunlight | Below_tools, Below_lights and Skylight_vault | Reconstruct visibility from the existing depth bake. Compare the three boards behind the first auger. Check for lost contact at the rack and unchanged legibility on the desk. The port shaft integrates up to the visible surface and approximates the muzzle. It does not trace shadows from every rope in the air. |

## Repeating the review

Use the shared capture parent outside the repository. Run lighting-run.mjs at 3840 wide with the eight shot names selected by finish-book.mjs, two passes of 120 frames for FinishBefore and FinishAfter, and zero measured frames for FinishLive. Retain the previous AfterDesktopR images. Do not benchmark during a Blender render. Keep the sun, roll, quality, FOV and camera fixed. Run props.mjs with firebuckets and messKit into LeatherReview and MessReview. Use new sibling directories for new review sets.

Run `python -B qa/finish-review.py CAPTURE_PARENT` from web. This checks original image hashes, pairing, auger shadow variation against a lit strip of the same board, and gross exposure changes. The shadow contrast floor prevents a missing shadow passing as a smooth one. A numeric pass cannot approve light direction, material identity or prop placement.

Run `node qa/finish-book.mjs CAPTURE_PARENT NEW_DIRECTORY` after the paired timings and Cycles sections are complete. Inspect the full-size frames and the two prop sheets. The album uses relative links and requires no server.
