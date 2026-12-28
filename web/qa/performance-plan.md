# Victory • Plan for sustained 100 FPS

**Decision — keep the target open.** Start with a matched live-loop timing test and an independent 4K image investigation. The first renderer experiment should isolate the depth pass. Treat the load map as a way to choose tests, never as proof that a position passes.

Read the [incident brief](performance-findings.md) for conditions and baseline results. The steps below are proposed work. No new rendering or timing runs were made for this review.

## Primary review

I reanalysed the 82 raw trial files and matched the 21 walking probes by name to LoadGrid/probes.json. The map predicts submitted triangles well in this sample, but using it as a stutter map would misdirect work. Across those 21 probes, Pearson correlation of predicted triangles with actual triangles was **0.95**, with mean frame duration **0.61**, and with submission p95 **−0.21**. These probes were selected by predicted load, so these are descriptive checks, not validation on unseen poses. Across the 12 exterior presets, actual triangle count versus mean duration was **0.02**. HOLD_low is a useful counterexample at 6.25M predicted and 10.2 ms mean versus HOLD_mid at 8.18M and 8.0 ms.

| Camera | Intervals ≥10 ms | Viewer timer ≥10 ms | Time outside timer ≥10 ms | GPU samples |
|---|---:|---:|---:|---:|
| QD_low | 17 | 0 | 14 | 18 |
| MGD_peak | 100 | 59 | 25 | 17 |
| galleries | 121 | 96 | 37 | 18 |
| high | 135 | 107 | 27 | 18 |
| beam | 40 | 21 | 0 | 18 |

Each row pools two 120-frame repeats. Count the three conditions separately on frames, cpuSamples and their pairwise difference. The columns overlap and two sub-10 ms components can also sum to a miss. The timer in [main.js](../src/main.js) measures wall time including possible driver stalls. The remainder includes harness work and scheduling. Neither isolates a hardware cause.

My priority is to verify the live loop and fix the three visual discrepancies before tuning by camera family. I would start with **QD_low versus high** because the timer evidence differs sharply. The normal loop schedules the next callback before calling the viewer. The benchmark awaits a queue slot before requesting a callback. Preserve both measurements. [budget.js](../src/budget.js) normally samples every 15 frames with one outstanding timer. [lighting-performance.mjs](lighting-performance.mjs) pools those sparse samples. A GPU p95 here can be determined by the second-largest reading. A delayed warm-up result can also land inside the trial. Investigate the aerial regression, but do not choose a shader rewrite on that evidence alone.

For the map I would rank by observed time over budget and prediction error alongside geometry. Retain the current probes for comparisons. Expand coverage around false negatives and motion boundaries, particularly HOLD_low, hatch openings, changes in visible panes and transitions between stable batches and individual draws. Test the predictive value on whole unseen decks and orbit arcs.

The motion files strengthen that split. In DepthTurns/MGD_peak_turn.json, 60 of 360 browser waits individually took ≥10 ms, only one queue wait did, and 97 viewer calls took ≥10 ms. In the beam orbit neither wait individually reached 10 ms, while 317 viewer calls did. These are elapsed times, not attribution to Chrome or JavaScript. The separate OverlapCheck run changed the distribution substantially and overlapped other capture activity. Treat it as a hypothesis only. The fixed headwork repeats alone varied from 97.3 to 66.2 FPS. Interleave unchanged controls before accepting a gain.

## Independent Astra review

GPT-6.3 Astra received the incident brief and raw evidence in a separate context, without the primary review. Both reviews were read-only with respect to the renderer. The following is a synthesis of Astra’s findings, checked against the saved runs.

