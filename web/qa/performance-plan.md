# Victory • Plan for sustained 100 FPS

The target is above 100 FPS with at least 95% of frame intervals and elapsed time under 10 ms at every camera, at High quality and full resolution. It is still open. Do not lower resolution, relax the thresholds, assume a single bottleneck or claim success from a faster average. Treat the load map as a way to choose tests, never as proof that a position passes.

## 1. Establish a trustworthy timing control

Use QD_low, HOLD_mid, MGD_peak, beam, galleries, headwork and high. Keep the original serial harness as a regression series. In a second series, instrument the normal animation loop with preallocated frame IDs and timestamps, without per-frame queue fences. Compare serial, overlapped and normal scheduling with matched motion and the same work. Run each separately, on an otherwise idle GPU. Record animation callbacks, viewer begin/end, queue completion where observed, final drain, GPU start/end and presented intervals where available. Report actual display mode and refresh. An uncapped headless run cannot prove physical delivery.

First repeat an unchanged build in both orders. Then interleave baseline and candidate in ABBA order with at least 600 measured frames per leg on the short list. Record first traversal separately from warmed runs. Tag asynchronous GPU samples by originating frame, exclude warm-up samples from steady state, and report sample count. Use buffered timestamp queries in a separate profiling run and check their overhead. Require repeatable improvements larger than same-build variation. If the normal loop clears QD_low but serial stalls persist, investigate measurement overhead separately and retain both results. If both stall, correlate the failing frame IDs with a browser trace before changing scheduling.

## 2. Resolve visual uncertainty alongside timing

Freeze pose, sun, rig, ocean, exposure, LOD history and preceding camera path. Capture lossless diagnostics in addition to the existing comparison. Start with the worst 16 × 16 tiles on high, quarter and beam. Run a two-by-two test with depth on/off and full/selected casters. Compare actual caster IDs, transforms and shadow maps. Then isolate batching, shared shader inputs, intact cut mask and clipped refraction one at a time. Inspect shadow depth, receiver depth and final colour. If individual toggles cannot explain a difference, bisect combinations. Keep the original frame mean ≤1, worst tile mean ≤4 and ≤16 pixels above 20 unchanged. Check moving edges in both directions, including cutaway, dawn and noon. Reject any missing caster, pane, silhouette, new flicker or unresolved visual difference before sign-off.

## 3. Choose the first renderer change from measured costs

Repair profiling coverage first. Identify existing timestamps, account for compute, copies and resolve boundaries, and mark incomplete frames invalid. Keep synchronous readback out of timed trials. Compare **one change at a time** against its own unchanged control.

| If the trace shows… | Experiment | Reject when… |
|---|---|---|
| Depth costs more than the shading it prevents on high or beam | Compare prepass on/off for high, beam and MGD. In [earlyDepth.js](../src/earlyDepth.js), restrict work to opaque surfaces with demonstrated benefit. Use conservative selection with stability across transitions. | Benefit vanishes on repeated motion, or depth, cutaways or coverage differ |
| Rebuild, fallback or upload spikes coincide with slow calls | Record per-frame chunks, fallback triangles, index bytes, batch invalidations and draw counts. In [batchSectors.js](../src/batchSectors.js), test smaller stable groups and check actual size before copying. Split camera and sun budgets in [sectors.js](../src/sectors.js). Fall back to complete original draws. | More draws erase gains, spikes move elsewhere, or any stale geometry appears |
| Camera or shadow vertex work remains dominant on the batteries | Test tighter spatial groups and conservative same-frame occlusion against opaque depth. Preserve uncertain and transparent surfaces. Treat sun visibility independently, including offscreen casters. | GPU time fails to improve or gunports, hatch edges, shadows or rapid reversals disagree with the full reference |
| Resolve or copy cost dominates galleries or MGD | Trace [paneTexture.js](../src/paneTexture.js) and [optics.js](../src/optics.js) with HOLD_mid as a negative control. Crop only provably unused source pixels. Share a resolve only when no intervening draw changes sampled content. | Glass order, coordinates, reflections or refraction change, or timing gains are within noise |
| Surface shading, ocean or post-processing still dominates | Profile high against beam and a below-deck control. Isolate expensive passes in diagnostics only. Reuse invariant inputs or skip work with a provably zero contribution. | No repeatable end-to-end gain or a difference in texture, illumination, water or motion |

Use the smallest successful change. A faster diagnostic with an effect disabled is a cost estimate only. No quality-reducing diagnostic configuration ships.

## 4. Extend coverage without moving the baseline

Keep the 41 original cameras and five turns fixed. [load-scan.mjs](load-scan.mjs) samples eight headings at one pitch and FOV and selects the 15th, 50th and maximum predicted geometry loads per deck. [load-model.mjs](load-model.mjs) only collects selected geometry. Keep that fast scan. Add independent ranks for predicted duration, measured deadline misses, and unexpectedly expensive views. Include projected opaque coverage, sun draws, copy area, transparent overlap, sea visibility, draw count and camera change as candidate inputs. Compare with geometry alone on held-out decks and contiguous orbit arcs. Judge by the number of real slow views found at equal test cost, including missed cases among randomly chosen low estimates. Discard extra predictors if they fail to improve that result.

Refine around prediction errors and visibility transitions. Sweep reachable eye heights, pitch, headings, hatches, stairs, doors, cabin thresholds and routes between decks. Add orbit azimuth, elevation, distance, zoom, waterline, cutaway and transitions between modes. Include lighting and weather extremes. Report tested, failed and unmeasured regions separately. Predicted performance does not count as a timing pass.

## 5. Decide on evidence

Run the matched suite, both turn directions and long continuous traversals after each accepted change. Retest sites that failed in any prior build. Check both global and local behaviour by camera and route segment so a fast portion cannot conceal a slow one. Require the [existing gate](frame-target.mjs) independently on each repeat, preserve the image limits and inspect motion. Report p95, p99, worst interval, fraction of frames and elapsed time under 10 ms, GPU sample count and quality status. Keep the serial comparison series intact. Never relabel an improvement in the harness as a viewer speedup.

Before claiming the user-facing target, confirm presentation on a display capable of more than 100 Hz at the tested resolution, with the actual viewer and refresh configuration recorded. Run the [project checks](../../AGENTS.md) including standard, aboard, exterior preview and inter-deck navigation. A passing sample set is evidence for those samples only. Leave the universal target open wherever coverage or presentation is unknown.
