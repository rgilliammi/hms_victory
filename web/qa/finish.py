"""Compare linear-light statistics on original 4K plates with selected 2019 finish cards.

The HTML links to the originals. Only scalar measurements are written to disk.
"""
import argparse
import json
from hashlib import sha256
from html import escape
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from gallery import check
from evidence import report

SAMPLES = {
    'oak_indoors': [('Hatchway/posts', 1700,1780), ('Hatchway/aisle',1480,1870),
                    ('LowerRun/grape',2970,1680)],
    'oak_outdoors': [('Scud/helm',1050,1860), ('Scud/bed',570,1855),
                     ('Scud/traverse',3510,1560)],
    'iron_indoors': [('Battery/ironwork',1930,680), ('Battery/rail',2120,835),
                     ('LowerRun/thirtytwo',1687,674)],
    'iron_outdoors': [('Forecastle/carriage',1510,489), ('Forecastle/elevate',2490,518),
                      ('Forecastle/camber',1650,375)],
}


def stats(pixels, oak):
    if pixels.shape != (512,512,3):
        raise ValueError('Use the original 512 pixel sample')
    rgb=pixels.astype(float)/255
    linear=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    luminance=linear@np.array([.2126,.7152,.0722])
    if oak:
        core=np.s_[128:384,128:384]
        y=luminance[core]
        board=y>.6*np.median(y)
        if not board.any():raise ValueError('No lit wood')
        base=np.median(linear[core][board],axis=0)@np.array([.2126,.7152,.0722])
        solid=cv2.erode(board.astype('uint8'),np.ones((9,9),'uint8')).astype(bool)
        fine=cv2.GaussianBlur(y,(0,0),1)
        broad=cv2.GaussianBlur(y,(0,0),12)
        grain=np.std((fine[solid]-broad[solid])/np.maximum(broad[solid],1e-8))
        return dict(seam_over_plank=np.percentile(y,1)/base,grain_contrast=grain,
                    sheen_p99_over_plank=np.percentile(luminance,99)/base)
    sat=(linear[...,0]-linear[...,2])/(linear.max(axis=2)+.0001)
    barrel=luminance[sat<.3]
    if len(barrel)<1000:raise ValueError('Insufficient neutral pixels')
    mid=np.median(barrel)
    return dict(iron_luma=mid,bright_edge_over_iron=np.percentile(barrel,99.5)/max(mid,.001),
                clipped=(barrel>.9).mean())


def plate(root,key,x,y,oak):
    folder,view=key.split('/')
    run=root/folder
    offline=(run/'settings.json').is_file()
    path=run/(view+('.png' if offline else '.jpg'))
    if not path.resolve().is_relative_to(root):raise ValueError(key)
    record=json.loads((run/('settings.json' if offline else 'report.json')).read_text('utf-8'))
    info=record['views'][view] if offline else next(r for r in record['results'] if r['name']==view)
    if sha256(path.read_bytes()).hexdigest()!=info['sha256']:raise ValueError('Changed plate '+key)
    with Image.open(path) as image:
        if image.size!=(3840,2160) or not (256<=x<=3584 and 256<=y<=1904):
            raise ValueError(key)
        region=np.asarray(image.convert('RGB'))[y-256:y+256,x-256:x+256]
    return path,stats(region,oak)


def tile(path,name,numbers,at=None):
    url=escape(path.as_uri())
    style=''
    if at:
        x,y=at
        style=f' style="width:750%;left:{(256-x)/5.12}%;top:{(256-y)/5.12}%"'
    values=''.join(f'<dt>{k.replace("_"," ")}</dt><dd>{v:.3f}</dd>' for k,v in numbers.items())
    return f'<figure><a href="{url}"><img loading="lazy"{style} src="{url}" alt="{escape(name)}"></a><figcaption>{escape(name)}</figcaption><dl>{values}</dl></figure>'


