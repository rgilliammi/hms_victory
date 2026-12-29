# Victory performance incident brief • 28 December 2026

The target is above 100 FPS at least 95% of the time at every first-person and third-person camera. Retain High, full resolution, lighting and visual detail. No averaging away a failing camera. The current automated gate requires each repeat to average above 100 FPS and at least 95% of both intervals and their elapsed time to fall below 10 ms.

## Test conditions

RTX 5090, desktop WebGPU, headless Chrome, 3840 × 2160 viewport, 4531 × 2548 internal, 4× MSAA, automatic scaling off. Animated daylight at fixed camera poses, two repeats in reverse order, 120 frames each for map probes and exterior presets, 150 for gallery controls. Seven decks contribute three probes each selected from the load map. Separate motion diagnostics cover four rotations and a ship orbit at one degree per frame.

The harness waits for queue capacity at three frames in flight and then requests a browser frame. FPS includes final queue drain. Submission intervals, sampled GPU durations and physical display intervals are different measurements. No physical presentation data or exhaustive pose coverage is available.

| Fixed camera set | Before FPS | After FPS |
|---|---:|---:|
| 21 walkable probes | 73.1 | 104.9 |
| 12 exterior presets | 69.0 | 94.0 |
| 8 gallery controls | 81.5 | 105.8 |

23 of 41 averaged over 100. **Zero passed both repeats.** Standard viewer checks passed independently.

## What went wrong

- Even QD_low averaged 136.6 FPS with 7.34 ms GPU p95 but 24.0 ms submission p95. On the middle deck turn, 63 of 360 intervals accumulated at least 10 ms of queue and browser waits before drawing. The beam orbit had zero such waits but averaged only 80.9 FPS. All five turns failed. An exploratory overlapping-wait trial also missed the goal.
- MGD_peak rose from 45.5 to 86.0 FPS. Median GPU fell from 21.75 to 10.79 ms while total triangles increased from about 16.0 to 16.6 million including depth work. LGD_peak still costs 10.87 ms median GPU. The upper hatch control rose from 63.1 to 94.8 FPS.
- The slowest exterior preset, galleries, averaged 76.6 FPS with 25.47 ms GPU p95. The high aerial preset moved from 79.6 to 80.2 FPS but median GPU regressed from 11.58 to 14.23 ms and submission p95 from 16.5 to 28.9 ms. Causation is unresolved.
- 38 of 41 full-resolution JPEG pairs passed. Beam, quarter and high exceeded local error limits. The largest difference fell on a sail in a rigging shadow. Repeat captures of the new build reproduced those three images. This establishes repeatability, not which version is correct.

## Change and evidence boundaries

The measured revision combines an opaque depth pass, stable sector batching, tighter sun caster selection, shared shader inputs, conditional light evaluation, instancing and smaller refraction copy regions. These are combined before/after results. Individual effects cannot be inferred from them.

Under the local capture parent see DepthReview/results.json, DepthGoal, DepthMotion/turns.json, DepthTurns, OverlapCheck and the paired run directories identified in results.json. See [replay instructions](poly-review.md), [frame criteria](frame-target.mjs) and [benchmark](lighting-run.mjs). Machine-specific captures stay outside Git.
