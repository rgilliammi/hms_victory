# From the helm to the heads

The viewer reconstructs a sailing configuration for 1805. Present-day photographs help locate surviving features. A drawing of a model is evidence for a possible arrangement. Neither alone dates a fitting to Trafalgar. The dimensions below describe our reconstruction.

## Helm and binnacle

The quarterdeck continues aft below the poop. The double wheel sits in this shelter, with the compass cabinet near the break of the poop. Both passages run past the wheel. See the [Victory hull instructions, pages 27–28](https://www.mhm-modellbau.de/downloads/KR-29014-Victory_Hull.pdf#page=27) for the relative layout. We interpret the [published wheel diameter](https://www.maritimeheritage.org.au/documents/MHA%20June%202015%20journal.pdf#page=12) of 5 feet 9½ inches as the span over the handles. The axle station, screen, open doors and clearances are fitted to our hull.

## Bow

The [Society for Nautical Research tour](https://snr.org.uk/the-mariners-mirror-podcast/hms-victory-an-audio-tour-part-2-the-gundecks/) and [historical discussion of the sick berth](https://jmvh.org/article/georgian-naval-warfare-ships-and-medicine-1714-1815/) informed the pair of roundhouses at the forward end of the upper battery. The small steps, seats and interior finishes are interpretive. Each side has its own route and three lights.

The [hull instructions, pages 13 and 31](https://www.mhm-modellbau.de/downloads/KR-29014-Victory_Hull.pdf#page=13) distinguish the forward ports and hawse holes from the gun count. The lower pair stay closed. The middle pair have side-hung red shutters, shown open with the battery as in the photographic reference. This choice allows inspection of the aperture and differs from the closed display in the kit. Four lined bores cross both hull skins below. Two carry the existing anchor cables. There are no extra guns.

## Following a rope

[Steel, 1794](https://whalesite.org/anthology/1794_Steel_Elements_and_Practice.htm) describes the ratlines, braces, pendants and standing ends. His 13-inch spacing and shortened first and last six rows on the lower shrouds informed the ladder layout. We also used the [Victory rigging instructions, pages 14 and 26–27](https://www.mhm-modellbau.de/downloads/KR-29014-Victory_Rig.pdf#page=26). The colour and the estimated 1½-inch circumference of the ratlines are modelling choices. The ladders follow each installed shroud from the channels to the tops.

| Yard | Lead and belay | Evidence |
| --- | --- | --- |
| Fore | Main stay to fore brace bitts at the forward edge of the quarterdeck | Steel and b63 |
| Fore topsail | Down the main stay, via the first skid to the pin on the second | Steel and b64 |
| Fore topgallant | Main topmast stay, aft edge of fore top, belfry | b65 |
| Main | Two thimbles held off the after mizzen shroud, snatch block, inboard poop cleat | Steel and b66 |
| Main topsail | Mizzen stay, span below the hounds, after bitts | Steel and b67 |
| Main topgallant | Outside mizzen top to fourth lower shroud | b68 |
| Crossjack | Opposite main shroud to sixth quarterdeck pin | Steel describes crossing. We follow b69 for the particular shroud and pin. |
| Mizzen topsail | Gaff peak to outer stern cleats | Steel and b72 |
| Mizzen topgallant | Single from each arm, gaff peak, middle stern cleat | b73 |
| Fore and main royals | To the next topgallant masthead aft, then separate shroud cleats | [Later seamanship comparison](https://upload.wikimedia.org/wikipedia/commons/9/9a/Elements_of_seamanship_%28IA_elementsofseaman00park%29.pdf#page=99). The exact rig and deck belays are conjectural. |

The [published rigging project](https://hms-victory.net/?page_id=137) is useful for its line-by-line approach. We did not have its full set of plates. Each brace here is a geometric reconstruction with moving endpoints and approximate sag. The model does not simulate friction, elasticity or the crew hauling the loose ends. The original export remains the input for other rigging. These corrections take effect in the assembled desktop ship and the fitted portable bake.

## Verification

From `web`, run `node --test qa/braces-test.mjs qa/bay-test.mjs` and the normal build and smoke suite. The line overlap test first has to find the coincident deck falls in the source export. The sweep checks clearances against the bounds of the tops at 33 yard angles and three sail settings. The browser checks inspect the submitted strips, moving blocks, actual openings and navigation. The portable bake checks both full and distant geometry. `qa/yard-watch.mjs` accepts a fresh review directory and an optional Git revision for a matched pair of clips.

Inspect new shutters from both sides and watch the full steering and yard movements. A clean check at the rest pose cannot establish clearance in motion. For a new type of failure, preserve a failing example and check both the procedural assembly and the decoded portable data.