def write(lib,root,revised=None):
    if root.is_relative_to(lib) or root.is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError('Use the private capture directory')
    cards=lib/'finish-cards'
    records=json.loads((cards/'measurements.json').read_text('utf-8'))
    body=['''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>HMS Victory · Surface comparisons</title><style>
    body{background:#10191d;color:#f7f1e5;margin:4vw auto;width:min(91%,1370px);font:16px/1.5 system-ui}
    h1,h2{font:normal clamp(2rem,4vw,4rem) Georgia;margin:1em 0 .3em}p{max-width:76ch}
    small,figcaption,h3{color:#e8c997}section{display:grid;grid-template-columns:repeat(3,1fr);gap:2vw}
    a{display:block;position:relative;aspect-ratio:1;overflow:hidden}img{position:absolute;width:100%}
    figure{margin:0;min-width:0}figcaption{padding-top:.6em}dl{display:grid;grid-template-columns:auto auto;font-variant-numeric:tabular-nums}
    dd{text-align:right;margin:0}@media(max-width:820px){section{grid-template-columns:1fr}}</style>
    <small>PRIVATE STUDY &nbsp; / &nbsp; HMS VICTORY</small><h1>Oak and iron</h1>
    <p>Each group begins with three library samples from a single 2019 tour. Below them are 512 px squares from the 4K renders. Select a render to check its surroundings. The samples share pixel dimensions but differ in distance, light, exposure and compression.</p>
    <p>For wood, compare the darkest pixels with the board, then inspect the grain and highlights. For iron, inspect the brightness of the edges against the barrel. The neutral colour mask can include sky or fittings. A bright edge does not establish the gloss of the paint in 1805.</p>''']
    results={}
    for group,picks in SAMPLES.items():
        oak=group.startswith('oak')
        body.append('<h2>'+group.replace('_',' ').capitalize()+'</h2>')
        photos,frames=[],[]
        results[group]=[]
        for i,(key,x,y) in enumerate(picks):
            source=next(r for r in records if r['group']==group and r['n']==i)
            if not source['still'].startswith('2019_'):raise ValueError('Unexpected source')
            sample=(cards/group/f'{i:02}.jpg').resolve()
            if not sample.is_relative_to(lib):raise ValueError(sample)
            path,values=plate(root,key,x,y,oak)
            reference={k:source[k] for k in values}
            photos.append(tile(sample,'Tour · '+Path(source['still']).stem[-6:],reference))
            frames.append(tile(path,key,values,(x,y)))
            results[group].append(dict(key=key,centre=[x,y],values=values,source=source['still'],reference=reference))
        body.extend(['<h3>Tour · 2019</h3><section>',*photos,'</section><h3>Reconstruction</h3><section>',*frames,'</section>'])
        if group=='oak_outdoors' and revised:
            if Path(revised).name!=revised or (root/revised).resolve().parent!=root:
                raise ValueError('Expected a sibling run')
            before,after=report(root/'Scud'),report(root/revised)
            body.append('<h3>Revised grain · same viewpoints</h3><section>')
            for result,(_,x,y) in zip(results[group],picks):
                key=result['key'].split('/')[-1]
                a,b=before[key][1],after[key][1]
                if (a['weather']!=b['weather'] or abs(a['fov']-b['fov'])>.01 or
                        not np.allclose(a['world'],b['world'],rtol=0,atol=.001)):
                    raise ValueError('Mismatched view '+key)
                path,values=plate(root,revised+'/'+key,x,y,True)
                body.append(tile(path,key+' · exposure '+format(b['exposure'],'.2f'),values,(x,y)))
                result.update(revised=values,exposure=[a['exposure'],b['exposure']])
            body.append('</section><p>The middle sample crosses a patch of direct sun. Treat the highlight reading there as lighting evidence. The grain comparison uses the central 256 pixels, leaving out dark seams.</p>')
    with (root/'Finish.json').open('x',encoding='utf-8') as out:
        json.dump(results,out,indent=2,allow_nan=False)
    with (root/'Finish.html').open('x',encoding='utf-8') as out:
        out.write(''.join(body))
    check(root/'Finish.html')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('library',type=Path)
    parser.add_argument('root',type=Path)
    parser.add_argument('--revised')
    args=parser.parse_args()
    write(args.library.resolve(),args.root.resolve(),args.revised)
