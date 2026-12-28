"""Revisit sightlines from registered 2019 and 2022 gun-deck sequences."""
import argparse
from collections import defaultdict
from html import escape
import json
import math
from pathlib import Path
import re
import struct

import numpy as np
from evidence import classify, report, differences


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def track(folder):
    # Read only poses. Skip all 2D observations in the sparse model.
    cameras = (folder/'cameras.bin').read_bytes()
    count, ident, model, w, h, fx, fy, cx, cy = struct.unpack_from('<QiiQQ4d', cameras)
    if (count, model, w, h) != (1, 5, 1920, 1080) or abs(cy-h/2)>20 or abs(cx-w/2)>20:
        raise ValueError('Check lens model before replay')
    # Use a rectilinear approximation with the same central angular scale.
    fov = math.degrees(2*math.atan(h/(2*fy)))
    poses = {}
    with (folder/'images.bin').open('rb') as stream:
        n, = struct.unpack('<Q',stream.read(8))
        for _ in range(n):
            _,a,b,c,d,x,y,z,camera=struct.unpack('<i7di',stream.read(64))
            if camera!=ident: raise ValueError('Unexpected intrinsics')
            name=bytearray()
            while True:
                char=stream.read(1)
                if not char or len(name)>512:raise ValueError('Bad sparse image record')
                if char==bytes(1):break
                name.extend(char)
            length,=struct.unpack('<Q',stream.read(8))
            stream.seek(24*length,1)
            rotation=np.array([[1-2*(c*c+d*d),2*(b*c-a*d),2*(b*d+a*c)],
                               [2*(b*c+a*d),1-2*(b*b+d*d),2*(c*d-a*b)],
                               [2*(b*d-a*c),2*(c*d+a*b),1-2*(b*b+c*c)]])
            if not np.allclose(rotation@rotation.T,np.eye(3),atol=.00001):
                raise ValueError('Not a camera rotation')
            poses[name.decode()]=(-rotation.T@[x,y,z],rotation[2],rotation[0])
    return poses,fov


def project(point, fit):
    x,z,y=point
    yaw=math.radians(fit['yaw_deg'])
    co,si=math.cos(yaw),math.sin(yaw)
    return np.array([co*x+si*z,y,si*x-co*z])


def elevation(x,z,deck):
    t=max(0,min(1,(deck+2)/3.2))
    sheer=1.6*((3-x)/31)**2 if x<3 else .95*((x-3)/25)**2
    return deck+t*t*(3-2*t)*sheer+.16*(1-(z/7.5)**2)


def candidates(lib):
    levels=read(Path(__file__).resolve().parents[1]/'public/ship/ship.json')['decks']
    for deck,code in [('middle','MGD'),('lower','LGD'),('upper','UGD')]:
        shell=read(lib/'shell'/(deck+'_gun_deck.json'))
        if not shell['placed_on_ship']:raise ValueError('Unplaced section')
        for section,fit in shell['sections'].items():
            if not re.fullmatch(r'(19|22)_[a-z_]+_p[0-9]+',section):continue
            obj=read(lib/'objects'/(section+'.json'))
            model=section.rsplit('_p',1)[0]
            if obj['info']['model']!=model:raise ValueError(section)
            poses,fov=track(lib/'recon'/model/'sparse/0')
            local=obj['to_model']
            m=np.array(local['M'])
            frames=defaultdict(list)
            for item in obj['objects']:
                for photo,score,box,p in item['views']:
                    if not photo.startswith('20'+section[:2]+'_') or Path(photo).name!=photo:continue
                    frames[photo].append((item['label'],score,box,p))
            pool=[]
            for photo,labels in frames.items():
                frame=photo[:4]+'_'+photo.split('_')[-1]
                if frame not in poses:continue
                origin,forward,right=poses[frame]
                xyz=m@(origin-local['c'])*local['scale']
                # Reject a wrong submodel, time discontinuity or coordinate convention.
                if np.linalg.norm(xyz-labels[0][3])>.025:raise ValueError(photo)
                x,y,z=project(xyz,fit)*fit['scale']
                x+=fit['t'][0]
                z+=fit['t'][1]
                direction=project(m@forward,fit)
                roll=math.degrees(math.asin(np.clip((m@right)[2],-1,1)))
                if abs(z)>5.45 or abs(x)>23 or not .95<y<1.86 or abs(roll)>11 or abs(direction[1])>.65:continue
                pose=[x,y+elevation(x,z,levels[code]),z,math.atan2(-direction[2],direction[0]),math.asin(direction[1])]
                visible=sorted(set(label for label,*_ in labels if not classify(label).startswith('Exclude')))
                if not visible:continue
                excluded=sorted(set(label for label,*_ in labels)-set(visible))
                score=len(visible)-.75*len(excluded)-abs(roll)/12
                key='ref'+section+'_'+frame[5:-4]
                pool.append(dict(key=key,section=section,photo=photo,fit=fit['fit'],pose=pose,
                                 fov=fov,roll=round(roll,2),labels=visible,excluded=excluded,score=score))
            # Avoid adjacent copies of the same view even when the walk doubles back.
            chosen=[]
            for row in sorted(pool,key=lambda x:-x['score']):
                if any(math.dist(old['pose'][:3],row['pose'][:3])<2 for old in chosen):continue
                if not (lib/'stills'/row['photo']).is_file():raise FileNotFoundError(row['photo'])
                chosen.append(row)
                if len(chosen)==4:break
            print(section,len(pool),'eligible,',len(chosen),'selected')
            yield from chosen


