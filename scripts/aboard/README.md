# HMS Victory • Aboard

## Start on a phone or headset

After [building the viewer](../../README.md#run-locally), use `Sail_Victory.cmd` on Windows or `sh Sail_Victory.sh` on Linux. From this PC choose **Go to → Rendering → Walk · Mobile, AR & VR**. The equivalent query is `?render=aboard` or `?render=mobile`. Phones, tablets and Quest browsers default to walking mode. The full desktop WebGPU renderer is still available through Desktop view. The separate miniature and Apple AR model are under Ship → Tabletop AR / VR, with query `?render=model`.

A PC loopback link only works on that PC. For another device use a trusted HTTPS origin serving the contents of web/dist. Alternatively, on a trusted private network use the existing HTTPS option with your PC's private IPv4 address and a certificate issued for that address that the other device trusts. The example values below must match your network and files.

    Sail_Victory.cmd --lan 192.168.1.20 --port 8443 --cert "local-certs/victory.pem" --key "local-certs/victory-key.pem"

On Linux replace `Sail_Victory.cmd` in the example with `sh Sail_Victory.sh`.

Keep the certificate and key outside web/dist. Open the printed HTTPS address on the other device. Anyone who can reach the port can access the viewer assets. Stop the server with Ctrl+C. No certificate, network access or firewall change is included. A secure context and a browser reporting an immersive VR session are required for Walk in VR.

## Walk on screen

Choose **Come aboard**. Use the lower left thumb pad to walk and strafe. Drag across the scene to look around. A keyboard and mouse can use WASD and dragging. The deck name opens thirteen starting locations on seven levels. Walk toward stairs to ascend or descend. Reverse direction to back out. Move outward at the shrouds beside a mast, then forward to climb and backward to return. Crouch helps under low beams.

Use Ship to change sail plan, heading, wind, daylight, gunports, sound and quality. The ship continues sailing when you change decks. Fire gun selects a nearby gun on your level, favouring the direction you are facing. Storm brings stronger wind, rain, darker skies and larger waves.

## Walk in VR

Choose **Come aboard**, then **Ship → Walk in VR**. For passthrough and hand gestures, see the [XR controls](../../README.md#webxr). Start facing forward in your tracked play area. A seated start works too. Use the headset’s own exit control to return to the screen.

| Typical two-controller mapping | Action |
|---|---|
| Left stick | Walk relative to your gaze |
| Right stick left or right | Snap turn 30 degrees |
| Grip | Crouch |
| X / Y | Next higher / lower deck |
| Right trigger | Fire gun |
| A / B | Cycle sail plan / change daylight |
| Left / right stick click | Cycle wind / open or close gunports |

Controller layouts vary. The ship is at human scale. The player origin follows tracked movement subject to deck and hull collisions. The camera stays aligned to the deck, without artificial head bob or forced roll. The sea responds to simulated motion.

## Quality and scope

Auto adjusts the pixel budget on screen and changes mesh detail with sustained frame time. Before entering VR you can select Low, Medium or High to request 65%, 80% or 100% of the headset's recommended render scale. Auto enters at 80%. Foveation is requested where supported. For a struggling device, try Low before entering VR. Sustained performance and thermals need measurement on the actual device.

The WebGL 2 renderer runs the shared sailing and ordnance model, using cheaper long waves and lighting. It uses a preprocessed fitted interior, a compressed light field, per-deck contact shadows and streamed geometry decoding. The exterior miniature is a separate, lighter viewing option. The desktop version retains its dense cloth, weather, advanced reflections, interactive furniture and individual object handling. Those last interactions and effects do not all carry over. The portable version uses fixed furniture, simplified glass and decorative objects, approximated rope work, baked shadows and a smaller set of ship controls. Sail and gun motion are live. Some simplified fittings and their contact shadows can differ from the desktop view.

## Regenerate the walkthrough after geometry changes

Run from the project root using installed web dependencies and Node 22+. Use a new, unused output directory. The exporter loads the fully fitted desktop model, so run it on a computer with enough memory.

### Automated bake and review

Install Chrome and Python with NumPy and OpenCV. Choose a new folder under an existing scratch directory outside the checkout. For example, with an existing sibling directory called `captures`, run

    node web/qa/bake-portable.mjs ../captures/portable-01

The script serves the exporter on loopback, downloads the default fitted model with slung hammocks, generates the lighting data and checks the packed mesh. It then serves the current viewer sources with all three candidate binaries substituted in memory. It leaves the installed assets and web/dist alone.

Inspect `review/report.json` and the High and Low images in `review/` under the output directory. The review uses desktop Chrome with emulated touch at 390 × 844 and checks a ladder transition between gun decks. Physical device performance and VR require separate tests. To repeat just the browser review, supply another unused run name

    node web/qa/bake-portable.mjs ../captures/portable-01 --review review-02

Keep the three files in `packed/` together for the promotion step below. The raw `walkship.bin`, `exporter/` and per-run `vite-cache-*` folders are intermediates. After verification, remove the intermediates and disposable captures from this run.

### Manual bake

    node scripts/aboard/build-exporter.mjs NEW_DIRECTORY
    python -m http.server 8108 --bind 127.0.0.1 --directory NEW_DIRECTORY

Open http://127.0.0.1:8108 and save the generated walkship.bin in a new work directory. For the seven shadow layers and compact light field, use Python with NumPy and OpenCV. Run the following in the project root with your work paths.

    python scripts/aboard/atlas.py WORK/walkship.bin WORK/deckShade.bin web/src/materials/probes.bin WORK/field.bin

    python scripts/aboard/pack.py WORK/walkship.bin PACKED/walkship.bin

Keep the raw export for atlas.py. Use a new directory for PACKED and promote its walkship.bin together with WORK/deckShade.bin and WORK/field.bin. The packer checks every indexed corner against the original attributes after removing collapsed rigid triangles. Version 1 (compact = 1) uses 16-bit indices for up to 65,535 vertices in a batch, 32-bit otherwise. Both index streams together are padded to a four-byte boundary. Unpacked browser exports have 32-bit indices.

Review the regenerated geometry, lighting and placement before promoting those three files to web/src/materials and rebuilding web/dist. The binary stores a little-endian header length and aligned JSON header, followed by mesh batches and instanced rigging records. Vertices carry signed 16-bit positions at 450 units per metre, signed normal and material bytes, colour and finish bytes. Each cell has a full index stream and optionally a distant index stream. The runtime decoder is in web/src/aboardShip.js.
