# Geometry and performance review

Use the desktop WebGPU path on the same physical GPU with the same Chrome version and power settings. Run from web. Use a shared capture parent outside the checkout containing the local gallery lens records used by runtime-lenses.mjs and LiveDesktop. The comparison needs Python with NumPy and Pillow. Choose fresh sibling output names for each build. Do not run other graphics loads during timing.

## Find expensive cameras

```powershell
npm.cmd run build
node qa/lighting-run.mjs $root Fleet '.' 3840 48 1 --draws
node qa/poly-sweep.mjs $root Ranking Fleet
```

The ranking flags 10 million total triangles, 5 million sun triangles and 500 draws as investigation points. Expand each entry to find the largest groups. To catch new hotspots, append the previous sweep folder name to the ranking command. More than 5% triangle growth in any matched camera fails that comparison. Use these short samples for triage only.

## Measure the tradeoff

Include newly discovered slow views in both builds. Capture Before and Plates on the original build, rebuild the candidate and capture After and Check. Compare under fixed High at UHD with a 4531 × 2548 render buffer and 4× MSAA.

```powershell
$views = 'Skylight_haze|ChartLight_meridian|GunStudy_coil|Below_tools|SickBerth_daycot|QuarterGallery_log|Below_lights|Skylight_vault'
node qa/lighting-run.mjs $root Before $views 3840 150 2 --draws
node qa/lighting-run.mjs $root Plates $views 3840 0 1
# Apply change and rebuild here.
node qa/lighting-run.mjs $root After $views 3840 150 2 --draws
node qa/lighting-run.mjs $root Check $views 3840 0 1
node qa/poly-book.mjs $root Review Before After Plates Check
```

The two passes reverse camera order. FPS includes the final GPU drain. P95 describes submission intervals, which can include queue stalls. GPU time is the median hardware sample. Keep both passes and investigate inconsistent gains. This is an animated ship at each lens, so also check fast walking, rotations, crossing hatchways and firing. The CPU budget can temporarily fall back to drawing a complete sector.

An untimed frame after each measurement forces a sun update. The audit counts submitted triangles including instancing and repeated passes. Orthographic draws are classified as sun work, including any small fullscreen draws. Totals must agree with renderer statistics within 2%. Groups are material and mesh labels, so cloth can include ropes. Inspect the individual draw JSON before assigning work to a model.

The review exits with a failure on any of the following changes per view or overall.

- Over 3% more triangles or 5% more draws
- Over 5% slower FPS, 5% more median GPU time or 10% higher P95 submission interval
- Mean maximum-channel JPEG difference above 1 on a 0–255 scale, a 16 × 16 tile mean above 4, or more than 16 pixels changing by over 20

These are review thresholds. Inspect close details and shadow edges even on a pass. Keep source geometry, resolution and shading constant. Record independent timing and pixel evidence for any proposed simplification. The normal npm test suite also covers frustum crossings, shadow reach, cache movement, budget fallback and synthetic regressions.

## Scan walkable positions

Use the same build, capture root and Fleet sweep as above. The probe selector is independent of the fixed gallery lenses. Run the probe timing without concurrent GPU work.

```powershell
node qa/lighting-run.mjs $root Model Skylight_vault 3840 48 1 --load-model
node qa/load-scan.mjs $root Grid Model Fleet
node qa/lighting-run.mjs $root Trials '.' 3840 120 2 --draws --probes Grid
node qa/load-report.mjs $root WalkMap Grid Trials
```

Open WalkMap/index.html. The first step reads the uncropped startup geometry in a paused page. The second is a CPU-only sweep using the viewer's actual collision field and measured gun obstacles. It samples one safe point nearest each metre cell centre within the largest connected component of each deck, adjusts for headroom and scores eight headings. It does not prove access to every recess or model visibility along a continuous route.

Camera and directional shadow estimates are calibrated separately against the gallery draw counts. Entire camera families are withheld in turn for the reported cross-validation. Three independent probes per deck test low, median and peak predicted cost under the same daylight. The prediction error is signed so unexpected geometry stands out. GPU time is measured only at probes. Comparing each probe to the GPU times on other decks helps find shading and transparency costs. The thresholds rank follow-ups, without imposing a universal triangle budget. Rebuild the calibration after geometry, lighting or renderer changes.

## Per-camera 100 FPS target

```powershell
node qa/lighting-run.mjs $root Orbit '.' 3840 120 2 --draws --exterior
node qa/frame-review.mjs $root Gate Trials Orbit After
```

The gate requires all 21 first-person walking probes and all 12 sea presets. Append additional matched two-pass first-person runs to include them in the same check. Every repeat must clear the target. Count intervals strictly below 10 ms both by elapsed time and number of frames. Require at least 95% in each, plus more than 100 FPS over the full trial including queue drain. The report is written even on failure. Keep the GPU p95 alongside these results to distinguish submission stalls from expensive GPU work.

