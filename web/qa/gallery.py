"""Assemble an offline portfolio. Photos remain in their capture directories."""
import argparse
import json
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import url2pathname

from PIL import Image


STYLE = """
:root{color-scheme:dark;background:#10181b;color:#efe9dd;font:16px/1.56 system-ui}
body{margin:0 auto;width:min(94%,1800px)}a{color:inherit;text-underline-offset:.3em}
nav,header,figcaption,footer{display:flex;align-items:baseline;gap:1em;justify-content:space-between}
nav,footer{border-bottom:1px solid #495456;padding:1.35em 0}
nav,small,.number{color:#e3bb7d;text-transform:uppercase;letter-spacing:.16em;font-size:.75rem}
h1,h2{font:normal clamp(42px,6.8vw,130px)/1.1 Georgia,serif;letter-spacing:-.04em;margin:.52em 0}
h2{font-size:clamp(28px,3.7vw,78px);padding-top:.55em}
p{color:#c8c9c5;font-size:.94rem;max-width:58ch}
figure{margin:0;min-width:0}img{display:block;width:100%;aspect-ratio:16/9;background:#1a2326}
figcaption{margin:.95em 0 1.4em}strong{font:normal clamp(20px,1.8vw,32px)/1.2 Georgia,serif}
section{border-top:1px solid #495456;margin-top:2.2em}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:1.8vw}
aside{display:flex;flex-wrap:wrap;gap:.35em 1.35em;margin:0 0 2em;color:#e3bb7d}
aside a{text-decoration:none;padding:.2em 0;border-bottom:1px solid #445051}
aside a:hover,a:focus-visible{color:white}
small a,footer a{white-space:nowrap}footer{margin:4em 0;border-top:1px solid #495456}
dialog{border:0;padding:0;background:#080d0f;color:inherit;width:100vw;height:100dvh;max-width:none;max-height:none}
dialog::backdrop{background:#080d0f}body:has(dialog[open]){overflow:hidden}
dialog[open]{display:grid;grid-template-rows:1fr auto}
dialog>a{min-height:0}dialog img{object-fit:contain;width:100%;height:100%}
dialog div{display:flex;align-items:center;gap:1rem;padding:1rem 2vw}
dialog output{flex:auto}dialog button{background:transparent;color:#e3bb7d;border:1px solid #495456;
font:inherit;padding:.55em .85em;cursor:pointer}dialog button:hover{background:#243136}
@media(max-width:680px){dialog div{flex-wrap:wrap;gap:.7em}dialog output{flex-basis:100%}dialog button{flex:auto}}
@media(max-width:780px){header,footer{display:block}.pair{grid-template-columns:1fr}small{font-size:.64rem}}
"""

READER = """
<dialog aria-label="Plate viewer">
<a title="Open original image"><img alt=""></a>
<div><output aria-live="polite"></output>
<a hidden>360°</a>
<button type="button">Previous</button><button type="button">Next</button><button type="button" autofocus>Close</button></div></dialog>
<script>
const dialog=document.querySelector('dialog')
if (dialog.showModal) {
  const links=[...document.querySelectorAll('figure>a')]
  const [prev,next,close]=dialog.querySelectorAll('button')
  const image=dialog.querySelector('img')
  let selected=0
  function show(n){
    selected=(n+links.length)%links.length
    const link=links[selected], caption=link.querySelector('img').alt
    dialog.querySelector('output').textContent=(selected+1)+' / '+links.length+'   ·   '+caption
    image.alt=caption
    image.src=link.href
    image.parentElement.href=link.href
    const station=dialog.querySelector('div a')
    station.hidden=!link.dataset.station
    if(station.hidden)station.removeAttribute('href')
    else station.href=link.dataset.station
    if (!dialog.open)dialog.showModal()
  }
  links.forEach((a,i)=>a.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    show(i)
  }))
  prev.onclick=()=>show(selected-1)
  next.onclick=()=>show(selected+1)
  close.onclick=()=>dialog.close()
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight')show(selected+1)
    if(e.key==='ArrowLeft')show(selected-1)
  })
  dialog.addEventListener('close',()=>{
    image.removeAttribute('src')
    links[selected].focus({preventScroll:true})
    links[selected].scrollIntoView({block:'nearest'})
  })
}
</script>"""


