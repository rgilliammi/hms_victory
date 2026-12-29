"""Inspect registered before and after frames from the private refit review."""
import argparse
from html import escape
from pathlib import Path

import numpy as np

from evidence import differences, report
from gallery import check


PAIRS = [
    ('MountsBefore','FittingReview','slide','The carronade',
     'Start at the deck. The stepped truck carriage gives way to a long slotted bed. Look under the near end for the small wheel that carries the gun across the deck.'),
    ('MountsBefore','FittingReview','screw','Elevation',
     'Look beneath the breech for the screw and the iron fittings on the sliding upper carriage. The exact proportions are reconstructed.'),
    ('Anchor','HoldFinal','hoist','The anchor tackle',
     'Follow the four falls down from the projecting beam. A travelling block and hook now connect them to the ring.'),
    ('control','installed','approach','A line of guns',
     'Follow the knees and the underside of the deck overhead. The framing also changes the way shadows fall across the planks.'),
    ('control','installed','breech','The mess bench',
     'Compare the support under the bench to the right of the gun. The paired trestles leave room for feet.'),
    ('control','installed','cabin','The stern cabin',
     'Look behind the table at the line of the seat, the mouldings between the windows and the side of the cabin.'),
    ('MountsBefore','FittingReview','sick','The sick berth',
     'Compare the bedding, corner lashings, stool, bowl and shoes. The arrangement of personal effects is conjectural.'),
    ('MountsBefore','FittingReview','sling','Hanging canvas',
     'Inspect the stitching and shape of the canvas along the wooden battens.'),
    ('Anchor','HoldFinal','mag','The magazine',
     'The light now comes through a protected opening. Check the separation from the casks. The exact layout of this enclosure remains uncertain.'),
    ('Scud','Scrubbed','helm','Scrubbed planking',
     'Look low and left of the wheel. This is a subtle change in the grain contrast and caulking. Use either original at full size to check the plugs.'),
    ('CounterBefore','CounterPaint','counter','The counter',
     'Compare the painted capitals and the outer face of the bars dividing the panes. Only the outside faces of the glazing bars change.'),
    ('CounterBefore','CounterPaint','taffrail','The port quarter',
     'From an oblique angle the wider spacing keeps the name legible as the surface turns away.'),
]

INTRO = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HMS Victory · Before and after</title>
<style>
body{background:#10191d;color:#f7f1e5;font:16px/1.52 system-ui;width:min(94%,1540px);margin:2em auto 6em}
h1,h2{font:normal clamp(2.1em,5vw,4.6em)/1.1 Georgia;margin:.35em 0}
h2{font-size:clamp(1.7em,3vw,3.2em)}p{max-width:76ch}a,small,span{color:#eac692}
nav,footer{display:flex;align-items:center;gap:1em;flex-wrap:wrap}footer{justify-content:space-between}
article{margin:4em 0;border-top:1px solid #485660;padding-top:1.4em}figure{margin:0}
div{position:relative;aspect-ratio:16/9;overflow:hidden;isolation:isolate;background:#162429}
img{width:104.16667%;position:absolute;left:-2.08333%;top:-2.08333%;pointer-events:none}
div b{position:absolute;inset:0;clip-path:inset(0 0 0 var(--cut,50%))}
div:after{content:'';position:absolute;top:0;bottom:0;left:var(--cut,50%);width:2px;background:#fff6da;box-shadow:0 0 6px #000}
input{width:100%;accent-color:#f0c58a;margin:0;height:35px;cursor:ew-resize}
summary{margin:.8em 0;cursor:pointer}aside{display:grid;width:min(345px,100%);grid-template-columns:repeat(6,1fr);gap:2px;text-align:center}
aside strong{font-size:12px;padding:.32em;color:white;text-shadow:1px 1px 3px black}
@media(max-width:600px){body{font-size:.9em}article{margin:2.4em 0}footer{gap:.5em}}
</style>
<small>HMS VICTORY &nbsp; / &nbsp; WEBGPU</small><h1>Before and after</h1>
<p>Drag the slider left to reveal the revised ship, or use the arrow keys. The left half starts with the earlier view. Each pair records one stage of the refit. The photographs used for decisions are in the private art sheets.</p>
<p>Camera, weather and viewport match within each pair. Exposure can vary slightly as the light changes. The comparison trims the outer two percent to hide focus borders. The links below each frame open the originals.</p>"""


def validate(old,new):
    for field in ('time','wind','dir','swell','sunOffset','cloud'):
        if old['weather'][field]!=new['weather'][field]:
            raise ValueError('Different weather on '+field)
    if abs(old['fov']-new['fov'])>.01 or not np.allclose(old['world'],new['world'],atol=.001,rtol=0):
        raise ValueError('Mismatched camera')


def write(root):
    if root.is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError('Use a private scratch parent')
    data={name:report(root/name) for name in {key for row in PAIRS for key in row[:2]}}
    html=[INTRO,'<nav>']
    for i,(_,_,_,title,_) in enumerate(PAIRS):
        html.append(f'<a href="#v{i}">{escape(title)}</a>')
    html.append('</nav>')
    for i,(a,b,key,title,note) in enumerate(PAIRS):
        before,old=data[a][key]
        after,new=data[b][key]
        validate(old,new)
        src,dst=[escape(p.relative_to(root).as_posix()) for p in (before,after)]
        cells=differences(before,after)
        peak=max(.01,cells[0]['rgb_delta'])
        grid=''.join(f'<strong style="background:rgba(205,139,65,{.1+.88*v["rgb_delta"]/peak:.2f})" '
                     f'title="{v["rgb_delta"]:.2f}">{v["cell"]}</strong>'
                     for v in sorted(cells,key=lambda item:item['cell'][::-1]))
        html.append(f'''<article id="v{i}"><small>{i+1:02} &nbsp; / &nbsp; {len(PAIRS)}</small>
        <h2>{escape(title)}</h2><p>{escape(note)}</p>
        <figure><div><img loading="lazy" src="{src}" alt="Earlier {escape(title)}">
        <b><img loading="lazy" src="{dst}" alt="Revised {escape(title)}"></b></div>
        <input type="range" aria-label="Earlier view percentage for {escape(title)}" value="50"
          oninput="this.previousElementSibling.style.setProperty('--cut',this.value+'%')">
        <footer><a href="{src}">Earlier</a><small>{escape(key)} · {old['fov']:.1f}°</small>
        <a href="{dst}">Revised</a></footer></figure>
        <details><summary>Where the images differ</summary><aside>{grid}</aside>
        <p>Brighter cells indicate more change within this pair. The largest mean channel difference is {peak:.2f} / 255.
        The grid measures change only. Exposure went from {old['exposure']:.3f} to {new['exposure']:.3f}.</p>
        <a href="{a}/report.json">Earlier record</a> · <a href="{b}/report.json">Revised record</a>
        </details></article>''')
    file=root/'Changes.html'
    with file.open('x',encoding='utf-8') as stream:
        stream.write('\n'.join(html)+'</html>')
    check(file)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    write(parser.parse_args().root.resolve())
