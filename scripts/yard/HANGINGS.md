# Victory • Carving, drapery and cabin lighting

The live model uses web/src/applied.js, web/src/materials/fittings.json and the existing WebGPU materials. Python and Blender are only required for editing the fabric or feather. The generated file Fittings.blend contains two source objects, in metres, in the Fittings scene.

## Export

Use the Python 3.13 environment with bpy 5.3.1 described in README.md. From the repository root, substitute a fresh empty directory for the example name.

```powershell
New-Item -ItemType Directory -Path .\hanging01
python -B scripts/yard/loom.py hanging01
```

Use a trusted master. With the optional input omitted, the script creates a new editable master from the procedural defaults. Run the script in a separate process. To customise it, open a copy, select the Fittings scene, work in Edit Mode and preserve each vertex grid's resolution and order. The export evaluates the cloth from frames 1 through 16. Leave the physics cache unbaked. The local coordinates of the two objects drive the viewer. The location of the master on the Blender stage is for convenience.

* **Cot hanging** has 57 × 49 points. The top edge and the cord hold the cloth. Rings, tiebacks, stitched hems, tassels and sprays on the green curtain are made in the viewer from the same garment grid. The two berths share this mesh, mirrored and placed at the measured rails.
* **Curled plume** has 25 × 71 points. The three instances use different angles and depth. The central rachis and raised barbs follow the evaluated surface. The coronet, cannon barrels and colours are separate sweeps, with scallops fitted to the measured rail.
* **Export checks** compare the two fittings.json files from generating the procedural master and exporting the saved .blend into a second empty directory. The checked-in version matched byte for byte. A thumbnail cache warning from standalone Blender can occur in a restricted profile. Validate the exported files independently.

Review the JSON and the mesh in the viewer before adopting an edit. Back up and verify files before updating web/src/materials/fittings.json and rebuilding the web distribution. The authoring command writes only to its fresh directory.

## Fit and lighting

The source GLB has single-surface decks. The runtime duplicates only the six planking surfaces, offset 54 mm down to meet the existing beam heads, and bridges the boundary edges. No hatch is filled and the walking datum stays unchanged. The offset is a model fit, not a historical measurement. A new GLB requires rechecking component dimensions, fitting counts and aperture positions.

The three longitudinal cabin levels share an RGB occlusion texture. Projected static geometry is filtered separately for each height band at startup. The map darkens the floor under fixed furniture. It excludes loose props, which have separate moving shadows. Window highlights use reflected rays against three approximate arcs of glazing and fade with daylight. These approximations supplement the static four-channel light bake.

Run the local survey in README.md with plumes,alcove,berth,soffit,windowSeat,floorlight,joinery,cabin,ward,battery,medicine among the selected view keys. The expected fitted counts are six decks, 27 cushions, 90 extra floorcloth squares, 16 turned legs, three plumes and 46 scallops. Inspect both day and night. Go to → Close inspection contains the new views.

## Visual evidence
