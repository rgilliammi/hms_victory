# Prop review sheets

From web after `npm run build`, run `node qa/props.mjs NEW_DIRECTORY`. Use a new directory outside the repository. Chrome with WebGPU is required. Supply a second argument such as `Sextant`, `scene-`, or a single manifest ID to filter the batch. The script starts a private loopback preview of the current build and closes it when done.

Open index.html or assign individual JPGs to reviewers. Review sheets are three rows by four angles, with the first example of each object type ordered before repeated installations. The isolated rows are the live desk inventory and hanging lantern assemblies, photographed against a plain studio background. Four more sheets show a curated set of fixed details in the ship. They cover placement and surrounding obstructions. They do not inventory every triangle of the merged hull. Studio materials retain game shaders, so verify any suspected lighting or transparency issues in place.

Use manifest.json for the ship-space centre in millimetres, source module, model bounds and triangle count where applicable. In-place camera coordinates are in metres. Fixed IDs are view keys. Loose IDs include the original centre, so match on name and position if a model revision moves the centre. The script rejects repeated IDs, blank cells and duplicate angle captures within each row.

Give each reviewer a separate copy of feedback.json. For each row record the camera letter, severity (pass, cosmetic, major, blocker), observed defect, specific correction and retest evidence. Require a check of joins and unsupported parts, silhouette at close range, material, scale, wear and repeated patterns. Verify findings from another angle. Retest after the fix by rebuilding and generating the filtered batch in a new directory. Preserve the baseline until review is complete.

## Six-view studio

After building, run `node qa/studio.mjs NEW_DIRECTORY` from web. Choose a fresh directory outside Git. The Chrome WebGPU session renders nine samples at 800 px per cell against grey. Read each JPEG across the first row and then the second. The views are quarter, +X, -X, +Z, -Z and overhead in ship coordinates. The 20 degree perspective camera fits each sample independently. See manifest.json for camera vectors and axis-aligned extents in millimetres. Rope bounds describe the path envelope and do not measure the diameter.

The gun uses the near instance stream. Breeching and falls are separate samples from one side. The stove is a spatial selection of the hearth below the flue and can omit boundary triangles. Inspect the connected assembly in place before calling a missing part a defect. The lights are white with exposure 1.35. The viewer environment and shader cues remain active. This test isolates the object from surrounding geometry but cannot establish physical reflectance.

Compare silhouettes against photographs first. Use generated studies only for proposed finishes. Record the view letter A through F, visible issue, evidence, proposed change and retest. Confirm each finding on the ship. Keep third-party photography and generated studies outside Git.