1. **Separate measurement from optimization.** In the last 60 degrees of the middle-deck turn, 56 viewer calls alone reached 10 ms. Use that arc as a stress test. In the overlapping-wait beam experiment, 317 slow viewer calls fell to 61 and mean FPS rose from 80.9 to 110.9, yet just 67.7% of submission time qualified. A timer around a WebGPU call can include backpressure. One of six MGD profiling replays had zero timed passes. [pass-cost.mjs](pass-cost.mjs) skips render passes that already have timestamps and does not time compute or texture copies directly.
2. **Verify what changed in the three failed images.** All 79 sun groups had the same triangle counts before and after in each of beam, quarter and high. The entire increase in camera triangles in each was 713,829 depth-only triangles. Equal counts cannot establish equal geometry, transforms or shadow contents.
3. **Check bursts of work during turns.** Camera and shadow selection share a 4,200-chunk allowance. A changed index can invalidate a whole material batch. The 600,000-index upload check happens before a whole group is copied, allowing an overshoot.
4. **Measure glass separately.** The MGD profiling replay includes two 4531 × 2548 RGBA16F copies and a 2608 × 1047 copy. HOLD_mid has none and still stalls. Glass cannot explain all missed frames.

## How the reviews changed the plan

| Decision | Primary review | Astra review | Combined decision |
|---|---|---|---|
| First timing test | Contrast QD_low with high | Isolate scheduling and replay the last 60° of MGD | Use all three plus beam, with frame IDs and presentation evidence |
| First visual test | Compare against full shadow casters | Unchanged sun counts and a new depth pass | Toggle depth first against a full-caster control, then compare actual caster IDs and shadows |
| Where to optimize | Use map errors to find slow views that geometry misses | Inspect batch and upload bursts before redesigning visibility | Add those counters to timed routes and map the expensive transitions |
| Glass and materials | Exterior triangle totals offer little guidance | Copies are demonstrable, their cost is unknown | Measure copy and resolve costs against a no-copy control before modifying shaders |

Neither review supports lowering resolution, relaxing the thresholds, assuming a single bottleneck or claiming success from a faster average.

## Unified execution plan

### 1. Establish a trustworthy timing control

Use QD_low, HOLD_mid, MGD_peak, beam, galleries, headwork and high. Keep the original serial harness as a regression series. In a second series, instrument the normal animation loop with preallocated frame IDs and timestamps, without per-frame queue fences. Compare serial, overlapped and normal scheduling with matched motion and the same work. Run each separately, on an otherwise idle GPU. Record animation callbacks, viewer begin/end, queue completion where observed, final drain, GPU start/end and presented intervals where available. Report actual display mode and refresh. An uncapped headless run cannot prove physical delivery.

First repeat an unchanged build in both orders. Then interleave baseline and candidate in ABBA order with at least 600 measured frames per leg on the short list. Record first traversal separately from warmed runs. Tag asynchronous GPU samples by originating frame, exclude warm-up samples from steady state, and report sample count. Use buffered timestamp queries in a separate profiling run and check their overhead. Require repeatable improvements larger than same-build variation. If the normal loop clears QD_low but serial stalls persist, investigate measurement overhead separately and retain both results. If both stall, correlate the failing frame IDs with a browser trace before changing scheduling.

### 2. Resolve visual uncertainty alongside timing

Freeze pose, sun, rig, ocean, exposure, LOD history and preceding camera path. Capture lossless diagnostics in addition to the existing comparison. Start with high at pixel (2432, 1216), quarter (1648, 1760) and beam (1936, 1536), the top-left corners of the worst 16 × 16 tiles. Run a two-by-two test with depth on/off and full/selected casters. Compare actual caster IDs, transforms and shadow maps. Then isolate batching, shared shader inputs, intact cut mask and clipped refraction one at a time. Inspect shadow depth, receiver depth and final colour. If individual toggles cannot explain a difference, bisect combinations. Keep the original frame mean ≤1, worst tile mean ≤4 and ≤16 pixels above 20 unchanged. Check moving edges in both directions, including cutaway, dawn and noon. Reject any missing caster, pane, silhouette, new flicker or unresolved visual difference before sign-off.

### 3. Choose the first renderer change from measured costs

Repair profiling coverage first. Identify existing timestamps, account for compute, copies and resolve boundaries, and mark incomplete frames invalid. Keep synchronous readback out of timed trials. Compare **one change at a time** against its own unchanged control.

