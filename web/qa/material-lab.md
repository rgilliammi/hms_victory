# Installed materials

Run from `web` with Python 3, Pillow, NumPy and Node. Supply two existing
`bay.mjs --gallery` folders with their original JPEGs and `report.json`.
The lab runs offline. Use a new output folder beside the captures.

```sh
python -B qa/material-lab.py ../../runs/fair ../../runs/raking ../../runs/materials
```

To generate a matching pair after a build, use the same browser and device.
The example assumes an existing scratch parent outside the checkout.

```sh
node qa/bay.mjs ../../runs/fair-new --gallery --underway
node qa/bay.mjs ../../runs/raking-new --gallery --underway --rake --sun=-47
python -B qa/material-lab.py ../../runs/fair-new ../../runs/raking-new ../../runs/review --baseline ../../runs/fair ../../runs/raking
```

Open `index.html` to inspect the embedded PNG crops by material. Each links
to the full source JPEG. Keep the run folders together for those links.
The new `report.json` records frame hashes, camera and lighting data,
crop rectangles, measurements, changes and affected views. A hash is
verified when the input report supplies one. Older galleries cannot
prove their JPEGs still match the original capture.

Use `--check` in place of the output folder for an in-memory run. Add
`--strict` with a baseline to exit 1 on flagged comparisons. Pairing errors
exit 2. Comparing a pair with itself should yield zero changes and flags.

## Reading a comparison

The lab samples the nine onboard views at simulation time 8 seconds in
Standard mode at 1672 × 941. The camera and lighting checks protect the
fixed rectangles from drift. If the framing changes, inspect both lights
and update `POSE` and `SAMPLES` in [material-lab.py](material-lab.py).
The three moving exterior views are excluded.

Measurements use decoded display values. A view is affected when any
sample changes by at least two RGB levels on average under the same
lighting, or triggers a review flag. Flags indicate potential detail or
contrast loss, clipping or exposure drift. The sheet gives the thresholds.
Read these as cues for inspection. Geometry, shadows and JPEG compression
can also change a sample. The rectangles include nearby surfaces, especially
on ropes, and cannot isolate a shader or measure physical reflectance.
