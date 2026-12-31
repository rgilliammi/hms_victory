# Victory rendering checks

The single viewer is built in web/dist. Normal launch still uses Sail_Victory.cmd. The build uses the installed meshoptimizer simplifier in the browser, with the full mesh as the fallback when WASM is unsupported. The local Three.js package is r188.

## Repeat the checks

Serve web/dist on loopback and use a fresh, isolated browser profile with WebGPU and local remote debugging enabled. Do not use a personal browser profile. Open the viewer at its exact loopback URL before running the test. The script reloads the page, hides the interface in that tab, crosses quality settings, changes weather and operates the sails and ports. Point output at an unused directory outside the checkout.

    node scripts/visibility/quality.mjs http://127.0.0.1:PORT/ NEW_DIRECTORY DEBUG_PORT

Use scripts/carving/check.mjs separately for deck navigation, rigging, artillery, contact, hydrostatic and object tests.

## Frame measurements

The High, Medium and Low options lock resolution and geometry settings. Auto starts at High and adjusts only pixel ratio in a 70–100% band. The public victory.metrics object reports asynchronous GPU milliseconds or null, CPU submission milliseconds, resolution scale, updated shadow and ocean flags and the number of subdivided sails. Setting victory.metrics.profile to true suspends automatic scaling and requests more frequent timing samples. Set it back to false when done. victory.ship.yard.stats.sectors exposes visibility counters. bytesSaved estimates the difference in geometry array sizes versus the expanded workshop attributes, excluding temporary allocations, engine overhead and textures.

Measure while sailing as well as paused. Keep quality, canvas dimensions, simulation step and weather fixed. Check first entry to a new view separately from warm frame timings. Check both sides of each cutaway and sight through open ports. The sun uses layers 0 and 2. A camera-hidden section may still cast a shadow. A zero sun draw count on an unchanged paused frame is expected.

## Geometry and material conventions

Draw the outer planking and the lining from the front only, in both the colour and early depth passes. A camera between them sees solid black. A cutaway restores both sides. Keep decks, bulkheads, other single sheets, thin fabric and rope strips double-sided. A deck sheet is the floor above and the ceiling below. Only switch solid surfaces with known outward winding to front faces. Preserve UV lighting, UV1 surface properties, normals, colours and seams during compaction. Animated and interactive meshes stay outside static batching. Do not add a moving object to a static batch. Hull planking should retain its silhouette across detail changes. The pebble and weave maps are periodic linear data with independent slope, cavity and variation channels. Historical plates keep their colour-managed inputs.
