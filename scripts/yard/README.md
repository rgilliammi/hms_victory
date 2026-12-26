# Victory • Blender and lighting workflow

Start the viewer from the repository root with `Sail_Victory.cmd` on Windows or `sh Sail_Victory.sh` on Linux. All runtime inputs are checked in under web/src/materials or web/public/ship. Both launchers use Python. Blender is needed only to author new bakes. Keep the current viewer open for comparisons and use a new directory for each bake.

## Editing the masters

After generating the master below, open bake01/Shipwright.blend in Blender. Work in the Yard scene. Use Save As for an edited copy. Select the object by name and use Edit Mode. The export uses mesh coordinates, so moving the objects around the scene does not alter their placement aboard. Keep names intact.

* **Hanging knee** uses a live bevel. Edit the throat and lands in local Y/Z. Keep the same mounting envelope. The script evaluates and triangulates the mesh. The viewer sets the span, side and fastening positions at each mount.
* **Petal master** is a 385 by 385 sculpt grid. Change the height in local Z. Its height gradient bakes to a tangent-space normal map for the gallery bosses. Keep the grid order and XY spacing.
* **Bed ticking** is a 49 by 13 grid. Its Bolt rope group pins the perimeter. Scrub forward from frame 1 to 17 to preview. Change its starting folds or cloth settings, keep the grid order, and leave the point cache unbaked. Frame 17 supplies local positions. The viewer adapts the fabric to the berth.
* Other geometry is fitted by web/src/yard.js or the corresponding deck modules. This is a file of reusable parts, not the complete vessel.

## Rebuilding from the repository root

Use a fresh Python 3.13 environment. The scripts here were exercised with the Windows Python wheels for Blender 5.3.1, DracoPy 2.2.0 and embreex 4.4.0.post1. Keep Blender in its own environment if required for NumPy compatibility. The directory below is an example. Substitute a fresh path each time.

```powershell
python -m pip install bpy==5.3.1 DracoPy==2.2.0 embreex==4.4.0.post1 numpy scipy Pillow
New-Item -ItemType Directory -Path .\bake01
python -B scripts/yard/carve.py bake01
python -B scripts/yard/bake.py web/public/ship bake01
```

Run carve.py as a separate Python process with a trusted file. The command above generates the editable .blend and runtime assets. To use a modified master, append its repo-relative filename and choose a new empty output folder. The program does not open or save the current Blender UI session. On Windows the standalone module can warn about thumbnail caching or report allocations on exit. Check the files and reload them before adopting changes.

Review the output before installing. The runtime files are yard.json, carving.png and probes.bin. Keep the supplied sections.json with the current hull. Keep the editable master and the diagnostic sections.csv outside the web assets. Back up and verify the existing files before replacing any, then run the normal web build. No automatic installation is performed by the bake scripts.

### Geometry, light and material assumptions

* geo.py decodes the existing static Draco primitives. Recheck transforms, component matching and aperture masks if ship.glb is re-exported. Coordinates in the runtime are X forward, Y up and Z across the vessel.
* bake.py stores four square-root encoded channels in a 256 × 64 × 80 grid at 25 cm spacing. X varies fastest, then Z and Y. The channels measure sky, local openness, incident lantern energy and one diffuse bounce. It samples the static shell, approximate glass openings and lamp positions. The shader adds direct lighting and moving contact patches at runtime. Doors, loose objects and moving rigging are outside the static bake. Rebuild after structural changes or changing the light positions.
* Surface inputs are [rough wood](https://polyhaven.com/a/rough_wood), [oak veneer](https://polyhaven.com/a/oak_veneer_01) and [fine grained wood](https://polyhaven.com/a/fine_grained_wood) from Poly Haven under [CC0](https://polyhaven.com/license). Treat the normal and roughness inputs as linear data. The carving, rug, cabinet labels and tool set are interpretations.

## Repeating the viewer inspection

With Node 22+, run a loopback static server for web/dist. Open the exact URL in a new isolated WebGPU Chromium profile with remote debugging on loopback port 19412. Do not use an existing personal profile. The test activates the viewer, hides the controls, moves the camera and manipulates equipment in that tab. Use a fresh tab and an unused output directory. Close that browser and server when done.

```powershell
node scripts/yard/inspect.mjs http://127.0.0.1:18963/ survey01 19412 quarter,qd,cooper,bench,battery,cabin,linen,medicine
```

The final argument is an optional comma-separated list of view keys. Include medicine for the cabinet open/close test. Look at the captures as well as inspection.json. A nonzero exit signals a failed check. Walk coverage lists tested and navigable samples, not a pathfinding guarantee. The scan of static components uses bounds and deck-specific filters, then compares vertices with deck sheer and camber. The review arrays keep candidate crossings and unsupported slender shapes. A row contains mesh ID, nominal deck, XYZ centre, XYZ size, face count and minimum signed clearance in metres. Rings, coamings, the galley flue, ladders and attached fittings can legitimately cross a nominal surface. Review these by eye. This is not an exhaustive mesh intersection test.
