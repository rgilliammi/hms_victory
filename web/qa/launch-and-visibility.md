# Startup, visibility and flashes

Run the production build from `web` with an installed desktop Chrome and Firefox. Use a fresh directory outside the checkout for each run. Group this comparison with one `VICTORY_REVIEW_SET`. Choose the parent `$p` first. Commands below use PowerShell.

## Opening a new profile

```powershell
$env:VICTORY_REVIEW_SET = [guid]::NewGuid().ToString()
npm.cmd run build
node qa/first-sail.mjs "$p/Firefox" firefox 1920 1080 180 standard
node qa/first-sail.mjs "$p/Chrome" chrome 1920 1080 180 standard
node qa/first-sail.mjs "$p/Portable" chrome 1920 1080 180 aboard
node qa/first-sail.mjs "$p/Link" chrome 1920 1080 0 standard 50
```

The launch clock starts at navigation. Record when the start button appears and when two animation frames have followed the click. The last command simulates a 50 Mbit/s link to the local preview. Use a frame count of zero only for startup. The ordinary route begins on the broadside, turns on the middle gun deck, in the cabin and on the quarterdeck, then orbits the ship. The portable trial uses its own opening view and settings.

The desktop run switches to High on entry. Keep the viewport, actual drawing buffer, browser, adapter and display refresh in the result. Compare the first 36 frame intervals at each camera separately from steady play. Check p95 and gaps over 25 ms as well as the average. Browser frame callbacks include display pacing. A 60 Hz screen cannot establish the project's 100 FPS target. Track host utilisation. Interleave the two builds, keep the test window visible and avoid concurrent rendering or video work.

### Matching a revision

Set `VICTORY_FIRST_COMMIT` to a Git commit ID for the control run, then remove the variable to measure the current production build. The local server builds the supported source changes in memory. If an input outside its supported list changes, check that input before relying on the comparison. With Firefox and the affected `835f632` control only, also set `VICTORY_FIXED_WAKE=1`. The release rejected a constant smoothstep at the bow. The control substitutes only the corrected waterline shader source and records its Git blob. Always label that exception.

### Comparing repeated trials

Run the control, then the candidate twice, then the control again. Keep the browser visible and retain every completed run. With `$p` as the shared review parent, pass the four directories in acquisition order.

```powershell
node qa/sailing-report.mjs "$p/A1" "$p/B2" "$p/B3" "$p/A4"
```

The report checks browser, viewport, drawing buffer, network settings, route, compatibility fixes and sample counts. A new desktop trial must show zero loose cargo instances at the initial exterior and both cargo groups still unbuilt. Missing counters also fail. A legacy control can predate those counters. The portable mesh has its own geometry checks. Confirm the same physical GPU and display refresh separately, especially when Firefox leaves the adapter fields empty. The baseline has a Git ID. The candidate is the current build, so record its revision and keep the files unchanged across the series.

The entry column averages each trial's longest initial gap at that stop. The other frame statistics pool measured intervals after the first 36 callbacks at each stop. `over25` counts intervals over 25 ms. The map groups exclude the five ordinary route legs. The camera list preserves repeated broadsides in order. Startup-only trials report no frame rate. Resource sizes are encoded response bodies visible to Resource Timing at the start button. Worker fetches, the HTML document and later requests are outside that figure.

### Reusing the performance map

The checked-in `sailing-probes.json` preserves the 14 shipboard positions and light directions selected by the previous map, without machine timings. The mixed route adds six sea views. The two positions per level include a busy area and an outlier. For a fresh survey, substitute the `probes.json` from `load-scan.mjs` or `sweep-review.mjs` and preserve it with the measurements. Use the same input for both revisions.

```powershell
$env:VICTORY_PROBES = 'qa/sailing-probes.json'
node qa/first-sail.mjs "$p/MapFirefox" firefox 1920 1080 180 standard
node qa/first-sail.mjs "$p/MapChrome" chrome 1920 1080 180 standard
node qa/lighting-run.mjs $p HighMap "." 3840 120 2 --mixed --live
node qa/lighting-run.mjs $p ShadowTransfers "^(UGD_cluster|MGD_cluster|HOLD_outlier)$" 3840 520 1 --mixed --live --check-casters
Remove-Item Env:VICTORY_PROBES
```

The first two runs append each recorded eye position and six sea views to the ordinary route. They keep daylight advancing and exercise turning. The HighMap command runs headless Chrome uncapped with the live animation loop and checks pose and lighting against the input. Report these throughput measurements separately. A list of probes samples the original map. Rebuild the map after geometry or navigation changes before making a claim about the whole ship.

To compare two uncapped maps, use the same probes, production configuration and camera order. For example, run the control as `HighBase` and the current build as `HighMap`. Record the revision of each. Use separate fresh output names on a repeat.

