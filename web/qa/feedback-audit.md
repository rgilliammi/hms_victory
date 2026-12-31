# Walkthrough checks

Repeatable checks for navigation, fittings and motion in the loaded ship. The portable viewer uses separately baked assets, so check both renderers. A startup or movement pass cannot establish that they look alike.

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

## Before and after comparison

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
| Sea flashes | Hide Sea during the same moving lower battery pan. Require a visible port response and flag large differences in the bottom 120 rows. Recheck these masks when the layout changes. |
| Manger | Test the exported wall and generated fittings against both swept cable sections plus 15 mm clearance. Also inspect the mess cords and their metal bushes. |
| Stairs | Test nine full-width assemblies for contact at each cheek and riser and review from above. Other open ladder risers are intentional. |
| Magazine | Check backing and jamb contact for every copper strip. Inspect the shelf ends from the entrance and from the passage inside the room. |
| Stern | Inspect the two folded crosses, gun pairs, tied stems and moulding from aft and from the quarter. Reconstructed ornament is interpretive. |
| Bread room | Sample 21 points across each of six knee feet, including both corners, with at least 10 mm behind the lining. |

Record the browser, renderer, viewport, drawing buffer, time and weather with each run. Rendered clips measure
appearance only. They support no frame rate claim.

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
beside the lower-deck table in lowerR14 through lowerR16. Check the open gunports change in the dry
control. Reject mismatched camera records and shifted images before attributing
any single bright pixel to the sea. The bottom quarter is a screening area only.
Open ports, gaps in furniture, specular reflections and clipped camera poses
require a visual check. Check both bow tracks and the forward stores alongside
both bread-room tracks. The original sacks are aft of the cockpit.

The forward framing check uses 21 samples along each of twelve knee feet on
the exported ship. The aft check includes both cheeks of eight timbers up to
the adjoining cockpit. The lower end needs at least 10 mm of cover.