def comparison(before,current):
    a,old=before
    b,new=current
    if old['weather']!=new['weather'] or abs(old['fov']-new['fov'])>.01 or math.dist(old['pose'],new['pose'])>.001:
        raise ValueError('Comparison requires matched pose, lens and weather')
    cells=differences(a,b)
    peak=max(.01,cells[0]['rgb_delta'])
    tiles=[]
    for cell in sorted(cells,key=lambda c:c['cell'][::-1]):
        key=cell['cell']
        value=cell['rgb_delta']
        tiles.append(f'<span style="background:rgba(241,179,101,{.12+.85*value/peak:.2f})" title="{key} · {value}">{key}</span>')
    return f'''<footer>
    <input type="checkbox" id="toggle-{escape(new['name'])}">
    <label for="toggle-{escape(new['name'])}">Show earlier viewer capture</label>
    <a href="{escape(a.as_uri())}">Open earlier image</a>
    <p>Largest changes · {", ".join(c['cell'] for c in cells[:3])} · peak mean RGB difference {peak:.2f} / 255 · exposure {old['exposure']:.2f} → {new['exposure']:.2f}</p>
    <aside>{''.join(tiles)}</aside></footer>'''


def calibration(lib,row):
    section=row['section']
    if not re.fullmatch(r'(19|22)_[a-z_]+_p\d+',section):
        raise ValueError('Unapproved section')
    model=section.rsplit('_p',1)[0]
    camera=(lib/'recon'/model/'sparse/0/cameras.bin').resolve()
    if not camera.is_relative_to(lib):raise ValueError('Unexpected lens path')
    n,_,kind,w,h,fx,fy,cx,cy,*k=struct.unpack('<QiiQQ8d',camera.read_bytes())
    if (n,kind,w,h)!=(1,5,1920,1080):raise ValueError('Expected OPENCV_FISHEYE')
    if abs(math.degrees(2*math.atan(h/(2*fy)))-row['fov'])>.01:
        raise ValueError('Lens and capture differ')
    # The recorded angle is the elevation of the camera right vector.
    # Its vertical component at pitch p is sin(roll) * cos(p).
    source_pose = row.get('rawPose',row['pose'])
    roll=math.asin(math.sin(math.radians(row['roll']))/math.cos(source_pose[4]))
    return [fx,fy,cx,cy,*k,roll]


