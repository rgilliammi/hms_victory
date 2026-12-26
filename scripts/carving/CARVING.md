# Victory material and fitting study

Rebuild the three relief masters with Blender's bpy module in a clean Python process. The authoring script starts an empty factory scene. Use an unused destination.

    python chisel.py path/to/new/chisel.bin

Blender 5.3.1 was used for this pass. Each shape starts with a little-endian uint32 vertex count followed by float32 position and normal triples. The three shapes are foliage, volute and cockpit screen. The viewer reads web/src/materials/chisel.bin. The existing web build bundles that binary with the WebGPU materials.

## Review

Run check.mjs as described in scripts/watch/VETTING.md with the following views included.

    rolls,foliage,shield,screens,canvaswork,quarter,headwork,orlop,battery,cabin,galleries,hold,foresheet,medicine,locker,chest,drawer

Inspect for contact with the support, visible silhouettes and any crossing through text or glass. In particular check the bow ribbon, chart tub and stern figures. Compare at fixed viewport and quality. Profile rows report view, viewport dimensions, quality index, mean animation frame interval in milliseconds, calls and submitted triangles including shadows. Frame interval includes display synchronisation. The renderer uses linear half-float colour before tone mapping. No operating system HDR display mode is requested.

The deck crossing check uses component bounds and deck elevations. Stair stringers, coamings and the chimney span levels intentionally. The two paper rolls in the chart tub rest inside its base. The two short bow-side strips have end fittings, and the forward mast strip is attached above deck level. Inspect these in context before snapping individual pieces to the deck.