```powershell
$env:VICTORY_PROBES = 'qa/sailing-probes.json'
$env:VICTORY_FIRST_COMMIT = '835f632'
node qa/lighting-run.mjs $p HighBase "." 3840 120 2 --mixed --live
Remove-Item Env:VICTORY_FIRST_COMMIT
node qa/lighting-run.mjs $p HighMap "." 3840 120 2 --mixed --live
Remove-Item Env:VICTORY_PROBES
node qa/map-comparison.mjs "$p/HighBase" "$p/HighMap"
```

The comparison reads both the report and the raw timings in each folder. It rejects a change in camera, light, draw size, warmup or sample count. The second pass reverses the order. Group FPS includes queue drain time. For each camera, `allPassed` requires every pass to exceed 100 FPS and spend at least 95% of both frames and measured frame time under 10 ms. Count those cameras separately. An average can hide a single poor pass.

The final command exercises shadow updates as the ship rolls under daylight. Measure at rest relative to the hull, after the initial camera change. A single change to the visible set once rewrote more than two million indices in a frame. The check rejects rewrites over 262,144 indices or a test where the selection never changed. Inspect the largest update and how often it happens in the motion record. The test targets slow motion in the three named views. A sharp camera cut can legitimately invalidate most of a shadow.

Only opaque sun proxies may reorder whole blocks. The camera keeps face order. The cluster tests reconstruct the uploaded indices from pending writes across skipped draws and compare the exact set and winding with the direct selector. Use the lossless image comparison below as a second check.

## Pinpointing a delay

```powershell
$env:VICTORY_DIAGNOSE = '1'
node qa/first-sail.mjs "$p/Startup" firefox 1920 1080 90 standard
Remove-Item Env:VICTORY_DIAGNOSE
node qa/wave-sweep.mjs firefox
node qa/wave-sweep.mjs
node qa/print-upload.mjs firefox
node qa/print-upload.mjs
```

The diagnostic instruments WebGPU. Discard its timing for frame-rate comparisons. Read the marks, canvas transfers, shader creation records, upload sizes and camera transitions in `first-sail.json`. Check the exterior before visiting any cabin. The continuous hold floor, collision and common materials stay available. Loose ballast and cask instances are built independently on demand. A cut or an open line through aligned hatches can legitimately request both. Static enclosed sections can still require CPU work before their GPU buffers are needed. The portable viewer uses a prebuilt mesh.

The FFT test compares actual GPU displacements against the prior transform. A small kernel count by itself cannot tell whether the sea is correct.

A chart can take longer to upload than the whole room takes to draw. The print test decodes every full scan both ways, uploads it to an sRGB texture with the same vertical orientation as in the viewer and reads it back. Inspect maximum channel differences and time in the copy call. The production diagnostics check the chosen upload source and count shader builds on entry. Chrome benefits from an already decoded bitmap. Firefox currently performs better with the decoded image element. Check both after engine changes. The browser suite also turns both books and verifies that the requested pages and the bound textures agree.

For a new portable build, `node qa/bake-portable.mjs NEW_OUTSIDE_DIRECTORY --check` runs the same decoded geometry, ladder, room, helm, bow, rigging and image checks without storing JPEGs or a second report. Omit the flag to retain a visual review. Use a new directory for each bake.

## Visibility and transient light

```powershell
node qa/fit-watch.mjs --visibility
node qa/still-watch.mjs --check 192
node qa/gunnery-watch.mjs - battery gunport impact
```

The first command compares rapid camera cuts and settled views with a control that ignores hardware occlusion results. A delayed result from the last view can wrongly hide a whole deck. Interior concealment is separately checked against the fitted hull and planking in `node qa/browser.mjs standard`.

For a change expected to preserve the image, run `node qa/fit-watch.mjs --pair <commit>`. The pair uses lossless captures in memory and reports every pixel difference. Include `portrait beam` first when specifying a subset. With `VICTORY_MATCH_SURFACES=1`, also compare packed section streams. Revisit isolated differences against an unchanged build. Do not relax the threshold to make a camera pass.

The stationary watch pins each camera to the ship while time advances. It renders the same instant again without ocean and without spray. A frame brighter than both neighbours can be a material flash even when no water is visible. Compare uncompressed samples before examining video. The hold must stay dry and open ports must still show moving water. For video, replace `--check` with a new directory. To isolate an offending layer, set `VICTORY_FLASH_FRAME` and reproduce the same view order and pre-roll.

For keyboard routes through the two forward roundhouses use `node qa/heads-watch.mjs "$p/Heads" standard aboard`. For firing movies use a new path in place of the dash in the gunnery command. Keep camera, shot times and weather with the clips. Remove the review set variable when finished.
