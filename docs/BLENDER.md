# Building the Blender scenes

The public project includes procedural source and runtime exports. Full generated scenes and preview renders stay local. Run offline steps from the repository root in Windows Git Bash or a Linux shell with GNU timeout. Add Blender to PATH before running the helper. The original workflow used Blender 5.3. Procedural lettering uses Blender’s built-in font. Use the authoring scripts to regenerate editable component masters in local output directories.

Use a fresh working directory for a rebuild. The scripts produce local caches and can replace scene files. The checked-in viewer already includes its baked inputs. Re-exporting the base model requires checking the fitted geometry and regenerating dependent data separately.

## Rebuild and render
On Windows, Git Bash calls `tools/run_limited.ps1` to cap CPU, memory and elapsed time. Linux uses GNU timeout and applies a virtual address space limit only when a third argument is given. Omit that argument if Blender requires a larger address space. Install Blender with bundled Python and NumPy before running the sail solver.

    sh run.sh collect_sails.py 400 8   # only after changing sails or cloth: solves them 4 at a time into cache/ (under 1 min)
    sh run.sh build.py 600 14      # rebuild the .blend (1-2 min)
    SHOTS=Hero,Bow_quarter,Stern_quarter,Macro_bow sh run.sh final.py 1500 12       # 4K stills; run the two halves
    SHOTS=Macro_stern,Macro_side,On_deck,Macro_deck sh run.sh final.py 1500 12      # side by side to save time
    sh run.sh check_ropes.py 100   # list rope ends that do not touch anything

`build.py` overwrites the .blend. Save hand edits under another name.

| Script | Contents |
|---|---|
| `core.py` | hull form equations, deck levels, mesh and rope tools |
| `hull.py` | hull shell, ports, stern, head, decks, boats, guns, deadeyes |
| `carve.py` | figurehead, stern figures, scrollwork, taffrail carving, lettering |
| `rig.py` | masts, yards, sails, standing and running rigging, anchors, flags |
| `cloth.py` | cloth solver that shapes every sail; results cached in `cache/` (safe to delete) |
| `sea.py` | ocean, bow wave and wake, foam, spray, bottle, cork, stand, lights |
| `materials.py` | shaders and flag images |

The ship's parts are parented to the empty `HMS_Victory` (heel 2.2 degrees, slight bow-up trim).

## At sea
`Victory_at_Sea.blend` is the same ship out of the bottle, under sail off Cape Trafalgar on a fair day. Images: `renders/sea_01...08_*.png`.

    W=8192 SPP=40 sh run.sh bake_sky.py 580 16   # clouds, only after changing them
    sh run.sh atsea.py 150 16                    # takes the ship from Victory_in_a_Bottle.blend; about 15 s
    sh run.sh final_sea.py 2400 14               # 4K stills; SHOTS=Sea_bow,... picks some

| Script | Contents |
|---|---|
| `seaworld.py` | sky, haze, coast, ocean to the horizon, bow wave and wake, water shader |
| `bake_sky.py` | cumulus as volumes, baked to `cache/clouds.exr` |
| `atsea.py` | strips bottle, stand and study; adds the sea world and cameras |

- Heading 077 deg with a west-north-west wind over the port quarter, which is how the sails were already trimmed. Sun bearing 140, 37 deg up.
- Four wave spectra: wind sea about 1.25 m plus a 0.95 m swell. Whitecaps appear where the waves fold.
- The coast is an invented silhouette at the right bearing, not a survey. Canvas is lightened for daylight in this scene only.

## Taken from published figures
- Gundeck 186 ft, beam 51 ft 10 in, waterline to main truck 205 ft
- 104 guns: 30 x 32-pdr, 28 x 24-pdr, 30 + 12 + 2 x 12-pdr, 2 x 68-pdr carronades
- Mast, yard, bowsprit and jib-boom lengths (main yard 102 ft 4 in, and so on)
- Three closed stern tiers (post-1803 refit)

## Surface details

Simulated canvas carries seams, linings, reef bands and patches. The hull uses chipped ochre, chalked black paint, port streaks and a salt line. The quarter galleries and figurehead use sculpted relief. The 1801–1816 royal arms are flanked by two cherubs.

## Limits

Hull lines follow equations fitted to the principal dimensions. Individual fittings, weathering, the coast and cabin furnishings are interpretations. The royal yards and driver spars were shortened to fit. The model shows an uncrewed ship.
