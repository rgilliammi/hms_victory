# HMS Victory model library

[All downloads](https://github.com/rgilliammi/hms_victory/releases/tag/models-v0.1.0-alpha.1) · [Checksums](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/SHA256SUMS.txt) · [MIT license](../LICENSE) · [Back to the viewer](../README.md)

![The exported fitted ship with sails set, rendered directly from the GLB](fitted.webp)

For a complete ship with interiors, start with **Victory-Fitted.glb**. For a background ship, choose the smaller exterior. These are static interpretations of Victory around 1805. Dimensions and fittings are approximate.

| Download | Size | What you get |
| --- | ---: | --- |
| [Fitted ship · GLB](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Victory-Fitted.glb) | 100 MB | Portable walkthrough geometry. 189 shared meshes, 2.76 million stored triangles before instancing, vertex colours and four embedded images |
| [Blender scene · ZIP](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Victory-Blender.zip) | 73 MB | Editable import of the fitted ship, saved in Blender 5.3.1 with 388 objects and packed images |
| [Sections · ZIP](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Victory-Sections.zip) | 55 MB | Eleven GLBs that assemble at a shared origin |
| [Props · ZIP](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Victory-Props.zip) | 9.3 MB | Six standalone objects, each in GLB and geometry-only OBJ |
| [Exterior · GLB](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Victory-Exterior.glb) | 18 MB | Single mesh miniature with vertex colour |
| [Apple Quick Look · USDZ](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Victory.usdz) | 31 MB | Exterior for AR |
| [Hull study · STL](https://github.com/rgilliammi/hms_victory/releases/download/models-v0.1.0-alpha.1/Hull-study.stl) | 2.5 MB | Simplified solid hull form, 160 mm long. Verified closed mesh, no physical print test |

## Working with the files

| Gun and carriage | Ship’s wheel |
| --- | --- |
| ![GLB of a long gun and carriage](gun.webp) | ![GLB of the double wheel](wheel.webp) |

* The fitted GLBs use metres. Up is +Y and the bow points along +X. Keep vertex colours enabled and use both sides of the sail material. The Blender file is an editable conversion. Switch to Material Preview for colour and grain.
* In the sections pack, import Hold, Orlop, Lower, Middle, Upper, Quarter and Poop without centering them. Quarter includes the forecastle. Add Hull, Fittings and Rig for the rest. Parts are grouped by spatial region, so some beams and partitions extend across section boundaries.
* Sails, yards, flags and gun carriages are separate nodes. The ropes are static geometry. There is no skeleton or animation. The desktop lighting, weather, procedural shaders and interactive controls remain in the viewer.
* The props pack contains a long gun, carronade, bell, wheel, capstan and simple rudder. The bases sit at Y = 0. Choose GLB to preserve materials. The OBJ versions contain geometry and normals.
* Only the STL is intended for print experiments. It is derived from hull breadth samples with a closed top and keel. Check orientation, units and supports in your slicer.

## Reuse and export

Include the [MIT notice](../LICENSE) with copies or substantial portions. The embedded [rough wood](https://polyhaven.com/a/rough_wood) is CC0. See the [credits](../THIRD_PARTY.md). The renders above show the exported assets themselves.

With Python 3.10+ and NumPy installed, run `python models/export.py NEW_DIRECTORY` from the repository root. Use an unused path outside the checkout. This regenerates the fitted GLB, eleven sections and six GLB props from the checked-in walking mesh. It does not change viewer assets. The Blender, OBJ, STL and miniature downloads are separate conversions.

Before publishing new exports, check them in the [Khronos validator](https://github.com/KhronosGroup/glTF-Validator), inspect hull paint and sail attachments in a separate renderer, and reopen the Blender file with no external textures. Check file paths, credits and archive contents before upload.
