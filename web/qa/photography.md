# HMS Victory in 1805

Work on one fitted space at a time. Start at the middle deck port gun P09 and follow the breeching from one ringbolt to the other. Check the iron loop, the run of the rope, wheel contact and overhead clearance together. A good isolated gun can still fail that test.

For multi-command QA reviews, set `$env:VICTORY_REVIEW_SET = [guid]::NewGuid().ToString()` once before the first capture. Keep the ID through gallery assembly, then run `Remove-Item Env:VICTORY_REVIEW_SET`. Use a fresh ID for the next review and keep permanent portfolio masters separate.

## Rebuild the galleries

From web, set $root to an existing private scratch parent outside the checkout and $blender to the Blender executable. Use a new child for each invocation. The commands below list the plates, check the gunroom at reduced resolution, render all 13 chapters at 3840 × 2160 and render the 13 sailing views at 5760 × 3240.

    python -B qa/photograph.py "$root/refit" --list
    python -B qa/photograph.py "$root/proof" --blender $blender --chapter 9 --proof
    python -B qa/photograph.py "$root/refit" --blender $blender
    python -B qa/photograph.py "$root/sea" --sea
    python -B qa/photograph.py "$root/gun" --gun --blender $blender
    python -B qa/photograph.py "$root/forecastle" --forecastle --blender $blender
    python -B qa/photograph.py "$root/counter" --counter
    python -B qa/photograph.py "$root/light" --light --blender $blender
    python -B qa/photograph.py "$root/night" --night
    python -B qa/photograph.py "$root/berth" --berth --blender $blender
    python -B qa/collection.py $root --separate
    python -B qa/collection.py $root --verify
    node qa/review-browser.mjs $root

The binding command writes Victory1805.html and verifies the gallery indexes. Run --verify again at any time to compare the linked stills and panorama originals with their capture records and to check that the embedded WebGL pictures match. Use --research only with the local Changes, ArtBook, FittedStudio, Revisited, Finish and Orlop studies. For flat captures in a single parent use gallery.py with the following plan and filename pairs, then run collection.py without --separate.

The browser check uses local Chrome and software WebGL at 1350 × 900 and 390 × 844. It tests available optional pages, including all links between the twelve selected pictures and the panorama controls. It also decodes the photographs from the private deck map when present. Screenshots used to check that the scene responds to input stay in memory. The December set has 55 live frames, 76 Cycles stills and eight separate Cycles panoramas. The short tour reuses twelve of those stills.

For the twelve-picture introduction, first render the full set and build the eight panoramas. Run the following before binding. Omit --separate for flat captures. Highlights.html reuses the originals and links the corresponding 360° views under the photographs and in the reader.

    python -B qa/gallery.py $root --separate --plan qa/highlights.json --name Highlights.html

| Plan | Local page | Frame width |
| --- | --- | --- |
| portfolio.json | Refit.html | 3840 |
| sea-studies.json | Sea.html | 5760 |
| gun-study.json | Gun.html | 5760 |
| forecastle.json | Forecastle.html | 3840 |
| counter.json | Counter.html | 5760 |
| daylight.json | Light.html | 7680 |
| night.json | Night.html | 7680 |
| berth.json | Berth.html | 7680 |

The last four sets are optional. Daylight uses 512 samples with denoising and a participating medium in a closed volume extending slightly beyond each section. VICTORY_SCATTER sets its coefficient per metre, 0.009 on the upper deck and 0.0021 in the cabin. The directional sun has greater contrast against the diffuse area lights. The result illustrates one lighting scenario. These numbers are design choices and do not represent air quality measurements. Use the original portfolio for the clear-air comparison.

The sick berth study enables VICTORY_WEAVE at 384 samples in clear air. In this study alone, a crossed thread pattern follows the three principal planes of the canvas. Short tapered fibres are distributed by triangle area over the near red cover, including its folded edge. This uses colour and position selection specific to this cot. Check raised_fibres in settings.json when revising the geometry. The thread spacing and density are visual estimates.

The night watch uses the ship clock and the viewer's moon and cloud lighting. The sky is illustrative. It does not reconstruct an astronomical observation on a particular date in 1805. The 7680 × 4320 frames were sampled from an 8192 × 4608 WebGPU canvas.

Each run builds once and writes index.html with links to the frame records. Repeat --chapter to combine chapters. Chapter 0 is the cover. Use --proof to check cameras with a 1280 px frame and 18 Cycles samples. The full interior pass uses 192 samples, denoising and bevels. Sections are retired only after their consumers finish and the hashes match. Keep the transfer on any failure. Use --list with the same selection to see which frames to inspect.

