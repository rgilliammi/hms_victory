"""Private cut-throughs of two orlop splat reconstructions and the walk grid.

Use the library's levelled, opacity-filtered records from tools/models_page.py.
No registration between scans or to the model is assumed. Only derived bin
counts and links to original photographs are written to the study.
"""
from pathlib import Path
import argparse
import gzip
import json
from html import escape

import numpy as np


def density(points, bounds, bins=180):
    # Work in independent frames, without stretching short corridors to fill a deck.
    x,y,z=points.T
    low,high=bounds
    layers=[]
    for a,b in [(-.18, .13),(.14,.75),(.75,1.43),(1.43,2.35)]:
        m=(y>=a)&(y<b)
        grid=np.histogram2d(z[m],x[m],bins=(72,bins),range=[(low[2],high[2]),(low[0],high[0])])[0]
        limit=np.percentile(grid[grid>0],98) if np.any(grid) else 1
        layers.append((np.log1p(grid)/np.log1p(limit)*255).clip(0,255).astype('u1').ravel().tolist())
    return layers


def models(lib):
    manifest=json.loads((lib/'models/list.json').read_text(encoding='utf-8'))
    for n, part in enumerate(('p1','p4'),1):
        key='orlop_'+str(n)
        info=next(x for x in manifest if x['slug']==key)
        if info['source']!='22_orlop_dense/'+part:
            raise ValueError('Unexpected source family')
        buf=np.memmap(lib/'models'/(key+'.bin'),mode='r',dtype='<f4',shape=(info['splats'],12))
        alpha=buf.view('u1')[:,15]
        # Drop transparent haze and broad stretched ellipsoids at poorly observed edges.
        valid=(alpha>=96)&(buf[:,4]+buf[:,7]+buf[:,9]<.035)
        pts=buf[valid,:3]
        track=np.array(info['path'])
        bounds=[info['lo'],info['hi']]
        print(key,len(pts),'centres from',len(buf),'records',
              'camera height p10 / p90',np.round(np.percentile(track[:,1],[10,90]),2))
        yield dict(title='2022 · '+part, bounds=bounds, path=track.tolist(),
                   layers=density(pts,bounds), total=len(buf), kept=len(pts))


def grid():
    path=Path(__file__).resolve().parents[1]/'public/ship/passages.vox'
    with gzip.open(path,'rb') as f:
        packed=np.frombuffer(f.read(),dtype='u1').reshape(-1,256,136)
    start=76
    j,k,i=np.where(np.unpackbits(packed[start:152],axis=-1,bitorder='little'))
    x=(i+.5)/16-33
    z=(k+.5)/16-8
    # Remove camber and sheer, using the deckLevel.js orlop datum.
    t=.25/3.2
    sheer=np.where(x<3,1.6*((3-x)/31)**2,.95*((x-3)/25)**2)
    floor=-1.75+sheer*(t*t*(3-2*t))+.16*(1-(z/7.5)**2)
    y=(j+start+.5)/16-6.75-floor
    points=np.column_stack([x,y,z])
    bounds=[[-32,-.2,-8],[30,2.4,8]]
    return dict(title='Viewer · passage cells',bounds=bounds,path=[],
                layers=density(points,bounds),total=len(x),kept=len(x))


def build(lib,walk,out):
    if out.resolve().is_relative_to(lib.resolve()) or out.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError('Use the private scratch directory')
    datasets=[*models(lib),grid()]
    frames=[lib/'stills'/('2022_'+f+'.jpg') for f in
            ('0h13m42s_orlop_024651','0h15m15s_orlop_027450')]
    frames.extend(walk/('walk_ORL_'+key+'.jpg') for key in ['m22_195','m22_90','14_15','20_195'])
    tiles=[]
    for path in frames:
        url=escape(path.resolve(strict=True).as_uri())
        tiles.append(f'<a href="{url}"><img src="{url}" alt="{escape(path.stem)}">{escape(path.stem)}</a>')
    page="""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Orlop · spatial review</title>
<style>body{background:#10181b;color:#e9e6dc;max-width:1200px;margin:4vw auto;padding:0 4%;font:16px/1.55 system-ui}
h1,h2{font:normal 2.5rem Georgia}h2{font-size:1.6rem}p{max-width:82ch}select{font:inherit;padding:.5em}
canvas{display:block;width:100%;image-rendering:pixelated;background:#081215}main{display:grid;grid-template-columns:1fr 1fr;gap:1em}a{color:#efbf7a;font-size:13px}img{width:100%}</style>
<h1>The orlop · horizontal sections</h1>
<p>The two 2022 reconstructions have independent axes and estimated scales. Coloured cells show the concentration of splat centres. The line traces the camera. Sparse cells can reflect occlusion or reconstruction drift. Do not infer open space from them.</p>
<p>The third view shows solid passage cells before runtime fittings. Compare spatial patterns only. These maps are neither registered nor suitable for tracing.</p>
<label>Height above the local deck <select id="layer"><option>Deck</option><option>Lower 0.14–0.75 m</option><option selected>Middle 0.75–1.43 m</option><option>Upper 1.43–2.35 m</option></select></label>
<div id="plots"></div><h2>Photographs and viewer checks</h2><main>"""+''.join(tiles)+"""</main>
<script>
const data="""+json.dumps(datasets,separators=(',',':'))+"""
const plots=document.querySelector('#plots'),layer=document.querySelector('#layer')
for (const d of data) {
  const h=document.createElement('h2'),c=document.createElement('canvas')
  h.textContent=d.title+' · '+d.kept.toLocaleString()+' samples'
  c.width=1080;c.height=432;plots.append(h,c)
  const [lo,hi]=d.bounds
  c.style.aspectRatio=(hi[0]-lo[0])/(hi[2]-lo[2])
  c.style.height='auto'
  const draw=()=>{
    const ctx=c.getContext('2d')
    ctx.clearRect(0,0,c.width,c.height)
    d.layers[layer.selectedIndex].forEach((a,i)=>{
      ctx.fillStyle='rgba(177,216,210,'+a/255+')'
      ctx.fillRect(i%180*6,Math.floor(i/180)*6,6,6)
    })
    ctx.strokeStyle='#ffb458';ctx.lineWidth=3;ctx.beginPath()
    for (const [x,y,z] of d.path)ctx.lineTo((x-lo[0])/(hi[0]-lo[0])*1080,(z-lo[2])/(hi[2]-lo[2])*432)
    ctx.stroke()
  }
  draw();layer.addEventListener('change',draw)
}
</script>"""
    with out.open('x',encoding='utf-8') as f:
        f.write(page)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    for arg in ['library','walk','out']:
        cli.add_argument(arg,type=Path)
    build(*vars(cli.parse_args()).values())
