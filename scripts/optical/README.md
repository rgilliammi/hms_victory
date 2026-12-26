# HMS Victory display modes

After [building the viewer](../../README.md#run-locally), launch `Sail_Victory.cmd` on Windows or `sh Sail_Victory.sh` on Linux. Choose Go to → Rendering to change mode. A change reloads the viewer and restarts the simulation.

| URL query | Renderer |
|---|---|
| ?render=standard | WebGPU with four-sample MSAA, the desktop default |
| ?render=temporal | WebGPU with jittered temporal reconstruction |
| ?render=reflection | WebGPU with half-resolution screen-space reflections |
| ?render=cinema | Temporal reconstruction and reflections together |
| ?render=squall | Cinema with storm lighting, a stronger wake and a late afternoon starting preset |
| ?render=mobile or ?render=aboard | Full-scale WebGL 2 walking, AR and VR |
| ?render=model | Exterior study, AR and miniature VR |

The full scene renders to half-float targets. Screen-space reflections are weighted by surface finish. They can fade at the edge of the image. Procedural and reordered surfaces use current-frame colour instead of trusting their old position. This limits trails at the expense of more shimmer on those surfaces. Use Standard for a comparison.

Phones and tablets start in the walking simulation. Use the left pad to move, drag to look, and approach stairs on foot. Choose Come aboard and Ship → Walk in VR on a compatible headset. See [Walkthrough controls and export](../aboard/README.md). Use Tabletop AR / VR in the Ship menu for the miniature or Apple Quick Look.

## Access from a phone or headset

A loopback address on a PC is local to that PC. To use a second device, serve web/dist from a trusted HTTPS origin. Serve .usdz as model/vnd.usdz+zip, and .bin as application/octet-stream. Alternatively, the launcher now accepts an explicit private IPv4 address, certificate chain and private key. Example for a PC whose actual LAN address is 192.168.1.20 and whose certificate covers that IP, with the issuing CA trusted by the phone.

    Sail_Victory.cmd --lan 192.168.1.20 --port 8443 --cert "local-certs/victory.pem" --key "local-certs/victory-key.pem"

Keep both files outside web/dist. Only use LAN mode on a trusted private network. Everyone able to reach that port can retrieve the viewer assets. The default launch stays on loopback. No certificate is included. Stop the server with Ctrl+C.

Visit the printed HTTPS address on the same network. For the miniature, use the model query on a headset. AR and VR buttons appear only when the browser reports the corresponding immersive session. In AR, aim at a level surface and tap the ring to place the ship. If surface detection is unavailable, tap to place it in front of the camera. End the session to reposition. VR presents a miniature for inspection. Safari on iPhone and iPad gets a separate View in AR link to Apple Quick Look. A native Quick Look presentation is independent of WebXR.

## Rebuild

The mobile assets are included in the build. For a new export after changes to ship.glb, ship.json or ropes.bin, use the installed project dependencies and Node 22 or later.

    node scripts/optical/bake-mobile.mjs NEW_UNUSED_FOLDER

The script writes roadstead.bin and victory.usdz. The mesh uses a gzip stream of vertex batches with little-endian counts, signed 16-bit coordinates in 1/450 m units, signed byte normals, unsigned byte linear colours and 32-bit triangle indices. Review a regenerated model before replacing the two source assets under web/src/materials and rebuilding with Vite. Changes made by the desktop runtime alone do not automatically transfer to this export.