The sea series uses --watch --check-fit --underway --fresh --full-sky --print. The simulation settles before the final resize. The capture rejects an undersized drawing buffer. The live simulation and GPU sampling can vary across runs. Compare camera settings and appearance across builds. Use hashes to verify integrity within one run.

## Look around the ship

Build before exporting. To add the optional 360° tour, run these commands from web in a fresh PowerShell session before binding the galleries. Allow space for four geometry transfers and eight large PNGs. The capture budget includes marked sibling folders.

    $env:VICTORY_CAPTURE_MIB=7500
    node qa/portfolio.mjs "$root/WideCabin" '^cabin$' 1280 standard --watch --geometry --stern --surround
    node qa/portfolio.mjs "$root/WideHatch" '^hatch$' 1280 standard --watch --geometry --upper --surround
    node qa/portfolio.mjs "$root/WideBattery" '^approach$' 1280 standard --watch --geometry --check-fit --surround
    node qa/portfolio.mjs "$root/WideOrlop" '^cable$' 1280 standard --watch --geometry --orlop
    $env:VICTORY_PANORAMA=1
    $env:VICTORY_SCATTER=0.0021
    node qa/section-render.mjs $blender "$root/WideCabin" "$root/SternSphere" 12288 768 panels astrolabe
    $env:VICTORY_SCATTER=0.009
    node qa/section-render.mjs $blender "$root/WideHatch" "$root/DeckSphere" 12288 768 companionway lanes
    Remove-Item Env:VICTORY_SCATTER
    $env:VICTORY_HEMP_STUDY=1
    node qa/section-render.mjs $blender "$root/WideBattery" "$root/GunSphere" 12288 768 train batterywalk
    Remove-Item Env:VICTORY_HEMP_STUDY
    node qa/section-render.mjs $blender "$root/WideOrlop" "$root/OrlopSphere" 12288 768 augers writing
    Remove-Item Env:VICTORY_PANORAMA
    node qa/panorama.mjs "$root/Turn" SternSphere DeckSphere GunSphere OrlopSphere

Start with Turn/companionway.html. Each page embeds the corresponding full sphere so a browser can upload it to WebGL 2 from a local file. The flat image link opens the original. The viewer reduces the working texture on devices with smaller texture limits. The eight cameras are fixed in place. Wider exports include the room behind the glazed screen and the length of the battery. Distant views through openings can still show the limits of these sections. For a proof use 2304 and 18 in place of 12288 and 768 in all four render commands and choose fresh output folders.

## Private comparison

Keep all local material in one scratch parent outside Git. Use a fresh child per run. The reference library stays in place. Never publish a sheet or include its contents in a texture bake. The examples use PowerShell in web, local Chrome, Node, Python 3.11+, NumPy and Pillow. The finish measurements also use OpenCV. Set $root to an existing scratch directory and $lib to the library root. Use the normal build and the shared capture budget. Export only one large section at a time under the default budget.

    python -B qa/inventory.py $lib
    npm.cmd run build
    node qa/portfolio.mjs "$root/control" '^(approach|port|along|breech|opposite|battery|cabin|floorlight|lgd)$' 1280 standard

Keep this control while making changes. Build again. Match the camera and weather when testing a change. The browser must be able to use WebGPU.

    node qa/portfolio.mjs "$root/installed" '.' 1280 standard --route
    node qa/studio.mjs "$root/assetViews" --rake
    python -B qa/evidence.py $lib "$root/control" "$root/installed" "$root/assetViews" "$root/review" --installed "$root/installed"

For the optional interactive map, choose ArtBook in place of review for the finished sheets. Run the command below before binding with --research. The map checks that the queue still agrees with the same library and ship landmarks.

    python -B qa/deck_review.py $lib $root
    python -B qa/handoff.py $lib $root

Open Handoff/index.html. Each assignment has an artist page with the original decisions, starting files, tests and fitted views, and a separate reviewer page without the proposed fixes or A/B answer key. The paired pictures keep the matched perimeter crop. Local filenames can still reveal the capture run, so this is a presentation aid, not a blinded experiment. Confirm the current build before acting on earlier findings. Give each shared source file one integration owner.

DeckReview.html plots 307 observations from 73 source frames on the three gun decks. It separates 181 single sightings and 11 modern fixtures. Three points lie outside the 16 m wide walk grid, including a purported gun 16 m off the centreline. The three already belong to deferred or excluded groups. Choose All observations to inspect the original labels. The four large measured offsets carry review notes. A grating label on a vertical guard cannot justify cutting a hatch.
    python -B qa/evidence_test.py
    python -B qa/gallery.py "$root/review"

