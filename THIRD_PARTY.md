# Credits and redistribution

The project [license](LICENSE) covers original contributions. Keep the notices below with redistributed components. The dependency versions are recorded in [package-lock.json](web/package-lock.json).

## Software and type

| Component | Source and license |
| --- | --- |
| Three.js | [Three.js](https://github.com/mrdoob/three.js), [MIT](web/public/licenses/three.txt) |
| KTX-Parse | Bundled by the Three.js KTX2 loader. [Upstream](https://github.com/donmccurdy/KTX-Parse) and [MIT notice](web/public/licenses/ktx-parse.txt) |
| zstddec and Zstandard | Decoder and embedded WebAssembly from the same loader. [Upstream](https://www.npmjs.com/package/zstddec) and [MIT and BSD notices](web/public/licenses/zstddec.txt) |
| Meshoptimizer | [Meshoptimizer](https://github.com/zeux/meshoptimizer), [MIT](web/public/licenses/meshoptimizer.txt) |
| Draco | Decoder and WebAssembly wrapper from the Three.js glTF distribution. [Upstream terms](https://github.com/google/draco/blob/main/LICENSE) and [license copy](web/public/licenses/draco.txt) |
| Basis Universal | [Binomial](https://github.com/BinomialLLC/basis_universal), [Apache 2.0](web/public/basis-license.txt) |
| Alegreya Sans and IM Fell DW Pica | Fontsource packages under the SIL Open Font License. [Alegreya Sans](web/public/licenses/alegreya-sans.txt) and [IM Fell DW Pica](web/public/licenses/im-fell-dw-pica.txt) |

Biome and Playwright Core are development tools for code checks and browser testing. The viewer runs independently of them. Versions and package licenses are recorded in the lockfile.

## Materials and period sources

- [Rough wood](https://polyhaven.com/a/rough_wood), [oak veneer](https://polyhaven.com/a/oak_veneer_01) and [fine grained wood](https://polyhaven.com/a/fine_grained_wood) come from Poly Haven under [CC0](https://polyhaven.com/license). These inputs also inform the derived material maps. The packed deck and carriage detail uses the 2K diffuse, OpenGL normal and roughness maps from Oak Veneer 01 by Jenelle van Heerden (1.83 m square).
- The [historical source list](web/public/history/SOURCES.md) identifies Jacques Nicolas Bellin’s 1762 chart of Gibraltar and William Falconer’s 1780 marine dictionary. The [Cook source note](web/public/history/Cook.md) identifies the 1777 voyage pages. The scans and smaller previews depict public-domain works.
- The wall prints use [An English Ship in Action with Barbary Vessels, 1678](https://commons.wikimedia.org/wiki/File:An_English_Ship_in_Action_with_Barbary_Vessels,_1678.jpg) by Willem van de Velde the Younger, a public-domain reproduction.
- The salute and underway effects were generated with Sound. The viewer mixes them with procedural Web Audio effects.
- The README stills were rendered in this viewer.


## Opening painting

Thomas Buttersworth (1768â€“1842), [H.M.S. Victory in full sail and in a squall, plate 1](https://commons.wikimedia.org/wiki/File%3AThomas_Buttersworth_-_H.M.S._%27Victory%27_in_full_sail_and_in_a_squall_%281%29.jpg). Public domain artwork and faithful reproduction as marked by Wikimedia Commons. Distributed as web/public/full-sail.jpg.