def page(lib,rows,run,baseline=None,correct=False):
    images=report(run)
    earlier=report(baseline) if baseline else {}
    html=['''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Victory · Reconstructed sightlines</title><style>
body{background:#111a1b;color:#f5e9da;margin:4vw;font:16px/1.55 system-ui}h1,h2{font:normal 2.2rem Georgia}
section{margin-top:3em;border-top:1px solid #455354}div{display:grid;grid-template-columns:1fr 1fr;gap:1em}
img{display:block;width:100%}p{max-width:80ch}a,small{color:#e7bb80}a{overflow-wrap:anywhere}
footer{margin-top:1em}label{cursor:pointer;margin-right:1.5em}
aside{display:grid;grid-template-columns:repeat(6,1fr);width:min(100%,360px);gap:2px}
span{text-align:center;font:12px/2 system-ui;color:#fff;text-shadow:0 1px 3px black}
.previous,section:has(:checked) .current{display:none}
section:has(:checked) .previous{display:block}
@media(max-width:800px){div{grid-template-columns:1fr}}
</style><h1>Victory · Reconstructed sightlines</h1>
<p>The museum tour is on the left and the viewer is on the right. Compare the fixed structural landmarks first. The estimated camera position can miss by several metres. The real lens curves at the edges. The viewer keeps the horizon level and matches magnification near the centre.</p>
<p>Guns helped establish the deck fits, so these views cannot independently verify gun positions. Labels are tentative. Check the picture before deciding that anything is missing. Empty views and obstructions are retained to expose poor registration.</p>''']
    if baseline:
        html.append('<p>Use the checkbox below a pair to switch the viewer image between two stages of the refit. The grid shows where those two renders changed most. A1 is top left. Brightness is relative to each pair. Exposure, materials and geometry can all affect it. The museum image is excluded from this measurement.</p>')
    if correct:
        html.append('''<style>canvas{width:100%;display:block}button{cursor:pointer;background:#ebcc93;color:#171817;padding:.55em 1em;border:0;font:inherit}
        .rectified>img{display:none}button:disabled{opacity:.45}output{margin-left:.75em}</style>
        <p>Use the lens control to level a tour view and match the viewer’s perspective. Dark margins indicate rays outside the photograph. This changes the projection only. It cannot correct camera position, occlusion or a poor deck fit. Select the photograph for the untouched original.</p>''')
    if any('rawPose' in row for row in rows):
        count = sum('rawPose' in row for row in rows)
        marks = sum(row.get('alignment') == 'landmarks' for row in rows)
        html.append(f'<p>Overlapping frames helped refine {count} positions. Of these, {marks} use measured landmarks. The other views keep the original estimates. Adjustments preserve lens and time of day. Use the original camera set to compare the two builds from the exact same position.</p>')
    for number,row in enumerate(rows,1):
        viewer,record=images[row['key']]
        if math.dist(row['pose'],record['pose'])>.001 or abs(row['fov']-record['fov'])>.01:
            raise ValueError('Viewer lens changed')
        photo=(lib/'stills'/row['photo']).resolve()
        if not photo.is_relative_to(lib/'stills') or not re.match('^(2019|2022)_',photo.name):
            raise ValueError('Unexpected source')
        html.append(f'<section id="view{number}"><h2>{number:02} · '+escape(row['section'].replace('_',' '))+'</h2>')
        if 'rawPose' in row:
            travel = math.dist(row['pose'][:3],row['rawPose'][:3])
            reason = 'Measured landmarks' if row['alignment']=='landmarks' else 'Neighbouring frames'
            html.append(f'<p>{reason} · camera moved {travel:.2f} m from the estimated tour track</p>')
        if correct:
            lens=json.dumps(calibration(lib,row),allow_nan=False)
            html.append(f'<p><button type="button" data-lens="{lens}" aria-pressed="false">Match lens</button><output>Original tour view</output></p>')
        html.append('<div>')
        files=[('source',photo),('current',viewer)]
        if baseline:files.append(('previous',earlier[row['key']][0]))
        for kind,path in files:
            url=escape(path.as_uri())
            html.append(f'<a class="{kind}" href="{url}"><img src="{url}" loading="lazy" alt="{escape(path.stem)}">{kind.title()} · {escape(path.name)}</a>')
        x,y,z=row['pose'][:3]
        html.append(f'</div><p>Eye ({x:.2f}, {y:.2f}, {z:.2f}) m · approximate vertical field {row["fov"]:.1f}° · source roll {row["roll"]}°</p>')
        html.append('<p>Inspect '+escape(', '.join(row['labels']).replace('_',' '))+'</p>')
        if row['excluded']:html.append('<small>Excluded from the refit · '+escape(', '.join(row['excluded']))+'</small>')
        if baseline:html.append(comparison(earlier[row['key']],images[row['key']]))
        html.append('</section>')
    if correct:
        script=Path(__file__).with_name('lens.mjs').read_text(encoding='utf-8')
        html.append('<script>'+script+'</script>')
    with (run/('lens.html' if correct else 'index.html')).open('x',encoding='utf-8') as out:out.write(''.join(html))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('library',type=Path)
    parser.add_argument('manifest',type=Path)
    parser.add_argument('--rendered',type=Path)
    parser.add_argument('--baseline',type=Path)
    parser.add_argument('--match-lens',action='store_true')
    args=parser.parse_args()
    lib=args.library.resolve()
    for name in [args.manifest,args.rendered]:
        if name and (name.resolve().is_relative_to(lib) or name.resolve().is_relative_to(Path(__file__).resolve().parents[2])):
            parser.error('Use a private scratch parent')
    if args.rendered:page(lib,read(args.manifest),args.rendered.resolve(),args.baseline.resolve() if args.baseline else None,args.match_lens)
    else:
        rows=list(candidates(lib))
        if not rows:raise ValueError('No usable tracks')
        with args.manifest.open('x',encoding='utf-8') as output:json.dump(rows,output,indent=2)