Read the HTML first and keep briefs.json from the reviewer until after recording their choices. Each pair uses digest order and hides the outer two percent to remove focus borders. The source paths can reveal the variant. The reviewer should state a preference, point to a specific defect and suggest a failing view. The first review was confounded by the control's gold edge. The multiple appearances of the same camera are one observation.

Give each artist the relevant section, asset angles, source IDs, period decisions, code ownership and required installed views. Keep the reviewer separate from the author. The 6 by 4 change map identifies where work showed up. It cannot rate art. The surface samples measure luminance and contrast in hand-selected regions. Compression, distance, finish and direction of light all matter. Three middle deck samples from one 2019 tour bracketed the fitted deck's relative spread of 0.272. A single upper deck sample gave 0.111. Inspect seams and plugs at actual viewing scale before altering the whole deck.

The paired camera runs can also be inspected with a keyboard or draggable divider. Run the following with the flat review parent once the pairs named in changes.py are present. This local report requires the saved earlier builds’ frames. The current viewer alone cannot recreate the historical controls.

    python -B qa/changes.py $root

Changes.html verifies matched weather, world matrices, field of view, viewport dimensions and image digests. The grid measures mean RGB differences. It does not measure historical or photographic accuracy. Compare the originals for peripheral detail.

### Comparing the finish cards

Use the original 3840 × 2160 plates in a flat gallery parent for this check. The Scud control must include bed and traverse under sail. Supply the five matched views from the later build and keep the library in place.

    node qa/portfolio.mjs "$root/Scrubbed" '^(helm|poop|bed|traverse|slide)$' 3840 standard --watch --underway --fresh --full-sky --check-fit
    python -B qa/finish.py $lib $root --revised Scrubbed

Finish.html shows the first three reviewed 2019 cards from each group beside the render samples. Finish.json gives sampling centres and scalar results. The measurements follow the library’s tools/finish_cards.py definitions. Only the inner 256 pixels contribute to wood grain and seam ratios. The lightest one percent of the wider square sets the highlight measurement. Reject samples containing ropes, fittings or sky before comparing values. The contrast of a gun against a port can dominate an iron measurement.

The three open-deck samples changed from 0.153, 0.135 and 0.157 to 0.137, 0.117 and 0.141 grain contrast. The original finish card measurements are on compressed video. Trying to match them exactly risks removing detail. The change affects only exposed deck shading in WebGPU. Earlier galleries retain the original control, with the new views linked from Finish.html.

## Decide what belongs aboard

* Use the 2019 and 2022 views for the working sheets. Reserve 2017 for independent final review. Multiple frames of the same walk share a source. Generated views and mixed-source observations do not count as independent evidence.
* Use the plans for local relationships. The three gun deck fits rely on the guns themselves. Compare gun shape and tackle visually. For hatches and capstans, inspect distances over 1.5 m in leads.json against the original stills. Four leads in this pass lacked the evidence needed to move a fitting. Never move an object on a label alone.
* For the orlop, inspect the separate heights and paths in the two point sets. Their vertical ranges disagree. Keep the existing hull as the dimensional authority.

      node qa/tour.mjs "$root/deepStudy" walk '^walk_ORL_'
      python -B qa/orlop.py $lib "$root/deepStudy" "$root/Orlop.html"

