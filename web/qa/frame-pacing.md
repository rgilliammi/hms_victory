# High-quality WebGPU frame pacing

These checks support the [performance plan](performance-plan.md). Use the same deployed build throughout each series. Run from web with the existing capture root as $p, the LiveDesktop camera manifest and the LoadGrid data. Use fresh output names and run one browser workload at a time. The examples use PowerShell. Set `$env:VICTORY_REVIEW_SET = [guid]::NewGuid().ToString()` once for the whole series so its inputs and reports expire together. Clear it with `Remove-Item Env:VICTORY_REVIEW_SET` when finished.

## Renderer behaviour to protect

- The shadow cache now includes the projection scale used by the rope shader. To check it, keep the eye fixed, prime the shadow map at another field of view, then restore the camera with the cache frozen. The diagnostic flag is --shadow-history. Keep the ordinary full-frame comparison as well.
- Glass and pane copies project bounds into padded horizontal strips. The original full copy remains available when the bounds meet the eye plane, coverage is high or the backend lacks the expected copy path. Small disjoint uniform writes share one upload. Both changes depend on Three r188 internals. Retest after upgrading Three.
- Static gun transforms can be reused until state changes. Moving material batches can retain their original index buffers and trim offscreen ranges at their ends. The extra triangles between visible ranges trade GPU work for fewer buffer writes. A stationary camera resumes finer culling. Check both rotation and settling. Draw count or triangle count alone cannot measure the result.

## Timing and coverage

~~~powershell
node qa/lighting-run.mjs $p Scan '^(MGD_peak|beam)$' 3840 120 1 --probes LoadGrid --mixed --sweep
node qa/sweep-review.mjs $p Scan LoadGrid Atlas
node qa/lighting-run.mjs $p Recheck '.' 3840 300 2 --probes Atlas --live
$views = '^(MGD_peak|LGD_peak|QD_low|HOLD_mid|beam|galleries|high|headwork)$'
$turns = '^(MGD_peak|UGD_peak|LGD_peak|HOLD_mid|beam|high|galleries)$'
node qa/lighting-run.mjs $p Live $views 3840 300 2 --probes LoadGrid --mixed --live
node qa/lighting-run.mjs $p Turns $turns 3840 360 1 --probes LoadGrid --mixed --live --turn
node qa/lighting-run.mjs $p Back $turns 3840 360 1 --probes LoadGrid --mixed --live --turn --reverse-turn
node qa/turn-review.mjs $p Turns Motion
node qa/lighting-run.mjs $p Trace $turns 3840 360 1 --probes LoadGrid --mixed --live --turn --cpu-trace
node qa/profile-review.mjs $p CPU Trace
~~~

The sweep jumps once per cell and observes three frames, including a wait for the GPU. It samples predominantly expensive predicted headings, some alternatives, three pitches and a separate orbit grid. It measures transition cost. Use long replays to distinguish steady hotspots from isolated jumps. The map fits triangle count against observed jump time outside the current deck. Errors on held-out cells still include browser scheduling, prior camera state and shader work.

Live mode uses the normal animation callback with deterministic simulation time. End-of-run drain is included in throughput. Long drains indicate that submission times cannot establish smooth display. CPU profiles use the Chrome DevTools Protocol and include warm-up. Leaf counts attribute each sample once. Inclusive counts overlap. Native buffer writes may involve driver waits. Treat samples as diagnostic and never score profiled runs.

For a foreground display check set VICTORY_PRESENTMON to the local PresentMon executable and add --display to a live trial on Windows. This opens foreground Chrome and traces its GPU process. Use the same monitor and browser settings on both builds. Record actual monitor mode separately from the browser viewport. Run qa/display-review.mjs with the root, output folder and input folders. Verify a single presentation stream. On a display between 100 and 200 Hz, holding a frame for two refreshes misses the 10 ms deadline.

## Acceptance

Keep the original 21 LoadGrid, 12 exterior and 8 gallery views. Run qa/lighting-run.mjs with 3840 120 2 --draws for deck and exterior or 3840 150 2 --draws for gallery. Use the same camera selections with 3840 0 1 for stills. Pass each group of old timing, new timing, old stills and new stills to qa/depth-review.mjs. Run qa/frame-review.mjs on the three new timing folders.

~~~powershell
node qa/pace-report.mjs $p Review Atlas LiveBefore Live TurnsBefore Turns Back Recheck Display Frames Goal Motion
~~~

The report checks paired camera states and settings and reads the raw intervals. A failed gate returns a nonzero status after writing the report. Require >100 FPS and at least 95% of intervals and elapsed interval time under 10 ms on each repeat. Keep failed views visible. Image limits are mean error ≤1, worst 16×16 tile ≤4 and at most 16 pixels over 20 channel levels. A sampled pass cannot certify continuous navigation, every orbit or arbitrary lighting.

## Follow-up work

1. Profile again after prewarming the entire route. Separate first-use index allocation from steady writes, and attribute writes to their owning meshes and materials before changing buffers. Recheck near hatches, recoil and rapid reversal.
2. Check both turn directions on the lower deck and at the galleries. Verify the GPU cost of drawing surplus faces inside trimmed ranges. Keep the depth pass on the middle deck, where it reduces frame time.
3. Run `python -B qa/check-sweep.py "$p/Atlas/samples.json"` after rebuilding the survey. Keep the measured sweep. Predicted geometry load alone finds too few of the slow views to replace it.
4. Use a native 4K display and capture long traversals in addition to rotations. Test other weather and zooms and repeat regressions in alternating order.

Append the profile summary folder, fresh shadow control folder and current exterior stills folder to the report command for the additional diagnostics. Use `node qa/display-review.mjs $p MovingDisplay Moving` on a separate foreground turn run.

Run `python -B qa/check-present.py "$p/MovingDisplay"` and repeat on the fixed display folder. It checks the same presentation interval counts and separates the percentages of CPU frame starts, GPU busy durations and displayed intervals below 10 ms. GPU busy duration does not identify which pass caused a stall.
