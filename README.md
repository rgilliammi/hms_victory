# HMS Victory · 1805

[![Viewer checks](https://github.com/rgilliammi/hms_victory/actions/workflows/checks.yml/badge.svg)](https://github.com/rgilliammi/hms_victory/actions/workflows/checks.yml) · [Report a bug](https://github.com/rgilliammi/hms_victory/issues/new/choose) · [Discussions](https://github.com/rgilliammi/hms_victory/discussions) · [Contribute](CONTRIBUTING.md)

[![HMS Victory with backlit sails and the sun low over the stern](docs/images/quarter.jpg)](docs/images/quarter.jpg)

Take the helm off Cape Trafalgar, trim the yards and watch the ship heel as the wind changes. Then leave the wheel and follow the companionways from the poop deck to the hold.

This interactive reconstruction runs in a browser. The desktop viewer uses Three.js and WebGPU for the ocean, moving rig, volumetric sky and ship lighting. A WebGL 2 walkthrough brings the same deck layout to touch screens and compatible VR headsets.

## Run locally

Use Node.js 22.12 or later with npm on Windows or Linux. For the production launcher, also install Python 3.10 or later. From the repository root, run

```sh
cd web
npm ci
npm run dev
```

Open the local URL printed by Vite. Use a browser with WebGPU for the desktop renderer or WebGL 2 for the portable viewer. The ship, collision data, textures and historical pages are included. Blender is only needed to change the authored geometry.

For a production build, stop the development server and run `npm run build` from `web`. Return to the repository root with `cd ..`.

| Platform | Launch | Check without opening a browser |
| --- | --- | --- |
| Windows PowerShell | `.\Sail_Victory.cmd` | `.\Sail_Victory.cmd --check` |
| Linux | `sh ./Sail_Victory.sh` | `sh ./Sail_Victory.sh --check` |

Both launchers serve `web/dist` on loopback and print the local URL. Windows uses `py -3` or `python`. Linux uses `python3`. Rebuild after editing source. Use separate working directories when switching between Windows and Linux or WSL. Install with `npm ci` on each system because native build packages differ. Quote paths containing spaces. For a short checkout path, use a directory near the drive root on Windows.

## A tour in eight photographs

| **From above** | **At water level** |
| --- | --- |
| [![Looking down across the rig and wake](docs/images/high.jpg)](docs/images/high.jpg) | [![The bow and figurehead in evening light](docs/images/wave.jpg)](docs/images/wave.jpg) |
| **Stern galleries** | **Poop deck** |
| [![Carved galleries and the three stern lanterns](docs/images/galleries.jpg)](docs/images/galleries.jpg) | [![Looking forward beneath the yards](docs/images/poop.jpg)](docs/images/poop.jpg) |
| **At the wheel** | **Middle gun deck** |
| [![Raking light across the double wheel](docs/images/helm.jpg)](docs/images/helm.jpg) | [![Tackle and carriages beside the open ports](docs/images/battery.jpg)](docs/images/battery.jpg) |
| **Great Cabin** | **Orlop** |
| [![The table and stern lights in the Great Cabin](docs/images/cabin.jpg)](docs/images/cabin.jpg) | [![The surgeon’s table by lantern light](docs/images/orlop.jpg)](docs/images/orlop.jpg) |

These are in-engine photographs. Each combines 16 samples at 2560 × 1440 in Cinema mode. Select a frame to see it full size.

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

In the desktop viewer, press **K** or choose **Go to → Photo mode**. The scene freezes at the current viewpoint, including when walking. Adjust zoom and exposure, select a long edge of 1920, 2560 or 3840 pixels and choose 8 or 16 samples. **Save PNG** exports the scene without controls. **Escape** cancels a capture or returns to sailing.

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

- [Viewer architecture and tests](web/README.md)
- [Blender construction notes](docs/BLENDER.md) and [editable fittings](scripts/yard/README.md)
- [Period chart and dictionary](web/public/history/SOURCES.md) and [Cook’s voyage](web/public/history/Cook.md)
- [Contribution guide](CONTRIBUTING.md) and [third-party credits](THIRD_PARTY.md)

## Project health

[Viewer CI](.github/workflows/checks.yml) checks paths, formatting, build, simulation and exporter on Windows, Linux and macOS. Chrome tests on Windows and Linux compare four portable viewpoints, check sound and exercise the miniature. The [maintainer guide](docs/MAINTAINERS.md) covers regression triage, dependency automation and publication. See the [security policy](.github/SECURITY.md) and [community expectations](.github/CODE_OF_CONDUCT.md).

## License

Original project code, models and renders are available under the [MIT License](LICENSE). External materials retain their respective licenses and public-domain status. See [third-party credits](THIRD_PARTY.md).