* A [surviving Blomefield gun](https://www.ministryforheritage.gi/heritage-and-antiquities/24-pdr-cannon-ocean-village-1286) supports the breeching loop. Compare the capsquare fittings with [British smooth-bore artillery](https://www.vancouvergunners.ca/uploads/2/5/3/2/25322670/british_smooth-bore_artillery_-_english.pdf#page=167). Neither establishes every fitting on Victory. Distinguish the cable and messenger described in the [gun deck tour](https://snr.org.uk/the-mariners-mirror-podcast/hms-victory-an-audio-tour-part-2-the-gundecks/).
* Exclude museum lights, signage and visitor platforms from period views. The restored ship provides clues to structure. Paint, locker contents, personal effects and the exact arrangement of the entry ports remain interpretations. The desktop dayWatch query clears slung hammocks, covers the starboard entry and leaves the port opening. It is a photography option. Normal navigation and the portable build retain their usual access.

The [Portsmouth trail](https://portsmouth.historicdockyard.co.uk/wp-content/uploads/2024/06/Trafalgar-Trail-Walking-Tour.pdf#page=2) identifies a copper-lined magazine. A [model shipbuilding study](https://www.modelshipbuilder.com/publications/msbj/msbj_2012-06.pdf#page=5) distinguishes the store, filling space and glazed light room. The screen above the existing access is an interpretation of that separation. The build models the grille and light enclosure, without physical panes or a complete adjacent room. The restored filling-room display remains a comparison for later work.

For the forecastle slide, compare the [Falkirk study of carronades](https://falkirklocalhistory.club/wp-content/uploads/2019/03/object-9-carronade.pdf) pp. 28–31 and 35 with the two forecastle views. The screw, slot, rider and training wheels are plausible in service. The individual dimensions come from the space available. See [Falconer](https://www.gutenberg.org/files/57705/57705-h/57705-h.htm) under BED, QUOINS and LASHING for terminology. The 1808 regulations in history/regs1808.txt, lines 15707 and 15739, give context for bedding a few years later. Neither the precise colour of the blankets nor the arrangement of personal belongings is known.

The middle gun deck tour at 40m23s shows the slanted bench support and diagonal brace. These were missing on the plain rectangular supports. The paired trestles use the existing seat centres and deck crown. Treat the rake, brace thickness and dowels as construction estimates. The seat footprint stays fixed.

For the riding bitts see [Falconer, BITS](https://www.gutenberg.org/cache/epub/57705/pg57705-images.html). Use the existing posts, crosspieces and riding cable as anchors. Check the added forward standards against the deck, cable and passage grid. The size of the knees and the precise form of each fastener remain design choices. See the library copy of history/regs1808.txt at lines 12860–12871 and 12985–12992 for powder horns and the captain’s discretion. This supports their presence aboard, without establishing how many were hanging at each gun. The hanging tables indicate an ordinary watch. Do not infer a ship cleared for action from the open gunports alone.

### Reconstructed viewpoints

    python -B qa/sightlines.py $lib "$root/lenses.json"
    node qa/portfolio.mjs "$root/Sightlines" . 1920 standard --watch --track "$root/lenses.json"
    python -B qa/sightlines.py $lib "$root/lenses.json" --rendered "$root/Sightlines"
    python -B qa/gallery.py "$root/Sightlines"

To review a second build, repeat the capture with the same lenses and a fresh folder. Use the earlier run as a baseline. An unmatched pose, weather, image size or field of view invalidates the change grid. Exposure drift is displayed with each result. The grid compares the two viewer images only.

    node qa/portfolio.mjs "$root/Revisited" . 1920 standard --watch --track "$root/lenses.json"
    python -B qa/sightlines.py $lib "$root/lenses.json" --rendered "$root/Revisited" --baseline "$root/Sightlines"
    python -B qa/sightlines.py $lib "$root/lenses.json" --rendered "$root/Revisited" --baseline "$root/Sightlines" --match-lens

The last command writes lens.html beside index.html. Select Match lens to project a rectilinear grid through the tour’s four fisheye coefficients and focal lengths. The level correction uses the camera right vector and pitch. The browser draws the result locally with a 30 px triangular grid. Show original restores the untouched photograph. This projection keeps the centre scale but loses some peripheral coverage. It does not register the ship a second time.

These pairs use the local sparse camera rotations, a levelled frame and the labelled deck fit. Reject a position that differs by more than 25 mm from its own rounded local sighting. This checks the transform convention only. The ship registration itself can drift by roughly a metre. The viewer follows camber and sheer at the eye and matches the central focal scale, without source roll or fisheye distortion. Review structural rhythm, reach, silhouettes and the way paint catches light. Avoid pixel subtraction between different lenses.

For additional paired sheets pass --bow BEFORE AFTER and --hold BEFORE AFTER to evidence.py. Use matching --watch runs in each pair. The bow uses hawse, headwork, cathead, chains and channels. The second pair covers hoist, anchor, eagle, lion, mag and hold. Add storage and grilles to the later capture for extra installed views.

Use --fittings BEFORE AFTER for the five additional briefs covering the forecastle mount, berths, hearth, workshop and stowage. Match these cameras and settings in both builds.

    node qa/portfolio.mjs "$root/FittingReview" '^(slide|bed|screw|rollers|bunk|sick|clew|sling|bedside|range|kettle|drum|whelps|tools|door|stowed|cargo)$' 1920 standard --watch

Pass --belfry "$root/BellBaseline" to evidence.py to inspect an example where copying the photograph would give the wrong identity. [Portsmouth Historic Dockyard](https://historicdockyard.co.uk/five-things-you-might-not-know-about-the-battle-of-trafalgar/) attributes the present bell to HMS Africa. Check the installed model with its working pivot. The original export alone omits the detailed casting.

    node qa/portfolio.mjs "$root/BellBaseline" '^(belfry|clapper|bronze)$' 1280 standard --watch --check-fit

The separate gun study uses the same battery section as the portfolio, with fine loose ends on the foreground cordage. The ends are seeded for repeatable comparison. This detail is confined to the offline study.

    $env:VICTORY_HEMP_STUDY='1'
    node qa/section-render.mjs $blender "$root/batteries" "$root/GunStudy" 5760 384 linchpin gunner coil falls loop cheek purchase deck
    Remove-Item Env:VICTORY_HEMP_STUDY
    python -B qa/gallery.py $root --plan qa/gun-study.json --name Gun.html

## Photography

The later stern series records the painted name and warmer outer glazing bars. The comparison uses library views 132088285 and 132088287 and the [restoration designers’ account](https://www.grafik.net/ship-shaped/). The letter outlines are original. The 2023 photographs establish the observed spacing and the way the name follows the counter, without proving the 1805 outlines. The earlier sailing series preserves the previous lettering for comparison.

    node qa/portfolio.mjs "$root/Aftercast" '^(counter|taffrail|gilt|carved|stream|sternway|watchfire|firstlight|glass|ensign)$' 5760 standard --underway --fresh --full-sky --watch --check-fit --print
    python -B qa/gallery.py $root --plan qa/counter.json --name Counter.html

Set $blender to the Blender 5 executable. Use --watch for the daytime arrangement and composed lenses. Sailing studies advance the simulation before capture and close the ports. The separate battery studies show the guns out. Use --route to exercise the lower to middle deck ladder with simulated forward input after the last shot.

    node qa/portfolio.mjs "$root/Scud" '^(firstlight|soundings|swell|west|stem|aloft|helm|poop|evening|broad|running|lee)$' 3840 standard --watch --underway --fresh --full-sky --route
    node qa/portfolio.mjs "$root/batteries" '^approach$' 1280 standard --watch --geometry --check-fit
    node qa/section-render.mjs $blender "$root/batteries" "$root/Battery" 3840 192 loop rail ironwork coil purchase falls bay mess trestle
    node qa/section-render.mjs $blender "$root/batteries" "$root/Copper" 3840 192 coppers range forecap barrel cargo lashings
    node qa/portfolio.mjs "$root/Inspection" '^(headwork|eagle|lion|bend|larboard|hawse|chains|channels)$' 3840 standard --watch --route
    node qa/portfolio.mjs "$root/CleanWard" '^(sick|bed|screw|traverse|rollers|slide)$' 3840 standard --watch --geometry --sickbay
    node qa/section-render.mjs $blender "$root/CleanWard" "$root/Infirmary" 3840 192 ward issue surge linen

Repeat the geometry capture and section render with a fresh export directory and the following substitutions. For a preview try 1152 pixels and 18 samples. The edge and occlusion shaders start at 24 samples.

| Export camera | Extra flag | Output directory | Samples | Shots |
| --- | --- | --- | --- | --- |
| pillars | --upper | Hatchway | 192 | companion posts aisle chocks |
| cable | --lower | LowerRun | 192 | thirtytwo grape |
| cable | --lower | Riding | 192 | bitts riding tier cable standards |
| sling | --gunroom | Gunroom | 192 | sling clew |
| cable | --orlop | Orlop | 224 | cockpit |
| cable | --orlop | Below | 192 | baylight tools lantern lights berth bench |
| mag | --hold | Shingle | 192 | grille kegs dunnage cooper |
| cabin | --stern | QuarterGallery | 192 | orders light log afternoon wake |

The ship-space mesh transfer contains triangles and rope axes. It can omit instanced detail and objects outside the section. Cycles reconstructs rope lay, surface relief and reflections, with area sources for light through apertures. The newer stern pass includes thin glazing and a procedural sky. These studies use different hours and lighting. They do not predict a single historical exposure or measure performance in the viewer.

The transfer skips disabled source batches and the simplified sun meshes, which otherwise double the cloth and cause mottled shadows. Keep off-camera sections as occluders. For each ordnance group use the live recoil transforms on the shadow instances with the detailed mesh, ignoring the two camera-specific streams.

Verify the settings digest before retiring a temporary section.bin. Keep the render and its settings together. The gallery checks image digests and dimensions before linking them.

    python -B qa/gallery.py $root --plan qa/portfolio.json --name Victory.html
    python -B qa/gallery.py $root --name Victory.html

After geometry changes repeat the [portable bake and inspection](../../scripts/aboard/README.md), then run the [viewer checks](../README.md). Record the device and viewport. Browser touch emulation does not establish performance on a phone.

## Review of the December refit

The private catalogue check on 28 December 2026 found 3,722 records. The 3,633 files included one empty capture marker. All 926 supplied file digests matched. Each of the 83 camera directories contained an images, cameras and points3D binary triplet. Six source-video records refer to external downloads whose contents were not checked. These numbers establish file coverage only.

Of 2,697 stills, 437 belong to the held-out tour. Exclude all 373 test and viewer renders from reference evidence. A panorama crop and its parent share a viewpoint. The 124 material patches and 1,322 object-set rows are selections from the collection. Never count them as independent corroboration. The catalogue lists 20 depth meshes, 11 splats and five lidar records. Treat derived geometry, a covered modern hull and a period plan as different kinds of evidence.

### Where to inspect the changes

These notes update the original [interior pass](../../docs/interior-detail.md). Use the headings in the library’s ranked review to find the initial concerns. The study names below refer to the gallery plans. The tests check the installed design, not the historical accuracy of the design.

| Area | Inspection point | Remaining question |
| --- | --- | --- |
| Structure | Look up from the upper hatch in Daylight below deck. Follow the knees and short timbers under the beams. Check the pillars at the hatch corners. | A match to the rhythm of a filmed passage does not establish every moulding or timber dimension. |
| Guns | Compare The port battery with the assembled middle deck. Trace the rear loop, pin and chain, both ends of the breeching, the tackles and truck contact. On the forecastle inspect the slotted bed below each moving slide. | The wear pattern, amount of loose fibre and paint are art decisions. Fine fibres are confined to the close Cycles study and middle deck spheres. |
| Below | Look along the riding cable, through the workshop grille and down the hold beside the casks. Inspect the floor, riders and boundaries of the light room. | The camera solutions disagree on deck height. Workshop stock and magazine layout remain interpretations. |
| Stern | Compare Under sail with The stern at the counter. Follow the painted name and glazing bars. Inside, inspect the ledge beneath the nine lights. | The lettering, checked cloth, position of furnishings and paint colours remain uncertain. |
| At sea | Compare the waterline, hull stripes, bow fittings and rigging in the live views. | Distant rigging, bow ornament and the entry-port arrangement need more evidence. Do not add modern boarding equipment or infer action stores from visitor displays. |

The portfolio contains 22 live WebGPU views and 46 Cycles studies at 3840 × 2160. Each live frame has a ship clock, weather, pose or world transform, exposure, browser and viewport in its report. The desktop adapter reported NVIDIA Blackwell. The offline camera records give position, target, focal length, sun vector and exposure on a GeForce RTX 5090 with Blender 5.3.1. The portable check used Chrome 159 with simulated touch at 390 × 844 and default daylight.

Use --check-fit with the latest desktop build for a count check before exporting. Raw component tests initially missed a failure to replace bench feet and riding bitts after the contact pass trimmed them. Check the installed counts even when the component tests pass. The count check describes this build, not the historical inventory.

An independent reviewer compared the frozen interiors against one held-out 2017 tour. The comparison excluded the final riding-bitt plates. No held-out frame entered the working sheets or materials.

| Area | Source frames | Agrees in broad form | Remaining difference |
| --- | --- | --- | --- |
| Lower battery | 031808, 036112 | Stepped carriage and breeching through the rear loop | The filmed deck is darker and catches stronger reflections. The 1805 finish remains uncertain. |
| Sick berth | 015448 | Suspended canvas and wooden battens beside guns | More canvas sag in the tour. Bedding and spacing are interpretations. |
| Great cabin | 019768, 020242 | Stern curve, panels and checked floorcloth | Rug extent and furniture arrangement differ. |

The paired views use the 2019 and 2022 material only. The two obstructed upper deck views at 05m39s and 05m44s illustrate why registration needs visual checks. No grade or claim of photographic equivalence follows from a passing geometry or render audit.

## Comparing the viewer with Cycles

The private comparison uses the original flat gallery parent and its unmodified settings, report files, PNGs, JPEGs and eight panorama readers. The package needs the same Chrome and WebGPU setup as the desktop checks. Use the normal build in `web/dist`. All commands below run from `web`. Supply the gallery parent as `$root` and use new output directories for each run.

The earlier build is `3bb430a`. The baseline preview reads the changed source modules and both portable binaries from the commit and builds in memory on loopback. It leaves the working tree, normal build and launcher in place. It expects the same viewer entry point, public resources, dependencies and build configuration. It rejects a comparison when those tracked inputs differ.

    $env:VICTORY_CAPTURE_MIB=9500
    npm.cmd run build
    node qa/portfolio.mjs "$root/LiveDesktop" '.' 3840 standard --replay "$root" --check-fit
    node qa/portfolio.mjs "$root/LiveBefore" '.' 3840 standard --replay "$root" --baseline 3bb430a
    node qa/portfolio.mjs "$root/LiveWatch" '.' 3840 standard --replay "$root" --watch --check-fit
    node qa/replay-aboard.mjs "$root" LiveAboard
    node qa/replay-aboard.mjs "$root" AboardBefore 3bb430a
    node qa/replay-spheres.mjs "$root"
    node qa/portfolio.mjs "$root/BowOriginal" '.' 2560 standard --match-album "$root" --baseline 3bb430a
    node qa/portfolio.mjs "$root/BowCurrent" '.' 2560 standard --match-album "$root" --check-fit
    node qa/portfolio.mjs "$root/OceanOriginal" '.' 2560 standard --match-album "$root" --underway --fresh --baseline 3bb430a
    node qa/portfolio.mjs "$root/OceanCurrent" '.' 2560 standard --match-album "$root" --underway --fresh --check-fit
    node qa/replay-book.mjs "$root" Compare
    node qa/replay-book.mjs "$root" OnDeck --sea
    node qa/replay-book.mjs "$root" Compare --verify
    node qa/replay-book.mjs "$root" OnDeck --sea --verify

Open `Compare/index.html` for the 76 Cycles stills and eight 360° opening views. Four gun angles recur in two studies. The default pair uses the standard desktop viewer at high detail. Choose three views to include the original desktop build, or select the day watch or portable version. The wipe and zoom controls preserve registration across images. The capture records give the source hash, camera transform, sun, exposure when available, viewport and drawing buffer. The 36 mm horizontal camera gate converts to a vertical field of view at 16:9. Panorama matches use the reader’s projection and starting pitch. The check compares the actual camera matrix in ship coordinates, without fitting or warping the images.

For the 71 sunlit comparisons the desktop clock and sun offset match the Cycles sun direction to within 0.01°. Each renderer keeps its own light intensity, ambient fill, exposure and tone mapping. Thirteen Cycles views have no direct sun. The portable WebGL 2 high detail captures use built-in daylight at 1792 × 1008 on desktop Chrome. No physical handset is involved. The original Cycles studies use section exports, local light sources and separate materials. The close rope and sick berth studies add extra fibres.

Open `OnDeck/index.html` for the 55 original WebGPU photographs. There are 48 distinct control views. The earlier and current builds both use standard WebGPU at high detail, automatic sky resolution and the ordinary ship configuration at 2560 × 1440. The gallery photographs use day watch. The sailing photographs also request the full sky. The verifier compares the camera matrix, lens, weather, speed and simulation time to each saved frame. The three-column view retains the original photograph and both controls, even when the same camera appeared in different print runs.
## Light below decks

Use the original private study parent. Each new run needs an unused sibling directory. The relighting baseline is the saved **LiveDesktop** refit. The earlier Git revision referenced above represents a different ship. Retain the two source records separately.

1. Register the working view with fixed landmarks before comparing a movable prop or the colour of a material. Save the initial position. In the tour book, **Same camera** keeps that position across builds. **Camera shift** keeps the rebuilt model fixed and moves the eye. Three of the 22 views have hand-marked projection and visibility criteria. The five other adjusted positions provide context only. A photo of the museum ship cannot establish an exact 1805 arrangement.
2. Inspect both ends and a cross-section of each attachment. Test a threshold with the walker, from either side, on each renderer. Check that a hole in a floor also pierces the ceiling from below. Use the shell checks in [the workshop](../../scripts/yard/README.md#interior-light-and-physical-fit) for station coverage.
3. Compare each material in its normal lighting and inspect colour, normal and roughness separately. Sample the two rows of fastenings independently. Measure pitch continuity at multiple stations and check the normal response across the edge. The widths are apparent dark bands in model space, with some shadow. They are not dimensions from the tours.
4. For a proposed light source, first find its projected position. With camera, weather and simulation frozen, switch it off. Require a change of the right colour near the wick. Independently check that unlit gilding stays dark. Use another bearing when a sail obscures a lantern.
5. Keep a failing control for each new review. A smaller average brightness error cannot clear a failed attachment, visibility, material or lighting test. The 64 × 36 grid describes broad light placement against the historical Cycles set. Record all exceptions, including remodelled and occluded objects, without deleting awkward cameras.

### Replaying the comparison

Run from `web` on Windows with Chrome, WebGPU and the ordinary production build. Set `$root`, `$library` and `$blender` locally. Check the scratch budget first. A single new output directory is used per run. The small fixed list is exported as `focus` so recording and validation cannot select different cameras.

```powershell
$focus = node --input-type=module -e "import {focus} from './qa/lighting-performance.mjs'; console.log(focus.join('|'))"
$night = '^(lunar|belltime|nightsea|moonwake|gold|daystar)$'
function Measure-ViewerPasses($prefix,$tail) {
  node qa/lighting-run.mjs $root "${prefix}1080$tail" $focus 1920 180 3
  node qa/lighting-run.mjs $root "${prefix}UHD$tail" $focus 3840 152 3
  node qa/lighting-run.mjs $root "${prefix}All$tail" '.' 1920 120 1
  node qa/lighting-run.mjs $root "${prefix}Wide$tail" '.' 3840 120 1
  node qa/lighting-run.mjs $root "${prefix}SurfaceFPS$tail" '.' 3840 150 1 --surface
}
```

The starting build supplied `LiveDesktop`, `Revisited`, `BlueWatch`, `FloorCycles`, `BeforeFloor`, `BeforeNight` and `Measure-ViewerPasses Before ''`. Preserve those captures, the source Cycles settings and the spherical projections. The starting floor and night records use the commands below with their original directories. Do not regenerate a missing baseline from the changed ship.

```powershell
node qa/lighting-run.mjs $root AfterDesktopR '.' 3840 0
node qa/lighting-run.mjs $root AfterFloorR '.' 2560 0 1 --surface --inspect
node qa/lighting-run.mjs $root SurveyR 'Survey_' 2560 0 1 --landmarks --watch
node qa/portfolio.mjs "$root/NightFinalR" $night 3840 standard --watch --check-fit --underway --fresh --full-sky --lamp-check
node qa/portfolio.mjs "$root/NightPrintR" '^lunar$' 7680 standard --watch --check-fit --underway --fresh --full-sky --print
node qa/portfolio.mjs "$root/Access" '^(beam|lgd|cabin|approach)$' 1600 standard --check-fit --route
node qa/portfolio.mjs "$root/TrackFinalR" '.' 1920 standard --watch --check-fit --track "$root/lenses.json"
node qa/portfolio.mjs "$root/AlignedR" '.' 1920 standard --watch --check-fit --track "$root/Registration/aligned.json"
python -B qa/sightlines.py $library "$root/lenses.json" --rendered "$root/TrackFinalR" --baseline "$root/Revisited" --match-lens
python -B qa/sightlines.py $library "$root/Registration/aligned.json" --rendered "$root/AlignedR" --match-lens
node qa/portfolio.mjs "$root/TableSection" '^lgd$' 1280 standard --geometry --lower --watch --check-fit
node qa/portfolio.mjs "$root/ForwardSection" '^approach$' 1280 standard --geometry --battery --surround --watch --check-fit
node qa/section-render.mjs $blender "$root/TableSection" "$root/PitchCycles" 2560 256 floorfast floorpairs floorends floorrun floorrake floorlane floorbay floorother surveysling surveyeye surveybush surveystopper
node qa/section-render.mjs $blender "$root/ForwardSection" "$root/CompanionCycles" 2560 256 surveycapstan surveystair surveyafterwell surveyforegrate surveydresser surveysash surveyroom surveybrodie surveyhearth surveyspit surveyservice
```

Close other render workloads before timing. WebGPU Standard uses high quality, automatic scaling off and 4× MSAA. The records distinguish the requested viewport from the larger drawing buffer. Each pass advances the ship by 1/60 second per frame with uncapped presentation, up to three outstanding submissions and a final queue drain. FPS is total frames divided by wall time. The 95th percentile describes submission intervals. Sparse GPU timestamps are reported separately. A device loss invalidates the run. Keep the interruption distinct from a complete retry and disclose any additional timing session.

```powershell
Measure-ViewerPasses After R
# Optional independent repeat of the complete 1080p set of 14.
node qa/lighting-run.mjs $root AfterRepeatR $focus 1920 180 3
python -B qa/surface.py "$root/AfterFloorR" --reference $library
python -B qa/night_watch.py "$root/BeforeNight" "$root/NightFinalR"
python -B qa/light_review.py $root --after AfterDesktopR
node qa/relight-book.mjs $root Relit R $library
node qa/relight-book.mjs $root Relit R $library --verify
```

The book requires the portable review under `portableFitted/review` and both registration records. HTML and contact sheets reuse the source images. The verifier recomputes image hashes, checks the timing records, exercises the controls, opens the local tour links and checks phone-width layout. Keep every book that references the library private. The portable examples use simulated phone dimensions on a desktop GPU.