A pass would apply only to these samples. The goal applies to every first- and third-person position. Headless Chrome submission timing differs from display presentation. Final sign-off needs physical presentation timing, camera motion including rapid turns and transitions, free orbit, zoom, cutaways, other sun angles and weather. Keep High at its original resolution and visual settings throughout.

## Depth and submission pass

For a new comparison, create two builds in succession. Keep the original probe selection and run order. Use distinct sibling folders for each build. The following captures are for the revised build. Use the same commands on the original build with a different name prefix. Use the same eight-view $views selection from above for the gallery controls.

```powershell
node qa/lighting-run.mjs $root DepthDeck '.' 3840 120 2 --probes Grid --draws
node qa/lighting-run.mjs $root DepthSea '.' 3840 120 2 --exterior --draws
node qa/lighting-run.mjs $root DepthClassic $views 3840 150 2 --draws
node qa/lighting-run.mjs $root DepthDeck4K '.' 3840 0 1 --probes Grid
node qa/lighting-run.mjs $root DepthSea4K '.' 3840 0 1 --exterior
node qa/lighting-run.mjs $root DepthClassic4K $views 3840 0 1
node qa/depth-review.mjs $root Comparison BaseDeck DepthDeck BaseDeck4K DepthDeck4K BaseSea DepthSea BaseSea4K DepthSea4K BaseClassic DepthClassic BaseClassic4K DepthClassic4K
node qa/frame-review.mjs $root Target DepthDeck DepthSea DepthClassic
node qa/lighting-run.mjs $root Turns 'MGD_peak|LGD_peak|UGD_peak|HOLD_mid|beam' 3840 360 1 --turn --probes Grid --stages
node qa/turn-review.mjs $root Turns Motion
```

The camera count includes a depth-only draw of exact large opaque faces. It deliberately increases triangle submissions to avoid shading covered pixels. The 3% geometry alert still applies. Inspect the separate depth count in the comparison. The optional --stages flag instruments separate frames and captures WebGPU pass timestamps and copy extents. Nested passes can execute out of recording order. Existing timer queries may preclude collecting every pass in a sample. The --cpu-trace flag enables the Chrome sampling profiler for diagnosis. Exclude those runs from timing claims.

In the initial short middle-deck experiments the costliest view rose from 45.7 FPS to 69.1 with early depth, 75.0 with the shell and conditional lighting, then 80.8 after shared uniforms and batching. Those runs had different lengths. Use matched 120-frame runs in both orders for decisions. The first full comparison measured 45.5 to 86.0 FPS at this position. The fixed upper hatch gallery control improved from 63.1 to 94.8. Both remain below the goal.

## Baseline before the depth pass

On the RTX 5090 High run, the 41 timed controls missed the per-view pacing goal. Use the fixed walking probe file to repeat the same views across revisions. Re-selecting extrema after each change would silently move the cameras. The initial daylight results identify three different experiments.

| Priority | Evidence | Next controlled comparison |
| --- | --- | --- |
| Middle and lower gun deck, looking aft from forward | MGD_peak submitted 16.00M triangles at 45.5 FPS. LGD_peak submitted 14.24M at 49.1 FPS. The first middle pass submitted 1.05M instanced metal triangles and 5.62M shadow triangles. | Measure camera-only and shadow-only GPU times separately. Intersect the directional caster volume with occupied receiver bounds. Check hatch edges and gunports against full shadows before enabling any rejection. |
| Middle gun deck at ordinary counts | MGD_mid took 16.3 ms median GPU time at 9.23M triangles. That is about 4.2 ms above the estimate from the other decks. | Time the refraction copy, transparent layers, volumetrics and opaque shading separately. Test reuse of the same resolved colour only between panes with identical background inputs. Preserve overlapping glass and light shafts. |
| Exterior stern galleries | 59.7 FPS versus 85.5 broadside. Both first passes paid 5.12M triangles for shadows. The stern submitted 1.91M cloth section triangles plus 1.52M painted section triangles. | Test hull occlusion at finer granularity around open gunports, gallery panes and the waist. Keep visible rigging, silhouettes, glazing and interior sight lines. Compare both port and starboard during orbit. |

The numbers above do not establish that any one material causes a slowdown. Use isolated GPU timestamps and full-resolution replay pairs before accepting a change. A rejected test on the upper deck reduced work from 14.15M to 9.74M triangles but reduced FPS from 59.9 to 56.6. The retained version reached 63.1 FPS at 10.15M triangles.

## Follow-up by cost

- For long battery views, inspect painted frames, metal fittings and rope groups separately. Reorder poorly localized opaque index runs offline before considering smaller clusters. Compare upload churn during turns.
- For below-deck views with high sun cost, measure tighter caster bounds against a full-shadow control at dawn and noon. Keep geometry outside the camera that can project a shadow into view.
- If a triangle reduction fails to improve timing, inspect full-buffer copies, overdraw, shadow updates and CPU submission. A separate imported shadow mesh lost performance in the upper deck trial despite a lower triangle count.
