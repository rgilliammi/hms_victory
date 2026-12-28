# Victory art review

## Capture and acceptance sequence

Use a fresh directory per run outside Git. The examples assume a production build and Chrome with WebGPU. Keep the same viewport, rig and version of Chrome for comparisons.

1. Run `node qa/studio.mjs ../../run/studio --rake` for six fixed angles per asset under both neutral and directional lighting. The manifest records dimensions and submitted triangles. Run `python -B qa/chase.py ../../run/studio` with Pillow and NumPy to flag broken dark marks in both gun profiles. This is a narrow visual alarm for the current framing. Use `--test` instead of a folder for the injected defect.
2. Run `node qa/bay.mjs ../../run/installed --mode=standard --rake` for the installation, trucks, breech, fall, reverse and row. Keep the original port pose for timing even if the bucket masks the breech. Use the oblique views for judging construction. Run `node qa/bay.mjs ../../run/light --lighting` for eight fixed views from dawn through lamplight and heavy weather. These are instant lighting conditions, not a settled sea trial.
3. Follow the [material lab](material-lab.md) for matched ship views. Compare frame timings with `node qa/bay.mjs ../../run/timing --trial --steady --mode=standard`. Use the same device, exposure and workload. Compare median and 95th percentile separately. Recheck both portable tiers after changes to shared geometry.
4. Give each reviewer the photos, study, prior output, current studio sheet and installed views. Identify reproductions and unknowns. Use explicit asset lists to bind all relevant files, including local references under the common capture parent. Keep third-party imagery outside Git. Do not infer construction details from the generated study.
5. After each round, inspect the largest issues in the three reviews. Test any geometric or shading defect against both the broken and fixed example. Preserve the rejected example when needed to reproduce the fault. Do not propagate the bay design to unrelated spaces while blocked.

### Reproducing the cast surface

With Blender's Python module, Pillow and NumPy run `python -B qa/iron.py ../../run/casting.webp`. This generates three seamless scalar fields through Blender noise. Inspect the result before replacing `src/materials/casting.webp`. The shader selects the tube via the shared tubeFinish value in the second UV set. Keep raised bands, hubs and cask hoops distinct. The material is a visual reconstruction. The Blender comparison via `qa/bay-cycles.py` uses simplified stock colours and is useful for large-scale illumination.

## Blind review before adoption

Use the seven decisions below separately. The older score sheet helps locate
weaknesses. A total score cannot grant acceptance. Any failed or unknown
decision keeps the work experimental, even with a unanimous preference.

| Decision | Evidence |
| --- | --- |
| History | Photographs or documentary evidence, with uncertainty and later restoration identified |
| Construction | Silhouette, joins, contact, attachment, motion and reverse views |
| Materials | Neutral surface response at close range, with a separate directional study |
| Artistic improvement | Independent reviewers see a substantial gain blind at playing distance |
| Installation | Survives a normal walk past, under different lights, with adjacent assemblies visible |
| Correctness | No new placement, rendering or recoil defects in the tested cases |
| Performance | Matched baseline and candidate frame times, geometry and memory, including asset cost |

### Single-gun experiment

Use `?render=standard&foundry` and inspect MGD_P09 on the middle battery beside
the entry port. The query selects the test on desktop only. The main viewer
and portable asset keep the standard finish. The trial has two extra near draws.
The baked atlas is data, not sRGB. Red stores short-range visibility, green
broad variation, blue relief. Its normalized UV pairs follow the source corner
order. Regenerate them together after changing the geometry. Baking takes place
in a clean directory outside Git. Start with an empty directory named RUN.

```sh
node qa/gun-stock.mjs RUN
node qa/bay.mjs RUN/control --portrait --rake --study --mode=standard --foundry
python -B qa/fitting.py RUN --optix
python -B qa/gun-master.py RUN --optix --save
python -B qa/softbox.py RUN
```

The offline reference uses Blender 5.3 Python, NumPy and Pillow. Omit
`--optix` for CPU rendering. The master fits the live mesh to the extracted
frame, preserving local normals and applying procedural finishes. Its ropes
use the captured segments, its surrounding deck has simplified stock shading,
and the outside world is a sky. The softbox image is staged. Never treat it
as measured illumination. Check the bake before adopting the two fitting
files in src/materials. Rebuild the viewer before comparing.

```sh
node qa/bay.mjs RUN/one --mode=standard --portrait --steady --rake
node qa/bay.mjs RUN/two --mode=standard --portrait --steady --rake --foundry
python -B qa/blind.py RUN one two
```

Provide only the shuffled images under RUN/blind to fresh reviewers. Keep
RUN/key.json private until verdicts are recorded. First rank realism, describe
the visible difference at normal distance and decide whether the close-up
passes. Then compare with a documented photo and the separately labeled
artistic study. Record evidence for and against the change before revealing
the key. Delete disposable duplicates after recording the results.

## Scoring

Run from `web` with Python 3.9+ and keep captures and reviews outside the checkout.

```sh
python -B qa/art-review.py init ../../captures ../../reviews
python -B qa/art-review.py check ../../captures ../../reviews
python -B qa/art-review.py test
```

Replace the example paths with local folders. `init` creates a **new** review folder and reads the studio or props manifest, falling back to top-level JPEG, PNG and WebP files when there is no manifest. To select individual assets instead, repeat `--asset ID=FILE`. Use the same ID to combine evidence. Supply paths relative to the capture folder.

```sh
python -B qa/art-review.py init ../../run ../../review --asset stove=studio/stove.jpg --asset stove=installed/grate.jpg
```

Give each role its own JSON file per asset. Work independently before comparing findings. Leave the catalog, asset, role and fingerprint intact. Enter a distinct reviewer name, integer points earned per category, a nonempty `reason` citing a view and any needed fix or retest, and a boolean `critical`. Flag a decisive defect even when the score would pass.

| Role | Maximum points | Evidence to discuss |
| --- | --- | --- |
| historical | history 20 | Identify the source, what it shows and where reconstruction begins. Generated studies guide finish only. |
| art | shape 15, material 20, light 10 | Compare silhouette, scale, surface wear and response to light. |
| technical | assembly 20, installed 10, performance 5 | Check support, interference, shipboard fit and measured runtime cost. |

`check` writes `REVIEWS/index.html` with relative evidence links, scores and reasons. Use `--html FILE` for another location on the same drive. Exit 0 requires every asset to reach **85/100**, three distinct reviewer names per asset and no critical findings. Exit 1 means blocked reviews. Exit 2 indicates an input or file error. Rerun after any edit. Each role is bound to its asset ID, capture names and SHA-256 of the current file bytes. Start a fresh folder after recapturing. A shared sheet change invalidates all its reviews. The tool checks recorded names and file identity, but cannot authenticate reviewers, assess the pictures or detect source changes without new captures.
