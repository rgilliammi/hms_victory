# HMS Victory model library

[All downloads](https://github.com/rgilliammi/hms_victory/releases/tag/v0.2.0) · [Checksums](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/SHA256SUMS.txt) · [MIT license](../LICENSE) · [Back to the viewer](../README.md)

Choose the fitted ship for interiors or the lightweight exterior for a background ship. These static models interpret Victory around 1805. The previews show the downloadable geometry without the viewer’s lighting or animation. The exterior GLB, Quick Look and hull study are simplified from the original export, so they leave out the refitted helm, bow and rigging.

| Preview | Download | Contents |
| --- | --- | --- |
| ![Fitted ship](thumb-victory-fitted.webp) | [Fitted ship](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Fitted.glb)<br>GLB · 113.5 MB | Interiors, rigging, 192 shared meshes and four embedded images |
| ![Blender scene](thumb-blender.webp) | [Blender scene](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Blender.zip)<br>ZIP · 95.9 MB | Editable import with 394 objects and packed images, saved in Blender 5.3.1 |
| ![Exterior](thumb-victory-exterior.webp) | [Exterior](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Exterior.glb)<br>GLB · 17.6 MB | Lightweight single mesh with vertex colour |
| ![Apple Quick Look](thumb-victory.webp) | [Apple Quick Look](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory.usdz)<br>USDZ · 30.7 MB | Exterior for augmented reality |
| ![Hull study](thumb-hull-study.webp) | [Hull study](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Hull-study.stl)<br>STL · 3.3 MB | Simplified solid hull, 160 mm long. Closed mesh, no physical print test |

## Ship sections

[Download all ten GLBs](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Sections.zip) · ZIP · 57.8 MB

Import at the shared origin in metres, with +Y up and the bow along +X. The poop section contains upper fittings only.

| Below decks | Upper works |
| --- | --- |
| ![Hold](thumb-hold.webp)<br>Hold | ![Quarterdeck and forecastle](thumb-quarter.webp)<br>Quarterdeck and forecastle |
| ![Orlop](thumb-orlop.webp)<br>Orlop | ![Poop deck · partial upper fittings](thumb-poop.webp)<br>Poop deck · partial upper fittings |
| ![Lower gun deck](thumb-lower.webp)<br>Lower gun deck | ![Upper cells and rig](thumb-rig.webp)<br>Rig and upper cells |
| ![Middle gun deck](thumb-middle.webp)<br>Middle gun deck | ![Hull and port lids](thumb-hull.webp)<br>Hull and port lids |
| ![Upper gun deck](thumb-upper.webp)<br>Upper gun deck | ![Fittings in ship coordinates](thumb-fittings.webp)<br>Fittings in ship coordinates |

## Individual props

[Download six props in both formats](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Props.zip) · ZIP · 9.2 MB

| Fitting | GLB · materials | OBJ · geometry |
| --- | --- | --- |
| Long gun | ![Long gun](thumb-gun.webp) | ![Long gun without materials](thumb-gun-obj.webp) |
| Carronade | ![Carronade](thumb-carronade.webp) | ![Carronade without materials](thumb-carronade-obj.webp) |
| Bell | ![Bell](thumb-bell.webp) | ![Bell without materials](thumb-bell-obj.webp) |
| Wheel | ![Wheel](thumb-wheel.webp) | ![Wheel without materials](thumb-wheel-obj.webp) |
| Capstan | ![Capstan](thumb-capstan.webp) | ![Capstan without materials](thumb-capstan-obj.webp) |
| Rudder | ![Rudder](thumb-rudder.webp) | ![Rudder without materials](thumb-rudder-obj.webp) |

[Full-size fitted ship](fitted.webp) · [Long gun](gun.webp) · [Wheel](wheel.webp)

## Working with the files

* The fitted GLBs use metres. Up is +Y and the bow points along +X. Keep vertex colours enabled and use both sides of the sail material. The Blender file is an editable conversion. Switch to Material Preview for colour and grain.
* In the sections pack, import Hold, Orlop, Lower, Middle, Upper, Quarter and Poop without centering them. Quarter includes the forecastle. Add Hull, Fittings and Rig for the rest. Parts are grouped by spatial region, so some beams and partitions extend across section boundaries.
* Sails, yards, flags and gun carriages are separate nodes. The ropes are static geometry. There is no skeleton or animation. The desktop lighting, weather, procedural shaders and interactive controls remain in the viewer.
* The props pack contains a long gun, carronade, bell, wheel, capstan and simple rudder. The bases sit at Y = 0. Choose GLB to preserve materials. The OBJ versions contain geometry and normals.
* Only the STL is intended for print experiments. It is derived from hull breadth samples with a closed top and keel. Check orientation, units and supports in your slicer.

## Reuse and export

Include the [MIT notice](../LICENSE) with copies or substantial portions. The embedded [rough wood](https://polyhaven.com/a/rough_wood) is CC0. See the [credits](../THIRD_PARTY.md). The thumbnails were rendered from the release files. The Blender preview comes from reopening the packed scene.

### Rebuild the models

Use Python 3.10 or newer with NumPy and Pillow, the [viewer dependencies](../web/README.md) and Blender 5.3. Run from the repository root. Set `OUT` to an existing folder outside the checkout. Use new sibling folders for each run.

```sh
python models/export.py "$OUT/Fitted"
node scripts/optical/bake-mobile.mjs "$OUT/Fitted/Victory-Fitted.glb" "$OUT/mobile"
python models/prepare.py "$OUT/mobile" "$OUT/Fitted"
blender -b --factory-startup --python-exit-code 1 -P models/studio.py -- "$OUT/Fitted" "$OUT/Studio"
```

The first step reads the checked-in walking mesh, `walkship.bin`, which is the only source of the current ship. The mobile bake takes the fitted GLB, keeps what is visible from outside, simplifies it and writes the miniature and USDZ. It stops if the hull has a hole. The preparation step adds the lightweight GLB and STL. The studio imports the exports, writes the six OBJ files, packs and reopens the editable scene and renders all 27 previews. The studio expects the mobile directory to be named `mobile`. These commands leave the installed viewer assets untouched. After reviewing the results, install the miniature and USDZ in the viewer:

```sh
python models/install.py "$OUT/mobile"
```

This also records the ship they came from in `exports.json`. `npm test` fails when `walkship.bin` changes without new exports. Loose tackle ends are laid by the viewer at run time and are not in the exports.

Before publishing new exports, check them in the [Khronos validator](https://github.com/KhronosGroup/glTF-Validator), inspect hull paint and sail attachments in a separate renderer, and reopen the Blender file with no external textures. Check file paths, credits and archive contents before upload.
