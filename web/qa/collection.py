"""Bind the photographic studies and optional local evidence into one reading order."""
import argparse
import base64
import hashlib
import json
from html import escape
from pathlib import Path

from PIL import Image
from gallery import check, Links


INTRO = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HMS Victory · At sea in 1805</title>
<style>
:root{background:#10191d;color:#f7f1e5;color-scheme:dark;font:16px/1.6 system-ui}
body{margin:0 auto;max-width:1840px;padding:0 4vw 4em}
header,footer,article,nav{display:flex;gap:2em;align-items:center;justify-content:space-between}
header{padding:1.4em 0}header,footer,nav{border-bottom:1px solid #726954}
header,small{font:500 .73rem/1.7 system-ui;letter-spacing:.19em;text-transform:uppercase;color:#e8c997}
header a,nav a{padding:.4em 0}
h1,h2{font:normal clamp(2.2em,4.6vw,5.4em)/1.08 Georgia;margin:.24em 0 .4em}
h1{font-size:clamp(3.2em,7.6vw,8.9em);letter-spacing:-.04em}
h2{font-size:clamp(2em,3.2vw,3.8em)}
p{margin:.7em 0 1.5em;max-width:55ch;color:#d0d2cd}
a{color:inherit;text-decoration-color:#ab9673;text-underline-offset:.36em}
a:hover{color:#fff1bf}a:focus-visible{outline:3px solid #efcf94;outline-offset:4px}
img{width:100%;display:block;aspect-ratio:16/9;object-fit:cover}
main{margin:1.35em 0 3em;position:relative}
main div{position:absolute;left:0;bottom:0;right:0;padding:12% 4% 4%;
background:linear-gradient(transparent,rgba(9,16,20,.94));pointer-events:none}
main div a{pointer-events:auto}main small{color:white}
article{padding:3.2em 0;gap:5vw;border-top:1px solid #465054}
article>a{flex:1.65}article div{flex:1}
article:nth-of-type(even){flex-direction:row-reverse}
footer,nav{padding:1.8em 0;flex-wrap:wrap}footer{align-items:baseline}
footer p{margin:0;max-width:74ch}nav{justify-content:flex-start;gap:1em 2em}
@media(max-width:760px){
header{gap:1em;font-size:.64em}
article,article:nth-of-type(even){display:block;padding:2em 0}article div{margin-top:1em}
main div{position:static;padding:1em 0;background:none}main{margin-bottom:2em}
footer,nav{gap:.9em 1.45em}nav{display:grid}
}
</style>
<header><span>At sea &nbsp; / &nbsp; 1805</span><a href="#studies">Photographic studies</a></header>
<main><a href="Refit.html"><img src="Scud/firstlight.jpg" alt="Victory under sail at first light"></a>
<div><small>A reconstruction in thirteen chapters</small><h1>HMS <i>Victory</i></h1>
<a href="Refit.html">Open the 68 views in 4K &nbsp; &rarr;</a></div></main>
<p id="studies">Begin off the port quarter, then go aboard. The main sequence pairs 22 views from the running ship with 46 interiors lit in Blender Cycles. The studies below let you stay longer in one place.</p>"""

BOOKS = [
    ('Sea.html','Prints/headsea.jpg','Under sail','13 views · 5760 × 3240',
     'From the waterline to the main yard, with the ports shut and the ship making way. The WebGPU simulation supplies the wind, waves, sails and light.'),
    ('Gun.html','GunStudy/coil.png','The port battery','8 views · 5760 × 3240',
     'Follow a single gun from the deck up. Look for the pin in the axle, the blocks and the heavy breeching through the loop at the rear of the barrel.'),
    ('Forecastle.html','Forecastle/elevate.png','On the forecastle','7 views · 3840 × 2160',
     'The bell and the short gun in raking daylight. The view down the slot in the bed shows where the upper carriage travels.'),
]

RESEARCH = [
    ('Changes.html','Before and after'),
    ('ArtBook/index.html','17 art sheets'),('FittedStudio/index.html','Isolated fittings'),
    ('Revisited/lens.html','22 tour comparisons'),('Orlop.html','Orlop point studies'),
    ('Finish.html','Wood and iron samples'),
]


def contents_for(root, research=False, separate=False):
    root=root.resolve()
    if root.is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError('Choose the private capture parent')
    intro=INTRO
    if separate:
        intro=intro.replace('Refit.html','refit/index.html').replace('Scud/','refit/Scud/')
    html=[intro]
    if research and (root/'Relit/index.html').is_file():
        check(root/'Relit/index.html')
        html.append('<nav><small>Light below decks</small><a href="Relit/index.html">Before, after and Cycles</a><a href="Relit/index.html#deck/Surface_pairs">Pitch and fasteners</a><a href="Relit/index.html#moon/lunar">Under the moon</a><a href="Relit/index.html#fitting/Survey_dresser">Galley and structure</a><a href="Relit/index.html#rates/UHD">Frame rates</a></nav>')
    if (root/'Compare/index.html').is_file() and (root/'OnDeck/index.html').is_file():
        check(root/'Compare/index.html')
        check(root/'OnDeck/index.html')
        html.append('<nav><small>Matched cameras</small><a href="Compare/index.html">Viewer and Cycles · 84 comparisons</a><a href="OnDeck/index.html">Real-time viewer before and after · 55 photographs</a><a href="Compare/before-now-cycles.jpg">Five views of the refit</a></nav>')
    if (root/'Highlights.html').is_file():
        check(root/'Highlights.html')
        prefix='gun/' if separate else ''
        html.append(f'<article><a href="Highlights.html"><img loading="lazy" src="{prefix}GunStudy/coil.png" alt="A gun on the middle deck"></a><div><small>12 selected views · 8 panoramas</small><h2>A short tour</h2><p>Step aboard at first light and follow the ship from the upper deck to the orlop. Choose 360° beside a picture to look around the room.</p><a href="Highlights.html">Take the short tour &nbsp; &rarr;</a></div></article>')
    check(root/('refit/index.html' if separate else 'Refit.html'))
    books=list(BOOKS)
    if (root/('berth/index.html' if separate else 'Berth.html')).is_file():
        books.append(('Berth.html','SickBerth/daycot.png','In the sick berth','4 views · 7680 × 4320',
                      'Follow the cots along the starboard side, then come closer to see the cords, the canvas and the turned edge of a blanket.'))
    if (root/('night/index.html' if separate else 'Night.html')).is_file():
        books.insert(0,('Night.html','BlueWatch/nightsea.jpg','The night watch','10 views · 7680 × 4320',
                        'Watch the light change on the sails from the first glimpse of the stern lanterns to daybreak. All ten views come from the ship and ocean simulation.'))
    if (root/('counter/index.html' if separate else 'Counter.html')).is_file():
        books.append(('Counter.html','Aftercast/sternway.jpg','The stern','10 views · 5760 × 3240',
                      'A later study of the stern lights and painted lettering. Compare the earlier treatment in Under sail with the revised counter from either quarter.'))
    if (root/('light/index.html' if separate else 'Light.html')).is_file():
        books.insert(0,('Light.html','Skylight/vault.png','Daylight below deck','11 views · 7680 × 4320',
                        'Follow the light through the hatch and the gunports, then into the great cabin. The links below each picture give the lenses, exposures and air settings.'))
    if (root/'Turn/companionway.html').is_file():
        count='Eight' if (root/'Turn/writing.html').is_file() else 'Six' if (root/'Turn/train.html').is_file() else 'Four'
        books.insert(0,('Turn/companionway.html','WideHatch/hatch.jpg','Look around the ship',count+' 360° panoramas',
                        'Turn from the hatch towards the guns, then visit the great cabin. Drag or use the arrow keys to look around. Each view loads a high-resolution sphere.'))
    for path,frame,title,note,copy in books:
        if separate and '/' not in path:
            prefix=Path(path).stem.lower()+'/'
            path,frame=prefix+'index.html',prefix+frame
        check(root/path)
        html.append(f'<article><a href="{path}"><img loading="lazy" src="{frame}" alt="{title}"></a>'
                    f'<div><small>{note}</small><h2>{title}</h2><p>{copy}</p>'
                    f'<a href="{path}">Open the study &nbsp; &rarr;</a></div></article>')
    html.append("""<footer><small>Reading the pictures</small>
    <p>Select a picture in a gallery to open it. Use the arrow keys to move between views and Escape to return. The pixel count under each image opens its capture record.</p>
    <p>These are different moments and ship configurations. The guns are run out in the battery study. The close studies use local sections in Cycles with additional surface relief, optical focus and fine rope strands. Distant rigging is incomplete. The colours, entrances and loose furnishings remain interpretations.</p></footer>""")
    if research:
        html.append('<nav><small>Private reference review</small>')
        if (root/'Handoff/index.html').is_file():
            check(root/'Handoff/index.html')
            html.append('<a href="Handoff/index.html">Artist and reviewer pages</a>')
        if (root/'DeckReview.html').is_file():
            check(root/'DeckReview.html')
            html.append('<a href="DeckReview.html">Gun deck map</a>')
        for path,label in RESEARCH:
            check(root/path)
            html.append(f'<a href="{escape(path)}">{escape(label)}</a>')
        html.append('</nav>')
    html.append('</html>')
    contents='\n'.join(html)
    links=Links(root)
    links.feed(contents)
    links.close()
    return contents


def bind(root, research=False, separate=False):
    contents=contents_for(root,research,separate)
    with (root/'Victory1805.html').open('x',encoding='utf-8') as stream:
        stream.write(contents)
    check(root/'Victory1805.html')


def verify_frame(image, sphere=False):
    live=image.suffix=='.jpg'
    record=image.parent/('report.json' if live else 'settings.json')
    info=json.loads(record.read_text(encoding='utf-8'))
    if live:
        row,=[entry for entry in info['results'] if entry['name']==image.stem]
        bounds=info['viewport']
        if 'world' not in row or 'weather' not in row:
            raise ValueError('Incomplete viewer record for '+image.name)
    else:
        row=info['views'][image.stem]
        bounds=info
        if 'eye_m' not in row or 'to_sun' not in row:
            raise ValueError('Incomplete Cycles record for '+image.name)
    if (info.get('projection')=='equirectangular') != sphere:
        raise ValueError('Wrong projection for '+image.name)
    with image.open('rb') as stream:
        if hashlib.file_digest(stream,'sha256').hexdigest()!=row['sha256']:
            raise ValueError('Changed image '+image.name)
    with Image.open(image) as frame:
        if frame.size!=(bounds['width'],bounds['height']) or (sphere and frame.width!=2*frame.height):
            raise ValueError('Wrong dimensions for '+image.name)
        frame.verify()
    return record


def verify(root):
    root=root.resolve()
    landing=check(root/'Victory1805.html')
    books={'Refit.html','Sea.html','Night.html','Light.html','Gun.html','Berth.html','Counter.html','Forecastle.html','Highlights.html'}
    stills=set()
    tour=set()
    for page in landing:
        if page.name in books or (page.name=='index.html' and page.parent.name in {Path(b).stem.lower() for b in books}):
            targets=check(page)
            frames={p for p in targets if p.suffix in ('.png','.jpg')}
            if not frames:
                raise ValueError('Empty album '+str(page))
            for image in frames:
                if verify_frame(image) not in targets:
                    raise ValueError('Missing record link for '+image.name)
            stills.update(frames)
        elif page.parent==root/'Turn':
            pending={page}
            while pending:
                station=pending.pop()
                targets=check(station)
                image,=[p for p in targets if p.suffix=='.png']
                verify_frame(image,True)
                # Check the offline WebGL payload as well as the flat source.
                encoded=base64.b64encode(image.read_bytes())
                if encoded not in station.read_bytes():
                    raise ValueError('Different embedded image in '+station.name)
                tour.add(station)
                pending.update(p for p in targets if p.parent==root/'Turn' and p.suffix=='.html' and p not in tour)
        elif page.suffix=='.html':
            check(page)
    if not stills or tour != set((root/'Turn').glob('*.html')):
        raise ValueError('Missing plates or unreachable panorama')
    print(len(stills),'stills and',len(tour),'panoramas verified')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--research',action='store_true')
    parser.add_argument('--verify',action='store_true',help='Check a bound collection in place')
    parser.add_argument('--separate',action='store_true',help='Read separate photograph.py outputs')
    args=parser.parse_args()
    if args.verify:
        verify(args.root)
    else:
        bind(args.root,args.research,args.separate)
