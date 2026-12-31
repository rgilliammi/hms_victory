# HMS Victory in 3D · Interactive 1805 ship viewer

Explore HMS Victory, Nelson’s flagship at the Battle of Trafalgar, in a free 3D viewer that runs in your browser.
Sail the 104-gun ship of the line, walk its gun decks and cabins, and see life aboard a Royal Navy warship in 1805.
Built for education and entertainment with Three.js, WebGPU and WebXR. The code and the 3D models are open source.

<p align="center">
  <a href="https://rgilliammi.github.io/hms_victory/"><img src="docs/explore-victory.svg" width="480" alt="Explore the HMS Victory 3D model in your browser"></a>
</p>

[![Viewer checks](https://github.com/rgilliammi/hms_victory/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/rgilliammi/hms_victory/actions/workflows/checks.yml) · [Download v0.2.0](https://github.com/rgilliammi/hms_victory/releases/tag/v0.2.0) · [3D models](models/README.md) · [Controls](#walk-the-ship) · [Gallery](#gallery) · [Accessibility](.github/ACCESSIBILITY.md) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/rgilliammi/hms_victory/issues/new/choose)

[![HMS Victory sailing at sunrise in a 22-knot wind, captured in the WebGPU viewer](docs/images/underway.gif)](https://rgilliammi.github.io/hms_victory/)

> [!WARNING]
> **Early release · In development and mostly untested.** Expect visual glitches and incomplete features. Hardware, browser and headset coverage is limited. This reconstruction is interpretive.

## Download HMS Victory 3D models

Use the ship in your own project without installing the viewer. The free downloads cover GLB (glTF), Blender, OBJ props, USDZ for augmented reality on Apple devices and an STL hull. [Browse all 27 previews](models/README.md) for scale, formats and [license terms](LICENSE).

| Fitted GLB | Blender ZIP | Sections ZIP | Props ZIP |
| --- | --- | --- | --- |
| [![Fitted ship](models/thumb-victory-fitted.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Fitted.glb)<br>[Fitted ship](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Fitted.glb) | [![Blender scene](models/thumb-blender.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Blender.zip)<br>[Blender scene](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Blender.zip) | [![10 sections](models/thumb-middle.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Sections.zip)<br>[10 sections](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Sections.zip) | [![6 props](models/thumb-gun.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Props.zip)<br>[6 props](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Props.zip) |

| Lightweight GLB | Apple USDZ | STL |
| --- | --- | --- |
| [![Exterior](models/thumb-victory-exterior.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Exterior.glb)<br>[Exterior](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory-Exterior.glb) | [![Apple Quick Look](models/thumb-victory.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory.usdz)<br>[Apple Quick Look](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Victory.usdz) | [![Hull study](models/thumb-hull-study.webp)](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Hull-study.stl)<br>[Hull study](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/Hull-study.stl) |

## Quick start

[Launch the viewer](https://rgilliammi.github.io/hms_victory/) without installing anything. The ship is a large download on first load. If your device struggles, [try the lightweight model](https://rgilliammi.github.io/hms_victory/?render=model).

For offline use, download the [desktop ZIP](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/HMS-Victory-0.2.0-desktop.zip) or [tar.gz](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/HMS-Victory-0.2.0-desktop.tar.gz), extract it and install Python 3.10 or newer. The viewer is already built. For a web server, use the [static site ZIP](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/HMS-Victory-0.2.0-web.zip). [Check the SHA-256 digests](https://github.com/rgilliammi/hms_victory/releases/download/v0.2.0/SHA256SUMS.txt).

| Platform | Start the viewer |
| --- | --- |
| Windows | Double-click `Sail_Victory.cmd` |
| macOS or Linux | In the extracted folder run `sh ./Sail_Victory.sh` |
| Android, iPhone, iPad or headset | [Open the portable viewer](https://rgilliammi.github.io/hms_victory/?render=aboard). The portable viewer uses WebGL 2. |

Use a WebGPU browser for the full simulation. Choose **Go to → Rendering** to switch views. [See renderer options](#choose-a-renderer) or [try WebXR](#webxr).

## Run locally

To build from source, install Node.js 22.12 or newer with npm. From the repository root run

```sh
cd web
npm ci
npm run dev
```

Open the URL printed by Vite. For the desktop launchers, run `npm run build` in `web` first. See the [development guide](web/README.md) for setup and testing.

## Gallery

Follow the wake from above, then see the bow wave at water level. In the [live viewer](https://rgilliammi.github.io/hms_victory/), open **Weather** to change the wind and swell, or choose **Go to** to step aboard.

| **From above** | **At water level** |
| --- | --- |
| [![Looking down across the rig and wake](docs/images/high.jpg)](docs/images/high.jpg) | [![The bow and figurehead of HMS Victory in evening light](docs/images/wave.jpg)](docs/images/wave.jpg) |
| **Stern galleries** | **Poop deck** |
| [![Carved stern galleries and three lanterns of HMS Victory](docs/images/galleries.webp)](docs/images/galleries.webp) | [![Looking forward beneath the yards](docs/images/poop.webp)](docs/images/poop.webp) |
| **At the wheel** | **Middle gun deck** |
| [![Raking light across the double steering wheel on the quarterdeck](docs/images/helm.webp)](docs/images/helm.webp) | [![Cannon, tackle and carriages on the middle gun deck](docs/images/battery.webp)](docs/images/battery.webp) |
| **Galley dresser** | **Dining cabin** |
| [![Provisions and hanging produce in the galley](docs/images/dresser.webp)](docs/images/dresser.webp) | [![Candlelit table and sideboard in the dining cabin](docs/images/dining.webp)](docs/images/dining.webp) |
| **Great Cabin** | **Orlop** |
| [![The table and stern windows in Nelson’s Great Cabin](docs/images/cabin.webp)](docs/images/cabin.webp) | [![The surgeon’s table on the orlop deck by lantern light](docs/images/orlop.webp)](docs/images/orlop.webp) |

These are in-engine photographs. Each combines 32 samples at 2560 × 1440 in Cinema mode. Select a frame to see it full size.

## Walk the ship

Open **Go to** to jump to a viewpoint. Try the Great Cabin, then visit the chart table and inspect the period maps and books.

| Desktop action | Controls |
| --- | --- |
| Orbit or zoom | Drag or scroll |
| Steer under sail | Q / E |
| Enter or leave first person | V |
| Walk, run, crouch | WASD, Shift, C |
| Use stairs | Walk toward the opening |
| Climb or descend the shrouds | Approach facing the ropes, then W / S |
| Use a fitting or pick up an object | E |
| Inspect, turn a book page, restore objects | Hold Z, T, X |
| Release the mouse | Esc |

## Photo mode

In the desktop viewer, press **K** or choose **Go to → Photo mode**. The scene freezes at the current viewpoint, including when walking. Adjust zoom and exposure, select a long edge of 1920, 2560 or 3840 pixels and choose 8 or 32 samples. **Save PNG** exports the scene without controls. **Escape** cancels a capture or returns to sailing.

On a phone or tablet, open **Ship → Photo mode** in the WebGL walkthrough. The default is 1440 pixels and 4 samples. For finer rigging, choose 1920 pixels and 8 samples. Rotate the device before shooting to switch between portrait and landscape. Tap **Save PNG**, then **Download again** if the browser blocks the automatic download. **Share PNG** appears when the browser supports file sharing. Tap **Close** to resume. Leave immersive XR before using photo mode.

The export keeps the viewport aspect ratio and combines multiple renders of the same instant. Desktop output is capped at about 8.3 megapixels. Use a smaller size if graphics memory is tight. For reflections, select Cinema or Squall before composing your shot.

## Choose a renderer

Append a query string to the local URL. Automatic mode selects the walkthrough on handheld devices and when the WebGPU API is absent. If adapter initialization fails, choose the walkthrough from the error screen. To switch modes on desktop, choose **Go to → Rendering**.

| Query | View |
| --- | --- |
| `?render=standard` | Desktop simulation with manual helm, weather and gun controls |
| `?render=temporal` | Temporal reconstruction |
| `?render=reflection` | Screen-space reflections |
| `?render=cinema` | Desktop photography with temporal reconstruction and reflections |
| `?render=squall` | Cinematic light, temporal reconstruction and reflections in a running sea |
| `?render=aboard` | Touch walkthrough and first-person AR or VR |
| `?render=model` | Tabletop AR, miniature VR and Apple Quick Look |

**Squall** opens in late afternoon with 19 knots of wind. Try the weather controls to see light pass through sail panels and the wake change with speed. The original Standard and Cinema options are still available.

## WebXR

Use the [device and HTTPS guide](scripts/aboard/README.md). Only modes reported by the browser appear. Stay within a clear tracking area. Ship collisions cannot detect physical walls or furniture.

### Walk aboard

Open the walkthrough and choose **Ship → Walk in VR** or **Walk in AR**. In AR, the ship surrounds you at full scale. The room shows through openings in place of the sky and sea. Solid decks and cabins can obscure the room. Stay in place and use virtual movement.

- **Hands** — Pinch left thumb and index finger to walk in the direction you face. Release to stop. Pinch with the right hand to the left or right of your gaze for one 30° turn. Release and pinch again for another turn.
- **Controllers** — Walk with the left stick and snap turn with the right. Grip to crouch. X and Y change decks. A changes canvas, B changes daylight, and the right trigger fires a nearby gun. Stick clicks change wind and gunports.
- **Select only** — Hold to walk. Release and hold again on a climb to reverse. Outside XR, use the thumb pad and drag to look.

### Inspect a miniature

Open **Ship → Tabletop AR / VR** and select **Tabletop AR** or **Miniature VR**. Aim the ring at a horizontal surface and tap, pinch or pull the trigger to place. Without hit testing, selection places the model in front of you. In VR the miniature starts in front of you.

Pinch with both hands and spread or twist to scale or rotate. A controller stick also turns and scales the model. Squeeze to reposition in AR. On supported touch devices the overlay provides rotation, scale and placement controls. Quick Look opens a separate static model on supported Apple devices.

Hand input requires joint tracking. Browser and headset support varies. Run `node web/qa/tracking-test.mjs` from the project root for synthetic gesture tests.

## Development checks

After the production build, run `npm run check`, `npm test` and `npm run smoke` in `web`. The browser checks use a locally installed copy of Chrome. See the [testing guide](web/README.md#local-checks) for desktop GPU checks and code formatting.

## How the ship was built

The model represents Victory around 1805. Dimensions and the 104-gun battery anchor the reconstruction. Paint, wear, individual furnishings and the choice of books involve interpretation. The sailing response is tuned for exploration.

- [Viewer architecture and tests](web/README.md) and [frame pacing checks and follow-up work](web/qa/frame-pacing.md)
- [Blender construction notes](docs/BLENDER.md) and [editable fittings](scripts/yard/README.md)
- [Period chart and dictionary](web/public/history/SOURCES.md) and [Cook’s voyage](web/public/history/Cook.md)
- [Contribution guide](CONTRIBUTING.md) and [third-party credits](THIRD_PARTY.md)

## Project health

[Discussions](https://github.com/rgilliammi/hms_victory/discussions) · [Issue tracker](https://github.com/rgilliammi/hms_victory/issues) · [Releases](https://github.com/rgilliammi/hms_victory/releases)

[Viewer CI](.github/workflows/checks.yml) checks paths, formatting, build, simulation and exporter on Windows, Linux and macOS. Chrome tests on Windows and Linux compare four portable viewpoints, check sound and exercise the miniature. The [maintainer guide](docs/MAINTAINERS.md) covers regression triage, dependency automation and publication. See the [accessibility statement](.github/ACCESSIBILITY.md), [security policy](.github/SECURITY.md) and [community expectations](.github/CODE_OF_CONDUCT.md).

## README image preparation

To rebuild the WebP gallery frames, keep the full-resolution JPEGs outside the checkout
under `docs/images/` in a separate master folder. Run `python3 tools/compress-images.py /path/to/masters`
to check the files and print their SHA-256 digests. Add `--apply` to encode at quality 82 with
ImageMagick and verify the decoded dimensions. The tool leaves the animated hero and JPEG gallery frames unchanged.

## License

Original project code, models and renders are available under the [MIT License](LICENSE). External materials retain their respective licenses and public-domain status. See [third-party credits](THIRD_PARTY.md).
