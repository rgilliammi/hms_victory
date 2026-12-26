# Victory under sail

Run the existing Sail_Victory.cmd at the repository root. The web build includes the light volume and the evaluated cloth. Blender and Python are only used for authoring.

## Loading and trim

The operating condition assumes 3,556 metric tonnes in seawater at 1.025 t/m³ with balanced longitudinal stores. See [The Trafalgar Chronicle, 2009](https://www.1805club.org/resources/1805_www4/books/TC-2009-Open/) for displacement and 7.44 m mean draught, and the [Society for Nautical Research tour](https://snr.org.uk/the-mariners-mirror-podcast/hms-victory-an-audio-tour-part-2-the-gundecks/) for the 4 ft 6 in lower gunports. The particular loading on 21 October is uncertain. The guns, sails and provisions motivate the choice of an operating condition. They do not form a measured weight inventory.

waterline.py applies the existing half-breadth corrections, reduces fullness below the load line, raises the run into the false keel below 5.6 m, includes the detached rudder at midships helm and integrates the outer envelope at 25 mm spacing. Keep the transforms in trim.js consistent. A second solution checks the same attitude at 50 mm. check.mjs rasterizes the rendered exterior at 40 mm to catch integration errors. The solver takes the longitudinal centre of gravity at the design centre of buoyancy. It fits the assumed mass and the lowest port rebate using the 30 mm hinge margin in hull.py. Waves are sampled at paired transverse radii of gyration in twelve longitudinal bands. The response uses damped heave, roll and pitch. Loading is fixed and sail changes affect the motion.


## Reproduction

Use fresh empty output directories. The Python tools require the same NumPy, DracoPy, embreex and SciPy setup as scripts/yard. The cloth script used bpy 5.3.1. Run from the repository root with repo-relative output directories in place of the examples.

```
python -B scripts/passage/waterline.py . HYDRO
python -B scripts/passage/radiance.py web/public/ship LIGHT
python -B scripts/passage/linen.py CLOTH
python -B scripts/passage/linen.py EDITED CLOTH/Linen.blend
```

Review the measurements and frame 22 in the Blender master. Preserve vertex order, object names and pin groups. The four outputs for web/src/materials are load.json, lining.json, probes.bin and cloth.json. The light field covers a 64 by 16 by 20 metre volume in X, Z, Y order on a 20 cm grid. It samples 72 directions, four nearby lamps and 18 first-bounce directions against the original ship export. Moving fittings, sails and port closures use the runtime shaders. Rebuild with the existing web build process after updating assets.

## Inspection

Use an isolated local WebGPU browser with a loopback debugging port, following the scripts/yard workflow. Navigate to the exact local viewer URL first. Supply a fresh output directory and a comma-separated set of view names.

```
node scripts/passage/check.mjs http://127.0.0.1:18963/main/?verify SURVEY 19412 beam,chart,locker,drawer,chest,medicine,hold,battery
```

The survey checks supported routes, all companionways both ways, battery contacts through five poses, loose objects, moving joinery and trim. Crossings and raised shapes are screening candidates. The profile uses 36 frames per view after warm-up. It includes all render passes. Performance varies with the browser and quality settings.

On foot, aim and press E to open or close. The opening stays selectable when a door swings away. Use E to lift and release objects, scroll to set distance, R or Shift+R to rotate, T for pages, click to throw and X to restore loose objects.
