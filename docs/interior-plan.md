# HMS Victory interior improvement plan

Start with one complete gun bay and the passage beside it. A visitor should see where the deck load goes, how the gun is secured, where daylight enters and which surfaces a crew would touch. Walk from the stair to the port, look back into the ship and crouch beside the carriage. If the scene only convinces from a still camera, keep working on that bay.

Start the next graphics session with [the controlled battery trials](#3a-graphics-trials-for-the-middle-battery). This is a work plan for the sailing viewer. No museum changes, imported ship assets or new rendering dependencies are required. The first deliverable is a reproducible comparison, followed by a finished bay on both renderers. Expand only after that trial.

## Why change the review process?

The starting points are Victory revision `81f76c2` and the Constitution reconstruction workflow at `2273f23`. The observations below describe those revisions and an earlier local survey. They are not a new defect count.

| Evidence | Decision for Victory |
| --- | --- |
| Constitution's screening experiment reduced median topsail corner error from 15.23 to 7.46 pixels while moving an attachment row up to 2.52 m from its original position. | Fix supports, openings and contact points in ship coordinates before fitting a silhouette. Report the worst physical discrepancy alongside median image error. A better photo match cannot override a broken joint. |
| Victory's private catalogue lists 206 panorama derivatives from 13 stations. Only stations 01–03 are labelled lower, middle and upper gun decks, with 16 views each. The catalogue also lists 12 separate interior records. | Sixteen crops from one camera provide one viewpoint for depth. Check the subject and source before counting independent views. Do not use dockyard stations or another ship as evidence for a room. |
| An archived [seam survey](../web/qa/SEAMS.md) has 2,683 rows. Of 393 matches across both outputs, 351 recorded zero through fraction on both sides. | A matched depth step may be backed. Prioritize the other 42 for sightline checks, then inspect backed steps for missing contact. Re-scan the current build and group by joint. Keep single-renderer findings visible. |
| [Portable smoke checks](../web/qa/frame.mjs) compare 12 brightness tiles at four stops. [Desktop fit review](../web/qa/fit-review.mjs) has 12 fixed views at 960 × 540. The [opening audit](../web/qa/openings.mjs) checks static clearance. | Retain the fast checks. Add close crops and movement on both renderers. A clear ray also passes through an empty frame. A small floating button barely changes a whole tile. |
| [Prop sheets](../web/qa/props.md) cover loose items and selected installations. Some IDs change when the object moves. | Give each authored part a stable identity before batching. Match by that identity after a repair. Keep position, batch and triangle range as revision-specific attributes. |

Constitution's useful patterns come from its reconstruction plan, pilot reports, assembly checker, photo comparison code and independent review workflow. Adopt the separation of evidence, assembly and finish. Keep the process small. Victory already runs in browsers, so preserve editable high-detail masters but measure runtime cost at every step. Leave the private archive, worker scheduler and ship-specific measurements separate.

## 1. Freeze the trial before editing the scene

1. **Choose the bay.** Match panorama station 02 to a middle-deck port by counting intervening ports, beams, pillars and hatch edges. Confirm the side and frame from a plan or a second independent photograph. If ambiguous, record a representative bay and restrict conclusions to its construction type. Reserve the adjacent bay for a repetition test.
2. **Name the parts.** Start with port lining, lid, beam, knee, pillar, waterway, planks, carriage, trucks, breeching and tackle. Assign one owner to each shared contact. Record intended contact, working clearance or intentional opening, its tolerance in millimetres and why. Measure after export in Victory coordinates (+X bow, Y up, Z across). Check a known port, mast and deck elevation to catch mirrored axes and scale errors.
3. **Lock the comparison.** Extend the existing fit review with a shared camera list for standard WebGPU and aboard WebGL 2. Save actual view and projection matrices, viewport, simulation tick, sun, exposure, filter, quality, asset hashes and revision. Confirm both renderers frame the same landmarks. Capture the approach, interior elevation, grazing timber, axle and rope close-up, view through the port, reverse view and ceiling. Record one short walk across the detail transition. Repeat the unchanged control three times to measure noise.
4. **Keep evidence independent.** Record source family, feature, date, ship state, visible region, uncertainty and permitted use privately. All crops, depth predictions and splats derived from one capture stay together. Hold back a different capture family before fitting. If all sources were previously used, mark the result provisional and request a fresh view. Never describe a reused angle as independent validation.
5. **Separate eras.** Preserve the viewer's sailing configuration. Record restored finishes, visitor barriers, electric lighting and museum props separately. Use dated plans for construction constraints and photos for visible character. Label plausible additions. Do not project restricted photos onto distributed textures.

**Exit:** one review sheet with the current bay on both paths, numbered joints, an evidence map, a list of unknowns and measured baseline cost. No aesthetic changes yet.

## 2. Build a comparison that can catch a bad change

| Check | How it works | Deliberate failure it must catch |
| --- | --- | --- |
| Assembly | Export a part index before merging. Bind it to the final asset hash. Verify expected groups, contact distances, clearances and opening rays on the installed geometry. | Omit a truck, lift a pillar head, close the underside of a grate. |
| Camera | Verify projection and landmark residuals before comparing photographs. Where at least three independent calibrated cameras exist, fit without one and predict its landmarks. | Shift a camera. Route it to camera review instead of proposing a change to the hull. |
| Photo | Mask visitors, unsupported regions and restoration differences. Compare edge position, local contrast at two scales, brightness and colour separately. Preserve raw brightness alongside any exposure correction. | Remove a fitting from a known visible area. Keep that area in the mask even when the model lacks it. |
| Finish | Capture plain geometry, base colour, normal, roughness and lit views. Use fixed exposure. Move the light first, then move the camera. | Flatten or invert normals, set constant roughness, rotate timber grain, remove glazing. |
| Motion | Sample small camera steps along the passage and record visible part IDs, shadow coverage and frame time. Repeat in reverse. | Drop wheel fittings at a distance, produce an abrupt shadow boundary or introduce coplanar flicker. |

Use small synthetic fixtures in CI. Keep calibrated photos, masks, scores and full renders local. For locked render comparisons reject mismatched settings and stale part maps, then compare the same crops without automatic alignment. Rank suspicious regions and display their likely part, signal and second angle. A repeated signal across independent families raises priority. One credible missing support or obstructed passage is enough to block acceptance. Never average away a blocker.

**Exit:** the unchanged trial is repeatable, deliberate faults trigger the appropriate check, and an independent reviewer can locate each finding in the installed build. If a channel cannot be inspected, report it as untested.

## 3. Finish the first bay in dependency order

1. **Structure and function.** Inspect clay views from below and obliquely. Seat pillars on real bearers, finish reveals and plank ends, verify wheels on deck and align ropes with rings and blocks. Compare collision and stair clearance after changes. Retest open and closed ports where supported.
2. **Material scale.** Establish board widths and grain direction in metres. Distinguish face and end grain, painted knees, worn arrises, dull iron, polished handles and rope fibres. Use geometry for silhouettes and deep gaps, normals for shallow fibres, roughness for handling and localized masks for individual repairs. Compare three adjacent bays to catch repeated knots, wear and mirrored dirt.
3. **Light transport.** Trace the daylight route through ports and gratings before raising ambient light. Compare daylight, low raking sun and lantern night with exposure locked. Check bounced warmth under beams, contact shadows under wheels, light leaks behind the lining and highlight stability on glass. Inspect desktop material nodes and portable baked fields separately. Rebuild affected bakes after geometry changes.
4. **Runtime.** Compare the same walk before and after on the same device, browser and viewport after warm-up. Record median and p95 frame time, draw calls, triangles, texture bytes and peak memory where available. Start with a proposed review trigger of 5% worse p95 or 10% more texture memory beyond measured run variation. Repeat contested runs on an idle machine. Preserve visible fittings through distance transitions. Reduce hidden detail and duplicate textures first.

**Exit:** show the installed bay and its neighbor at eye level and crouched, in motion and at rest. Verify a held-back view if available. Record remaining uncertainty, actual costs and any difference between desktop and portable. Obtain visual sign-off before repeating the recipe.

## 3a. Graphics trials for the middle battery

**Next decision.** Can the existing viewer produce a clearly better gun bay by changing the light direction, sampling or finish inputs? Spend the first session answering that question. Defer the settings menu and ship-wide changes until a visitor can see the difference at normal viewing size.

The current local build already has 24 finish profiles, two baked diffuse bounces, 448 room probes with two roughness bands, a Cycles comparison and eight inspection channels. Treat these as the starting point. The prior 5.8 ms frame intervals on a high-end desktop were display limited. They tell us little about spare GPU time.

### First session, one controlled comparison

1. Build once and keep the bundle identifiers. Reuse [bay.mjs](../web/qa/bay.mjs), the inspection pass and [review tools](../web/README.md). The gallery and channel runs currently select Standard and the desktop harness forces quality 2. Allow the existing desktop profiles to be selected in the harness, keeping the default unchanged. Detect desktop by renderer family, since several branches currently test the literal mode name. Record requested and actual mode, physical buffer size, camera matrices, weather, tick, grade and exposure. Reject silent fallback.
2. Use the port view for diagnosis and the approach for the visitor's first impression. Keep reverse and row unseen until selecting a candidate. Use the same sun direction, port state, viewport, internal resolution and fixed simulation time. Warm each pipeline and let history settle. Compare Standard, Temporal, Reflection and Cinema using [settings.js](../web/src/settings.js). Standard uses MSAA. For causal comparisons add a temporary single-sample control with both effects off if needed. Comparing Standard to Cinema alone changes several variables.
3. Hold the winning pipeline fixed. Compare the current sun with a low sun that can actually reach the carriage and a sun on the opposite side. Inspect direct, indirect, fill and indirect specular separately. Close the port and check whether the light path disappears. If the selected hour simply misses the opening, record that result and retain physically correct shade. Keep the original gallery light as a control.
4. Match the [Cycles study](../web/qa/bay-cycles.py) to that camera and incident light. Its current studio sun, simplified materials and cropped shell confound comparisons. Check occluders and exposure with neutral grey materials before testing finishes. Use photographs for construction and surface character. Use generated studies for visual hypotheses only. Do not fit to invented windows, changed gun geometry or unsupported shafts of light.
5. Return a small comparison with one decision per gap. If neutral Cycles also fails, correct the light path or geometry first. If Cycles succeeds and the viewer fails, isolate the differing channel. If an existing profile solves the gap, tune or expose it and stop that line of work.

### Experiments in order of expected impact

Run one change at a time. Advance only the rows supported by the first session. The last column specifies when to end or redirect work.

| Trial and visible problem | Cheapest experiment in the current implementation | Evidence and stop rule |
| --- | --- | --- |
| 1. Broad, flat illumination under guns and beams | In [ship.js](../web/src/ship.js), temporarily mute each legacy fill, port glint and spill term separately. Hold the baked field fixed. Compare the threshold, shaded truck and overhead with exterior brightness locked. | Seek visible light direction with readable shadows at noon, dusk and lantern night. Replace a redundant term before adding a new one. Reject a global darkening trick or a second copy of the same reflection. |
| 2. Detached wheels, indistinct edges | At High the 4096 sun map spans 104 m, about 25 mm per texel before projection. First test a tighter, stable shadow footprint and tune bias with the existing filter in [budget.js](../web/src/budget.js). Isolate the existing 12-sample AO before changing its scale or radius. | Watch a moving hull, wheel contact, beam edges and the distant battery. Reject acne, crawling or lost rigging shadows. Only prototype one blended near shadow region if the tighter map proves useful and loses distant coverage. |
| 3. Uniform timber and flat paint | Substitute one measured, tileable oak source on the deck and one painted carriage. Reuse [finishes.js](../web/src/finishes.js), current grain coordinates and packed maps. Compare base colour, normal and roughness separately under moving light. Try higher filtering at grazing angles before increasing texture size. | Board-scale variation should survive down the aisle. Grain should follow each cut without repeating stains, baked highlights or sparkling. Keep the smallest mip chain indistinguishable on the walk. Replace the old source where it loses. |
| 4. Square stock and bright rope | In Blender, compare one worn arris and a loaded breeching bend against existing joinery and rope. Bake shallow detail. Spend geometry only where silhouette, contact or parallax changes. Reuse the existing rope path and distinguish hemp, tarred line and breeching. | Check both sides at arm's length and several bays away. Require muted shadow-side fibres, connected hardware and stable transitions. Drop strand geometry if mapped relief ties it. |
| 5. Weak or misplaced reflections | In [lens.js](../web/src/lens.js), compare current half-resolution SSR at quality 0.46 with higher trace quality, then full resolution. Inspect polished boards, iron and glass with the bright opening on and off screen. Isolate probe, analytic and traced light. | Follow the reflection as the camera moves. Keep a single fallback for missed rays. Fix probe placement or projection before increasing probe counts. Reject edge streaks, wet-looking dry oak or benefits visible only in magnified crops. |
| 6. Soft detail and shimmer | Compare fixed native resolution, modest supersampling and the existing temporal resolve. Inspect the history exclusions for instanced and procedural objects before changing the entire AA algorithm. | Pan across tackle, gun rows, gallery bars and sails. Reject ghosting, smeared clouds and unstable fine lines. Keep history disabled where reliable previous positions are unavailable. |
| 7. Remaining indirect-light error | Only after the above, test a denser bake in one bay or a directional sky response using the existing [baker](../scripts/aboard/transport.py). Compare against matched Cycles with direct light disabled. | Require a visible improvement under beams and near openings across multiple sun directions. Choose one representation. Retire displaced data and shader terms. Keep the existing bake if it ties. |

### What belongs in the PC settings menu?

Keep [main.js](../web/src/main.js), settings.js and budget.js as the existing owners of quality, renderer selection and timing. Derive effective settings from one preset plus sparse overrides. Do not clone shaders per preset. The following is a shortlist to qualify, not a requirement to ship every switch.

| User choice | Proposed behaviour |
| --- | --- |
| Auto, Low, Medium, High | Preserve existing choices. Auto adjusts resolution first. Show actual scale and timing availability. Never change locked manual settings silently. |
| Frame target and resolution | Offer measured targets such as 30, 60 and 90 fps for adaptive quality. Show internal pixels beside percentage. A target guides adaptation and does not guarantee a frame rate. Cap by device limits and pixel budget. |
| Image stability | Keep the existing renderer profiles as the tested combinations of AA and reflections. Clearly identify changes requiring a renderer restart. Keep weather separate when comparing profiles. |
| Shadows and reflections | Expose quality independently only if the corresponding trials demonstrate useful, distinct tradeoffs. Keep AO sampling, bias, history weights and trace thickness internal. |
| Surface detail | Select one asset tier before loading. Offer a high-resolution pack only after a measurable close-view win. Keep portable downloads independent and avoid loading both packs. |
| Ultra and stills | Add Ultra only if it wins during motion at a stated frame budget. Send still-only gains to existing photo mode. Keep portable and XR on their own tested budgets. |

### Red-team review and merge criteria

- **A better screenshot can conceal a worse game.** Compare randomized, unlabeled pairs at normal size. Write down the intended improvement first. Require a clear preference in the target view and one held-back view, confirmed during movement. If reviewers cannot name the improvement, drop the change. Mark solo reviews provisional. Record regressions separately.
- **More code can hide duplicate work.** For each trial record files changed, net runtime lines, shader variants, passes, texture bindings, decoded memory and bytes transferred. Name the old path removed or the specific compatibility reason it stays. Delete trial flags and losing implementations. A new permanent pass, dependency, runtime asset family or shader fork needs its own visual and cost evidence. Keep the busiest desktop material within the current 16 sampled textures.
- **A fast machine can hide cost.** Run three warm alternating baseline and candidate pairs on the same idle device. Measure CPU and GPU separately where supported, frame p50 and p95, startup, shader compilation stalls and residency. Use the existing GPU timer. Mark unavailable timings unknown. Apply the 5% and 10% review triggers above. For an optional tier report whether it sustains the chosen budget, for example 16.7 ms at 60 fps. Test effects together once finalists are chosen.
- **A single bay can overfit.** Before rollout, repeat the route both ways, test open and closed ports, verify cabin glass and exterior rigging, then refresh all twelve views with unchanged cameras and the chosen profile identified. Keep the local comparison layout idealized left and current right. Keep private imagery outside Git. Recheck portable independently. Do not claim physical headset or phone performance from desktop emulation.
- **Reject speculative infrastructure.** Defer a second GI system, full-scene ray tracing, blanket tessellation, 8K runtime maps, global volumetric fog, a new upscaler, additional bloom and a matrix of independent UI toggles. Reopen an item only with a named failed view, evidence that a cheaper fix failed and a bounded test that could disprove the idea.

Record each decision in the existing review ledger. Use one row per experiment.

| View and gap | Single change | Blind result and motion | GPU p95 / memory / download delta | Runtime cost and removed path | Keep, revise or drop |
| --- | --- | --- | --- | --- | --- |
| Port and approach | Existing profiles at exposure 1.88 | Unblinded. Changing profile alone left the bay flat | Port GPU medians in ms, Standard 1.99, Temporal 2.15, Reflection 3.05, Cinema 2.51 | QA only | Keep Standard as control |
| Threshold and carriage | Rotate incident light, close ports, match cropped Cycles | Gangway projects distinct shadows through open doorway. Closing gunports leaves doorway light | Same sun map allocation | Reuse weather and directional light | Keep optional rotation |
| Timber, iron, rope and contact | Combined finish, fill and shadow changes | Route and reverse stills inspected. Interior remains brighter in shadow than Cycles | Matched port GPU p95 3.40 to 3.24 ms, approach 4.20 to 4.13 | No added draws, triangles or texture assets. Reduced duplicate fill | Keep provisionally, no isolated attribution |
| Approach reflections | Increase trace quality then resolution | Marginal at normal size | GPU median 3.23 to 3.62 to 7.49 ms | QA override only | Drop full-resolution default |
| Approach detail | Native, supersampled, full AO separately in Reflection | No case for a new preset | GPU medians 2.44, 4.80, 2.93 ms respectively | Existing passes | Keep existing resolution controls |

Chrome 159, RTX 5090, 1280 x 720 viewport, High, 1510 internal pixels wide for the profile comparison. Use only port and approach from the initial profile run. The first paused heading manipulation did not rotate the sun. Subsequent lighting trials use the weather control and check incident direction. Timings are short samples, not evidence of a speedup. The cost sweep reports the median of three medians. No independent preference test or physical mobile/XR measurement yet.

### Follow-up measurements

The same machine and cameras were used for the material and lighting trials. Comparisons are visual reviews and short GPU samples. They do not establish statistical significance.

| Experiment | Observation | Decision |
| --- | --- | --- |
| Nine individual contributions muted one at a time, plus a duplicate control | In the port view removing baked return changed mean absolute RGB by 8.81 levels out of 255. Separate deck spread changed it by 0.87, direct port fill by 2.37 and warm overhead return by 2.12. Sky fill for the helm and stern was inactive here. | Remove the redundant spread on deck. Keep the field. Bias the port and warm return toward the sunlit side. Preserve off-camera lighting. |
| Four subcell origins with 256 rays per voxel and less blur vs 64 rays at centre | Same grid and probe sizes. Mean absolute display difference 0.95 to 1.15 levels across five views, no clear improvement at walking scale. | Retain the original transport asset. Keep the offline dense sampling option. This tests integration noise, not a finer runtime grid. |
| Oak veneer scan at 512, 1024 and 2048 with mipmaps, plus 1x and 16x vs 8x anisotropy at 1024 | 512 loses fine grain near the truck. The 2048 pack costs 7.96 MB and higher anisotropy gives little improvement at approach. | Use 1024 at 8x. One 1.78 MB map replaces 3.33 MB of normal and roughness downloads on desktop. The scan supplies surface detail, not evidence of historical timber species or veneer construction. |
| Blender raycast and bevel sampling | The three-strand envelope has a deeper recess and about 60 percent local visibility in the groove. The high-resolution worn bevel midpoint lies 0.232 radii from the bounding corner. | Transfer profiles onto existing beam and breeching vertices. No new triangles or draws in eight views per renderer. |
| Sky-only Cycles and directional light hidden in WebGPU | The doorway stripe disappears. The viewer retains a brighter overhead and weaker local shielding. Its analytic bounce, lamps and sky remain active. | Keep the controlled view. The next diagnostic should separate light leaking across solids from tone mapping and eye adaptation. |

After the combined pass the port GPU median changed from 2.03 to 1.98 ms and approach from 2.37 to 2.38 ms. Raking p95 rose from 2.59 to 3.10 ms in the short run. Do not infer a speedup. Desktop texture count fell from 91 to 90. The portable renderer retains its own material and lighting budget.


## 4. Roll out by risk and visitor route

| Order | Area | What to prove before moving on |
| --- | --- | --- |
| 1 | Middle battery, then lower and upper gun decks | Long rows retain wheel and tackle detail. Each deck has its own spacing and finish. Stairs, capstan and grates work from both directions. Check the lower hull for moving bright seams underway. |
| 2 | Wheel, roundhouse, skylight and Great Cabin | Check all 75 glazed openings per model for clearance. Inspect representative window types from both sides for reflections at grazing angles, subtle distortion, transmission and intact frames. Walk around the mizzen, table and painting. |
| 3 | Wardroom and cabins | Review chair and peg garments as separate gravity-supported drapes. Check button attachment, cloth compression, papers, instruments and furniture against actual supports. Inspect isolated sheets and installed views. |
| 4 | Galley, mess and berths | Verify stove back and flue, hanging provisions, cookware, hammocks and overhead ties. Check silhouettes against bright ports and clear walking routes. |
| 5 | Orlop, surgery, cable tiers and hold | Follow the saw teeth to the blade, cable tails to their coils and casks to supports. Inspect lantern falloff, dark adaptation and adjacent hull surfaces without crushing shadow detail. |

For each area repeat the unchanged approach, close-up, oblique, reverse and neighboring joins. Test the passage into the next room before closing the current one. Historical trouble spots are regression cases, not assertions that the defects still exist.

## 5. Handoff, storage and release

- Keep a small text ledger per area with feature ID, revision, evidence status, joint owner, measured residual, severity, correction, retest and remaining unknowns. Reopen dependent checks when geometry, cameras, shader code or baked assets change.
- Have someone other than the builder inspect randomized before/after crops and the actual route. Reveal versions after recording findings. Distinguish physically verified, visually reviewed, inferred and untested claims.
- Extend the [capture budget](../scripts/capture-budget.mjs) to fit reviews and prop sheets before expanding the batch. Estimate peak output including temporary downloads and movie frames. Keep one active baseline and one candidate under the shared 512 MiB allowance. Retain approved masters separately. Remove disposable frames after checking dependencies. Store no private paths or imagery in Git.
- Run the [viewer checks](../web/README.md), including local desktop smoke, openings, seams, depth, walking and portable export verification. Keep CI fast with deterministic fixtures. Record actual hardware for mobile and XR, or mark those platforms untested. Do not replace expected frames simply to make a test pass.

**Original handoff** — Report which gaps survive the existing renderer profiles and matched lighting. Select the highest-impact remaining experiment from section 3a before expanding the work.
