# Inspecting gaps in the assembled ship

Run from web with the same Chrome and Node setup as the browser smoke test. Build first if the production bundle is stale. Choose a fresh output prefix in an existing directory outside Git. Existing files are protected.

```sh
node qa/seams.mjs test
node qa/seams.mjs standard ../../desktop 4
node qa/seams.mjs aboard ../../portable 4
node qa/compare-seams.mjs ../../desktop.json ../../portable.json ../../matches.csv
```

The test command exercises a flush butt joint, a slit, a backed recess, a shallow groove, a wide opening and a taper. The scans start a private loopback preview and a headless browser, then stop both. Allow several minutes and several GB of memory. Use a coarser sampling interval for lower memory use. The default is 5 mm and the range is 3–10 mm.

## Reading a report

Open the HTML locally. Select a section, then try varying width to find wedges or through gaps to find unobstructed rays. Turn off the preview filter for the full inventory. Each section keeps depth thumbnails for its 32 highest scoring runs. The score favors projected length, clear rays and width variation. Red rings mark a sample at maximum width. Each image covers 144 sampling intervals on each side. X increases forward, Y upward and Z to starboard. Coordinates use metres in the ship frame. The JSON includes all runs. In JSON, open is the fraction of scanlines reaching empty space and a null depth means at least one through ray.

The comparison pairs runs in the same view and direction with representative points within 40 mm and maximum widths within three sampling intervals, nearest first. A paired result is repeatable evidence, not proof of a broken joint. Compare at the same pitch. For regressions, compare the same renderer before and after an edit. Changes in the widest sample can move a match. Recheck unmatched items.

## What the test measures

The scanner projects both sides of CPU triangles into 23 depth sections, including clipped interior views and two oblique views. A candidate drops at least 55 mm between lips within 18 mm of the same depth. The scan accepts up to 85 mm of missing samples and tracks consecutive rows for at least 75 mm and 2.5 times the maximum sampled width. Width and span are projected, with roughly one interval of sampling uncertainty for axis-aligned edges.

Inspect the geometry before repair. Deliberate spacing, surface decoration, stair treads and unrelated silhouettes can all pass the test. Multiple projections may flag a single feature. The desktop scan requests near sector indices. Portable uses the loaded index selection. Both include camera-hidden parts and may include alternative meshes. The scan excludes depth proxies, shader-only instances and the portable environment. It cannot reproduce GPU-only deformation, normal or material errors, backface visibility or z-fighting. Concealed, shallow, sub-pixel, very wide and steeply angled gaps can be missed. This is a triage tool, not a watertightness certificate.
