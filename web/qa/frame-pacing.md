# High-quality WebGPU frame pacing

Follow-up to the [performance plan](performance-plan.md). Use the same deployed build throughout each series. Run from web with the existing capture root as $p, the LiveDesktop camera manifest and the LoadGrid data. Use fresh output names and run one browser workload at a time. The examples use PowerShell. Set `$env:VICTORY_REVIEW_SET = [guid]::NewGuid().ToString()` once for the whole series so its inputs and reports expire together. Clear it with `Remove-Item Env:VICTORY_REVIEW_SET` when finished.

## What changed

- The shadow cache now includes the projection scale used by the rope shader. A zoom previously left the shadow of a rope at its former width. To isolate this, keep the eye fixed, prime the shadow map at another field of view, then restore the camera with the cache frozen. The diagnostic flag is --shadow-history. Keep the ordinary full-frame comparison as well.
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

For a foreground display check set VICTORY_PRESENTMON to the local PresentMon executable and add --display to a live trial on Windows. This opens foreground Chrome and traces its GPU process. Use the same monitor and browser settings on both builds. Record actual monitor mode separately from the browser viewport. Run qa/display-review.mjs with the root, output folder and input folders. Verify a single presentation stream. A 174 Hz refresh is about 5.75 ms, so holding a frame for two refreshes misses the 10 ms deadline.

## Acceptance

Keep the original 21 LoadGrid, 12 exterior and 8 gallery views. Run qa/lighting-run.mjs with 3840 120 2 --draws for deck and exterior or 3840 150 2 --draws for gallery. Use the same camera selections with 3840 0 1 for stills. Pass each group of old timing, new timing, old stills and new stills to qa/depth-review.mjs. Run qa/frame-review.mjs on the three new timing folders.

~~~powershell
node qa/pace-report.mjs $p Review Atlas LiveBefore Live TurnsBefore Turns Back Recheck Display Frames Goal Motion
~~~

The report checks paired camera states and settings and reads the raw intervals. A failed gate returns a nonzero status after writing the report. Require >100 FPS and at least 95% of intervals and elapsed interval time under 10 ms on each repeat. Keep failed views visible. Image limits are mean error ≤1, worst 16×16 tile ≤4 and at most 16 pixels over 20 channel levels. A sampled pass cannot certify continuous navigation, every orbit or arbitrary lighting.

## Results of the one-hour pass

Desktop High on RTX 5090, Chrome 159.0.8154.113, animated ship, daylight, 3840 × 2160 viewport, 4531 × 2548 drawing buffer, 4× MSAA and fixed quality. Runs below have different synchronization. Compare only within a row.

| Test | Earlier FPS | Current FPS | Current pacing passes |
| --- | ---: | ---: | ---: |
| 21 deck probes, serial | 104.9 | 106.8 | 0/21 |
| 12 exterior views, serial | 94.0 | 106.4 | 0/12 |
| 8 gallery controls, serial | 105.8 | 109.2 | 0/8 |
| Live rotation, first instrumented motion build to final | 101.5 | 121.5 | 0/7 |
| Live reverse rotation | — | 130.3 | 0/7 |

31 of 41 serial positions averaged above 100 FPS. Portrait, the light quarterdeck probe and the peak orlop probe regressed by 8%, 6% and 6% respectively. The first deck run may have overlapped the end of smoke testing. The table uses the isolated repeat. In the live fixed-pose series only the light quarterdeck and middle hold probes passed. Of 14 longer map replays, only the upper gun deck cluster passed. Some trials still drained hundreds of milliseconds of queued work.

Foreground Windows presentation improved on the six fixed controls relative to an intermediate build. None met the pacing target. Median GPU busy time on the middle gun deck was 10.77 ms, above the entire frame budget. Playwright's viewport exceeded the actual 3440 × 1440 display mode at 174 Hz. These trials cannot establish native 4K presentation.

All seven 360° foreground trials averaged above 100 displayed FPS, with no dropped presents reported. None passed both pacing thresholds. Each camera ran for 360 frames. The last column weights each interval by its duration.

| Camera | Displayed FPS | P95 ms | Frames under 10 ms | Time under 10 ms |
| --- | ---: | ---: | ---: | ---: |
| Upper gun deck | 130.3 | 11.45 | 66.1% | 49.4% |
| Middle gun deck | 108.8 | 11.46 | 41.6% | 26.0% |
| Lower gun deck | 107.7 | 11.48 | 41.5% | 25.6% |
| Hold | 113.3 | 11.46 | 48.7% | 31.7% |
| Beam | 137.1 | 11.46 | 72.6% | 57.0% |
| High | 127.6 | 11.47 | 64.1% | 47.0% |
| Galleries | 115.4 | 11.46 | 49.3% | 32.7% |

The previous 4K comparison failed on quarter, beam, galleries, stern and high. Current-lens shadow controls passed all 12 exterior comparisons with zero pixels differing by more than 20 levels. All 29 other views passed against the previous build. Motion still needs separate visual review.

### Next experiments

1. Run the Chrome profile again after prewarming the entire route. Separate first-use index allocation from steady writes. The hold spent 8.7% of CPU samples on a stack creating index buffers. On the middle deck attribute writes accounted for 8.0% of samples and on the upper deck one binding update path accounted for 8.5%. Attribute the writes to their owning meshes and materials before changing buffers. Recheck near hatches, recoil and rapid reversal.
2. Check the lower deck from 0–30° and galleries from 150–180° relative to the initial pose. Both turn directions spent over half their interval time in misses in those sectors. Keep the beam orbit as a regression control. Verify the GPU cost of drawing surplus faces inside trimmed ranges. Keep the depth pass on the middle deck, where temporarily bypassing it raised mean diagnostic time from about 10 to 16.6 ms.
3. Run `python -B qa/check-sweep.py "$p/Atlas/samples.json"` after rebuilding the survey. The geometry proxy found 34 of 273 slow deck jumps at a 10% sampling budget. Measured triangles and calls found 68. Adding lens and distance variables on the orbit set improved detection from 11 to 12 of 60. These results do not justify replacing the measured sweep.
4. Use a native 4K display and capture long traversals in addition to rotations. Test other weather and zooms and repeat regressions in alternating order. The strict goal remains open.

Append the profile summary folder, fresh shadow control folder and current exterior stills folder to the report command for the additional diagnostics. Use `node qa/display-review.mjs $p MovingDisplay Moving` on a separate foreground turn run.

Run `python -B qa/check-present.py "$p/MovingDisplay"` and repeat on the fixed display folder. It checks the same presentation interval counts and separates the percentages of CPU frame starts, GPU busy durations and displayed intervals below 10 ms. The beam orbit had 99.7%, 95.3% and 72.6% respectively. In the fixed middle deck view those figures were 14.0%, 19.9% and 13.7%. The beam warrants a presentation cadence investigation and the middle deck requires less GPU work. GPU busy duration does not identify which pass caused a stall.