| If the trace shows… | Experiment | Reject when… |
|---|---|---|
| Depth costs more than the shading it prevents on high or beam | Compare prepass on/off for high, beam and MGD. In [earlyDepth.js](../src/earlyDepth.js), restrict work to opaque surfaces with demonstrated benefit. Use conservative selection with stability across transitions. | Benefit vanishes on repeated motion, or depth, cutaways or coverage differ |
| Rebuild, fallback or upload spikes coincide with slow calls | Record per-frame chunks, fallback triangles, index bytes, batch invalidations and draw counts. In [batchSectors.js](../src/batchSectors.js), test smaller stable groups and check actual size before copying. Split camera and sun budgets in [sectors.js](../src/sectors.js). Fall back to complete original draws. | More draws erase gains, spikes move elsewhere, or any stale geometry appears |
| Camera or shadow vertex work remains dominant on the batteries | Test tighter spatial groups and conservative same-frame occlusion against opaque depth. Preserve uncertain and transparent surfaces. Treat sun visibility independently, including offscreen casters. | GPU time fails to improve or gunports, hatch edges, shadows or rapid reversals disagree with the full reference |
| Resolve or copy cost dominates galleries or MGD | Trace [paneTexture.js](../src/paneTexture.js) and [optics.js](../src/optics.js) with HOLD_mid as a negative control. Crop only provably unused source pixels. Share a resolve only when no intervening draw changes sampled content. | Glass order, coordinates, reflections or refraction change, or timing gains are within noise |
| Surface shading, ocean or post-processing still dominates | Profile high against beam and a below-deck control. Isolate expensive passes in diagnostics only. Reuse invariant inputs or skip work with a provably zero contribution. | No repeatable end-to-end gain or a difference in texture, illumination, water or motion |

Use the smallest successful change. A faster diagnostic with an effect disabled is a cost estimate only. No quality-reducing diagnostic configuration ships.

### 4. Extend coverage without moving the baseline

Keep the 41 original cameras and five turns fixed. [load-scan.mjs](load-scan.mjs) samples eight headings at one pitch and FOV and selects the 15th, 50th and maximum predicted geometry loads per deck. [load-model.mjs](load-model.mjs) only collects selected geometry. Keep that fast scan. Add independent ranks for predicted duration, measured deadline misses, and unexpectedly expensive views. Include projected opaque coverage, sun draws, copy area, transparent overlap, sea visibility, draw count and camera change as candidate inputs. Compare with geometry alone on held-out decks and contiguous orbit arcs. Judge by the number of real slow views found at equal test cost, including missed cases among randomly chosen low estimates. Discard extra predictors if they fail to improve that result.

Refine around prediction errors and visibility transitions. Sweep reachable eye heights, pitch, headings, hatches, stairs, doors, cabin thresholds and routes between decks. Add orbit azimuth, elevation, distance, zoom, waterline, cutaway and transitions between modes. Include lighting and weather extremes. Report tested, failed and unmeasured regions separately. Predicted performance does not count as a timing pass.

### 5. Decide on evidence

Run the matched suite, both turn directions and long continuous traversals after each accepted change. Retest sites that failed in any prior build. Check both global and local behaviour by camera and route segment so a fast portion cannot conceal a slow one. Require the [existing gate](frame-target.mjs) independently on each repeat, preserve the image limits and inspect motion. Report p95, p99, worst interval, fraction of frames and elapsed time under 10 ms, GPU sample count and quality status. Keep the serial comparison series intact. Never relabel an improvement in the harness as a viewer speedup.

Before claiming the user-facing target, confirm presentation on a display capable of more than 100 Hz at the tested resolution, with the actual viewer and refresh configuration recorded. Run the [project checks](../../AGENTS.md) including standard, aboard, exterior preview and inter-deck navigation. A passing sample set is evidence for those samples only. Leave the universal target open wherever coverage or presentation is unknown.
