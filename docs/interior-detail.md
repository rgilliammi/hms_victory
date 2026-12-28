# Interior detail pass

Better surfaces, repaired faults and loose gear beside the guns. The target is HMS Victory at sea in 1805, not the museum ship. Reference pictures and scans were used for study only and are kept outside this repository. No photograph, scan or texture made from one is included. All shapes and surfaces here are generated in code.

## Light below decks

The desktop viewer now reads directional returns from the assembled ship, with separate visibility around eight cabin, orlop and hold lights. The metal reflection follows the nearby port. Whitewash uses an original, editable Material Maker graph. Fine deck wear, dishing and pitch edges change shading over the existing cambered deck. The black fasteners and darker caulking are strongest on the lower gun deck. The portable renderer uses its own rebuilt geometry and baked daylight.

Trace a mess-table rope from its beam fitting through the lined board and batten to the stop underneath. At the middle deck capstan, look for a timber bearing within the gratings, the shot racks and the companionway. At the galley, look up through the paired daylights, then walk round to the spit on the aft face. Below the forecastle the two hinged openings lead to steps outside. The fore ladder remains the route to the deck above.

The galley appears in both working tour datasets. The [museum guide](https://www.scribd.com/document/603232025/Step-on-Board-HMS-Victory-National-Museum-of-the-Royal-Navy) describes the spit on the aft face. A [model builder comparing McKay with the current ship](https://en.henkvanluinen.com/hms-victory-1-48-pof/middle-deck/blog-middle-deck-2) identifies uncertainty in the screen. The precise 1805 glazing, provisions, deck fittings, ladder positions, light colours and lantern locations remain interpretations.

See [inspection and matched comparisons](../web/qa/photography.md#light-below-decks) for the camera controls, tests and known limitations, and [workshop instructions](../scripts/yard/README.md#interior-light-and-physical-fit) for the free painting tools and light bakes.

## Surfaces

| Surface | Change | Where |
| --- | --- | --- |
| Painted beams, sides, hull and carriages | Solid oil paint with small chips at seams, not streaked bare wood | `ship.js`, `finishes.js` |
| Decks | Paler, more even planks with crisp dark seams. Weather decks are greyer and less blotchy | `ship.js`, `finishes.js` |
| Gun carriages | Flatter ochre paint and grey elm trucks | `ship.js`, `finishes.js` |
| Rope | Paler, with softer shading between strands | `ship.js` |
| Handheld paint, decks and carriages | The same treatment. Handheld rope is unchanged | `aboardLight.js` |

## Repairs

| Fault | Repair | Where |
| --- | --- | --- |
| Lower gun deck ended in a torn black wall | Planked counter with two transoms, fitted to the hull | `repairs.js` |
| Open gap at the stern of the orlop | Boarded bread room bulkhead | `repairs.js` |
| Sacks looked like eggs, some with posts through them | Settled bags, bedded beside the posts | `repairs.js` |
| Stowed hammocks looked like stones | Lashed rolls with six turns of rope | `repairs.js` |
| Thick pinkish handrails at the hatches | Slim black rails and posts | `survey.js` |
| Captain's cabin glazing tore its own bars | Weaker bending for glass close to the eye | `yard.js` |
| Hull bands stopped short of the stem | Bands carried round the bow | `ship.js` |
| Ironwork below the channels looked like rope | Forged links | `channels.js` |

The counter planking and the bread room bulkhead are our own design. They fit the space but are not copied from a drawing.

## Gear beside the guns

`gunGear.js` builds it, and `repairs.js` calls it before the ship is split into sectors.

| Item | Count | Where it goes |
| --- | --- | --- |
| Overhead racks with rammer, sponge and worm | 54 racks, 156 staves | All three gun decks. Upper deck racks hold a pair |
| Rope sponge and rammer | 75 | Doubled over a hook beside the gun |
| Powder horn | 73 | Hung on a lanyard at the cheek |
| Handspike | 105 | Standing in a rope becket against the side |
| Made-up tackle fall | 106 | Frapped below the side tackle blocks |

`materials/gunGear.json` holds a clear place for each item at each gun. A row is `[rope [u, v, lift], horn [u, v], handspikes [v], falls [depth, depth]]` in gun coordinates: `u` outboard along the bore, `v` to the side, in metres. Null, an empty list or a zero depth leaves an item out. The `racks` entry gives each rack's distance from the centreline.

The places were found by an offline search against the assembled ship and the path of the tackle through full recoil. Edit a row by hand for a small move. After moving fittings near the guns, check the new views and the recoil again.

## Checks

- `npm test` runs `qa/gear-test.mjs`: recoil clearance, outward faces, deck limits and a triangle limit.
- `node qa/tour.mjs OUT` photographs every saved viewpoint. Add `walk` for plain views along each deck. `node qa/tourAboard.mjs OUT` does the same at the handheld stops. Use a folder outside the repository.
- On 27 December 2026 all 67 tests, the path check, the server check, the production build and the `standard`, `aboard` and `model` browser checks passed.
- Rope sponges and horns were also measured against the moving tackle at every gun to 1.2 m of recoil. Nothing touched.
- Cost at 1600 × 900 in headless Chrome with WebGPU on an RTX 5090, 14 views: 3 to 13% more triangles for the gun gear. Median frame time stayed below 10.5 ms. Any slowdown was smaller than the variation between runs. Slower devices were not tested.

## Limits

- The handheld view uses its own exported mesh. It has the new paint, decks and carriages, but not the gun gear or the shape repairs. It needs a fresh export.
- No source was found that powder horns stayed at the guns outside action in 1805.
- The gear shows the ship at sea with guns secured and messes rigged. Match tubs, salt boxes and cartridge cases belong to a ship cleared for action, which the viewer does not show yet.
- A full walk between decks and a review by someone who has not seen the work are still to do.

## Still to do, largest visual gain first

1. Curved side timbers and knees on the decks below.
2. Small timbers between the deck beams.
3. Great cabin stern windows, panelling and doors.
4. Gratings, shot rails and pillars at the hatches.
5. Weather deck sides, then the bow.
6. Gear for a ship cleared for action, and the magazine.