class Links(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base = base
        self.checked = set()

    def handle_starttag(self, tag, attrs):
        for name, val in attrs:
            if name not in ('href','src') or val.startswith('#'):
                continue
            url = urlsplit(val)
            if url.netloc or url.scheme not in ('file',''):
                raise ValueError('Expected only local links')
            path = self.base / url2pathname(url.path)
            if not path.is_file() or not path.stat().st_size:
                raise FileNotFoundError(path)
            self.checked.add(path.resolve())


def check(page):
    links = Links(page.parent)
    links.feed(page.read_text(encoding='utf-8'))
    links.close()
    print(page.name, len(links.checked), 'distinct targets verified')
    return links.checked


def album(root, plan, filename, separate=False):
    root = root.resolve()
    if root.is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError('Use the private scratch parent')
    if Path(filename).name != filename or not filename.endswith('.html'):
        raise ValueError(filename)
    html = ['<!doctype html><html lang="en"><meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width,initial-scale=1">',
            '<title>HMS Victory · At sea, 1805</title><style>'+STYLE+'</style>',
            '<nav id="start"><span>A reconstruction &nbsp; / &nbsp; 1805</span><a href="#notes">Production notes</a></nav>',
            '<header><h1>HMS <i>Victory</i></h1><p>At sea before Trafalgar. A study of light, materials and working spaces aboard the ship. Select a plate to browse with the arrow keys. Select it again to open the full resolution image.</p></header>']
    folders = {folder for part in plan for group in part['groups'] for folder,_,_ in group}
    n = 0
    chapters=[(j,escape(row['title'])) for j,row in enumerate(plan) if row.get('title')]
    seen=set()
    for j,part in enumerate(plan):
        if part.get('title'):
            if j==chapters[0][0]:
                html.append('<aside aria-label="Chapters">'+''.join(f'<a href="#part{i}">{name}</a>' for i,name in chapters)+'</aside>')
            html.append(f'<section id="part{j}"><small>'+escape(part['medium'])+' · <a href="#start">Top</a></small><h2>'+
                        escape(part['title'])+'</h2><p>'+escape(part['note'])+'</p>')
        for group in part['groups']:
            html.append('<div class="pair">' if len(group)==2 else '<div>')
            for folder, key, caption in group:
                if any(Path(k).name!=k or k in ('','.','..') for k in (folder,key)):
                    raise ValueError(folder)
                book={'Aftercast':'counter','Skylight':'light','ChartLight':'light',
                      'SickBerth':'berth','GunStudy':'gun','BlueWatch':'night'}.get(folder,'refit')
                parent=root/book if separate else root
                run = parent/folder
                if run.resolve().parent != parent or not (run/'.victory-capture').is_file():
                    raise ValueError(run)
                offline = (run/'settings.json').exists()
                record = 'settings.json' if offline else 'report.json'
                report = json.loads((run/record).read_text(encoding='utf-8'))
                by_key = report['views'] if offline else {r['name']:r for r in report['results']}
                image = run/(key+('.png' if offline else '.jpg'))
                if image in seen:raise ValueError('Repeated plate '+str(image))
                seen.add(image)
                if sha256(image.read_bytes()).hexdigest() != by_key[key]['sha256']:
                    raise ValueError(image)
                expected = report if offline else report['viewport']
                with Image.open(image) as frame:
                    if frame.size != (expected['width'],expected['height']):
                        raise ValueError('Unexpected dimensions')
                    frame.verify()
                src=escape(image.relative_to(root).as_posix())
                desc=escape(caption)
                lazy='loading="lazy"' if n else 'fetchpriority="high"'
                n+=1
                station=part.get('stations',{}).get(key)
                attr=turn=''
                if station:
                    if not station.isascii() or not station.isalpha():
                        raise ValueError('Unexpected station name')
                    target='Turn/'+station+'.html'
                    attr=f' data-station="{target}"'
                    turn=f'<a href="{target}">360°</a> &nbsp; '
                html.append(f'<figure><a href="{src}"{attr}><img {lazy} src="{src}" alt="{desc}"></a>'
                            f'<figcaption><strong><span class="number">{n:02} &nbsp;</span>{desc}</strong>'
                            f'<small>{turn}<a href="{escape((run/record).relative_to(root).as_posix())}">{expected["width"]} px · {key}</a></small>'
                            '</figcaption></figure>')
            html.append('</div>')
        if part.get('title'):
            html.append('</section>')
    html.append(READER)
    if folders <= {'Skylight','ChartLight'}:
        html.append('<footer id="notes"><strong>Production notes</strong>'
                    '<p>Rendered from two sections of the ship in Blender Cycles. The sun, the light from the surrounding sky and the air within each space were varied to study contrast and depth. There is no simulated gunfire in these views.</p>'
                    '<p>The air density and arrangement of loose objects are artistic choices. Each caption links to the render settings and the camera position in metres. <a href="#start">Return to the first plate</a></p></footer></html>')
    elif folders == {'SickBerth'}:
        html.append('<footer id="notes"><strong>Production notes</strong>'
                    '<p>The suspended cots come from the fitted upper deck. The close study adds a crossed thread pattern to the canvas and short raised fibres to the red cover in Blender Cycles. The bedding colours, weave and placement are interpretations.</p>'
                    '<p>The link beside each caption opens the capture record. <a href="#start">Return to the first plate</a></p></footer></html>')
    elif folders == {'Forecastle'}:
        html.append('<footer id="notes"><strong>Production notes</strong>'
                    '<p>Seven views of the forecastle exported from the viewer and photographed in Blender Cycles. The lighting study uses a local section of the ship. Distant rigging and sails are incomplete. The colours, bronze finish and rig of the gun are interpretations.</p>'
                    '<p>Each caption links to the exposure, lens, camera, sun and device records. <a href="#start">Return to the first plate</a></p></footer></html>')
    elif folders == {'GunStudy'}:
        html.append('<footer id="notes"><strong>Production notes</strong>'
                    '<p>Eight views of a single fitted section from the WebGPU model. Blender Cycles adds bevels, surface relief, twisted yarns and fine loose ends. The sunlight changes between views. The small fittings and their finish are interpretations.</p>'
                    '<p>The link beside each caption opens the shared camera and lighting record. <a href="#start">Return to the first plate</a></p></footer></html>')
    elif folders in ({'Prints'}, {'Aftercast'}, {'BlueWatch'}):
        html.append('<footer id="notes"><strong>Production notes</strong>'
                    '<p>These views come from the WebGPU ship and ocean simulation. The sunlight and weather vary between compositions. The ship is shown with the battery ports closed. The arrangements of the rig, fittings and entrances are reconstructions.</p>'
                    '<p>The link beside each caption opens the capture record with camera transform, sun and weather settings, exposure, viewport and render buffer size. <a href="#start">Return to the first plate</a></p></footer></html>')
    else:
        html.append('<footer id="notes"><strong>Production notes</strong>'
                '<p>The exterior plates come from the live WebGPU viewer. The interiors use fitted sections of the same ship in Blender Cycles, with additional rope fibres, surface relief, aperture lighting and depth of field. Each image has a camera record linked below it.</p>'
                '<p>The ship sails with the main battery ports shut. Separate studies show the guns run out. The sailing views assume a port entry and a continuous skin to starboard. The 1805 entrances, paint, stowage and furnishing details remain uncertain. Weather and sunlight vary. All museum photographs stayed in private review. <a href="#start">Return to the first plate</a></p></footer></html>')
    out = root/filename
    with out.open('x', encoding='utf-8') as stream:
        stream.write('\n'.join(html))
    check(out)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('directory',type=Path)
    cli.add_argument('--plan',type=Path)
    cli.add_argument('--separate',action='store_true',help='Use individual photograph.py folders for highlights')
    cli.add_argument('--name',default='index.html')
    args=cli.parse_args()
    if args.plan:
        album(args.directory,json.loads(args.plan.read_text(encoding='utf-8')),args.name,args.separate)
    else:
        check(args.directory/args.name)
