"""Local study sheets. Link to private evidence in place. Never put output in Git."""
import argparse
from html import escape
from pathlib import Path
from hashlib import sha256
import json
import math
import numpy as np
from PIL import Image, ImageChops, ImageStat

# A finding is an editorial decision, not a classification inferred from the image.
# State the scope of the evidence and the condition that would invalidate a change.
BRIEFS = [
    ('The battery', '19_middle_gun_deck_a_p0', '001750 072636 084298', 'approach along opposite battery',
     'cream_paint worn_deck_oak', 'grating pillar_post', [
         ('Structure', 'Build', 'Flat overhead and small brackets. Follow the swept knee profiles and exposed ledges. Preserve openings and check the gear throughout recoil.'),
         ('Finish', 'Interpret', 'Paint obscures the timber. Pale yellow oil paint is plausible. The precise 1805 hue is unresolved. Sanded planks should read lighter and drier than varnish.'),
         ('Light', 'Build', 'Open ports should model nearby cheeks and beam ends. Compare opposite sunlight and check that closing the ports removes the return.'),
         ('Fittings', 'Defer', 'Gratings, shot rails and hatch pillars require the actual opening and ladder swing. Do not cover a walkable route.'),
     ]),
    ('The gun and its tackle', '19_middle_gun_deck_waist_p0', '072636 075560 094066', 'port breech approach',
     'painted_iron carriage_paint rope_close', 'gun gun_carriage gun_tackle truck_wheel', [
         ('Iron', 'Interpret', 'Routine blacking is supported. Compare the barrel silhouette, trunnions and broad highlights. Museum gloss is not a measured wartime finish.'),
         ('Tackle', 'Build', 'Check each loaded line for attachment, compression, cast shadow and actual contact. Check the wheels at deck height.'),
         ('Powder horn', 'Defer', 'No firm support for keeping horns beside the guns outside action.'),
     ]),
    ('The great cabin', '19_great_cabin_p4', '012186 052890 053912', 'cabin floorlight joinery dining',
     'carpet varnished_wood', 'window_or_port cabinet_drawers', [
         ('Architecture', 'Interpret', 'Stern lights sit in a continuous architectural surround. Compare moulding depth and panelled piers. Restored profiles and paint do not establish exact 1805 dimensions or colours.'),
         ('Openings', 'Defer', 'A museum sash cannot span an occupied gun port. Check gun state, exterior fit and view through each light.'),
         ('Light', 'Build', 'Check directional light at the table and reflected window bars in the floorcloth. Inspect chair legs for contact.'),
     ]),
    ('Lower deck', '19_lower_gun_deck_b_p0', '091126 094066 056963 095350', 'lgd cable garland tier ladder',
     'worn_deck_oak cream_paint', 'bucket shot_rack', [
         ('Timber', 'Build', 'The inner hull needs structural depth. Keep heavier lower-deck oak distinct from paler upper planking.'),
         ('Ship state', 'Defer', 'Daytime hammocks belong in the nettings. A meal setting and a battery cleared for action require separate configurations.'),
         ('Cable', 'Build', 'Check the lead over the hatch lip, canvas chafe guard and run into the tier. The messenger and the heavy anchor cable have different jobs.'),
     ]),
]
SUPPLEMENT = [
    ('Upper gun deck','19_upper_gun_deck_a_p0','045842 014006 050014','hatch pillars',
     'cream_paint worn_deck_oak','pillar_post shot_rack',[
        ('Supports','Build','Both tours show turned shafts with squared feet and shoulders beside the hatch. Fit them beneath the beams clear of the ladder run.'),
        ('Coating','Interpret','Black and pale posts appear in different sources. Use a consistent pale finish without inferring the 1805 paint from a restoration.'),
        ('Visitor gear','Exclude','Do not install modern signs, emergency lights or crowd barriers.')]),
    ('At the wheel','19_quarterdeck_wheel_p0','005636 014378 005832','helm',
     'rope_close varnished_wood','wheel bucket',[
        ('Drum','Build','Replace separate wooden rings with a continuous steering rope bearing on the drum. Confirm both leads meet the deck.'),
        ('Fascia','Interpret','Give the wheel shelter and model the panel returns within the existing passage limits. Check rotating clearance and both routes aft.')]),
    ('Poop rail','19_quarterdeck_poop_a_p2','015888 004909','poop',
     'rope_close','pulley_block',[
        ('Ropework','Build','Hang the headrope from the eyes, seize its ends and vary the droop of the falls.'),
        ('Safety mesh','Exclude','The modern visitor barrier is not evidence of the rig in 1805.')]),
    ('Orlop','19_orlop_a_p0','024651 027450','spare door press tools coils',
     'cream_paint rope_close','door',[
        ('Side lining','Build','Follow the rake of the hull. Anchor the iron crooks below the shelf. Check that no strip exposes the underlying sheet.'),
        ('Workshop','Interpret','Use the photographed tool types in the existing bay. The museum arrangement and modern drawer contents cannot establish exact stowage.'),
        ('Scale','Defer','The two 2022 dense reconstructions have independent frames. Large camera-height drift in the second makes direct measurements unreliable.')]),
]
BOW = [
    ('The bow','19_dry_dock_dockside_p0','000339 042603','hawse headwork cathead chains channels',
     '', '', [
        ('Anchor support','Interpret','Two dark panels and a hoop on the projecting beam. Keep the wooden anchor stock separate. The surviving paint and cap carving are uncertain guides to their 1805 appearance.'),
        ('Chainplates','Build','Trace the flat links down to the hull. Their eyes must meet. Keep the guns clear of the deadeyes.'),
        ('Placement','Defer','The dockside track has no reliable metric fit. Check both bows and the falls against the exported beam ends before moving the anchor.'),
        ('Dock equipment','Exclude','Do not transfer cradles, ramps, modern ties, signs or the covered access path to the sailing ship.')]),
]
HOLD = [
    ('Anchor tackle','19_dry_dock_dockside_p0','042603 000339','hoist anchor eagle lion',
     '', '', [
        ('Load path','Build','The falls stop clear of the anchor. Fit a travelling block and hook. Follow the cable through the hawse and check for daylight between the hook and the ring.'),
        ('Evidence','Defer','The museum view shows the beam without the service anchor attached. Interpret the lower block from the four existing falls, not a modern dockside tie.')]),
    ('Hold and magazine','19_hold_p0','033840 137378 147252 028976','hold mag grilles storage',
     '', '', [
        ('Light room','Interpret','Separate the light from the store behind grilles. The position above the existing doorway is conjectural. The fitted design keeps the ladder clear.'),
        ('Stowage','Build','Add uprights and shelf supports clear of the chocked casks. Retain the copper cladding and inspect the lap joints under raking light.'),
        ('Filling room','Defer','The cartridge racks and trough in the restored filling room do not justify replacing the barrel store. Revisit with a period plan.'),
        ('Ballast','Interpret','Reduce the scale and brightness of the gravel. The dark video is unsuitable for sampling absolute colour.')]),
]
FITTINGS = [
    ('Forecastle slide','19_forecastle_p0','023906 008871','slide bed screw rollers',
     'painted_iron rope_close','gun',[
        ('Mount','Build','Replace the stepped carriage with a low sliding bed. The long slot, rear screw and separate moving rider should read from both sides. Check the wheel contact with deck camber and the fixed bed throughout recoil.'),
        ('Paint','Interpret','Use the photographs for paint coverage and edge relief. Neither the pink reconstruction nor the surrounding tarred surfaces establish the precise service colours.'),
        ('Museum','Exclude','Do not bring visitors, modern railings or dock structures aboard.')]),
    ('Sick berths and slung cots','19_sick_berth_p0','034370 010020','bunk sick clew sling bedside',
     'rope_close','hammock_cot',[
        ('Hanging canvas','Build','The suspension enters a wrapped crossbar. Check all corner ties, the recess below the canvas edge and the line up to the clew.'),
        ('Bedding','Interpret','Blankets and hair mattresses are supported by naval practice. The location of the cots and colours of individual covers are uncertain.'),
        ('Labels','Exclude','Ignore visitor lighting, signs and identification tags sewn onto displayed textiles.')]),
    ('Galley and forward capstan','19_middle_gun_deck_a_p0','081984 019411 001466 001562','range kettle drum whelps',
     'painted_iron','capstan',[
        ('Stove','Build','The vessel sits in a tray above the coals. Compare ladle bowls, spit drive, chain return, side taps and staved tubs against the same working footprint. The spatial plan is for the deck, not a measured survey of this hearth.'),
        ('Drum','Interpret','Follow the broad pale head and eight whelps. Recess all twelve sockets and test with bars shipped and stowed. Paint and exact carpentry are uncertain.'),
        ('Exhibition','Exclude','Do not import modern flooring, extinguisher, exit sign or visitor route ropes.')]),
    ('The workshop bench','19_orlop_a_p0','027450 024651','tools door',
     'cream_paint','door',[
        ('Tools','Interpret','Match the silhouette of suspended augers and ladles, the height of the bench and the scale of drawers. The reduced chest and four chisels are an interpretation.'),
        ('Cockpit','Build','Check the table against the mast partner, the seat of loose mugs, the movable book and the position of the candelabrum relative to its light.')]),
    ('Stowage at the guns','19_middle_gun_deck_waist_p0','072636 084298','stowed cargo',
     'rope_close worn_deck_oak','gun',[
        ('Working space','Build','The old aft cask overlapped the upper deck gun when drawn in. Preserve the working room and verify both recoil extremes.'),
        ('Stowage','Interpret','Chocks and lashings follow period practice. The photos establish clearances and surface cues only. They do not establish these particular piles of stores.')]),
]
REJECT = {'exit_sign','fire_extinguisher','visitor','person','tourist','safety_sign','barrier'}
REVIEW = {'lantern','hammock_cot','powder_horn','cartridge_case','table','stairs_ladder','window_or_port'}
CHECKED = {
    '2019_0h00m37s_middle_gun_deck_001132.jpg':
        'The visible lattice is a vertical guard by a route, with visitor signs. No basis for a new opening.',
    '2019_0h47m10s_middle_gun_deck_084838.jpg':
        'The foreground shows a carriage, tackle and plank seams. No clear outboard grating.',
    '2019_0h51m48s_lower_gun_deck_093172.jpg':
        'Worn planking, ropes and a modern yellow barrier. No support for a hatch at the reported location.',
    '2022_0h05m26s_sick_berth_009781.jpg':
        'A handrail and threshold do not prove a through-deck companionway. Defer to a period plan.',
}

def eligible(row):
    return (row.get('family') and not row.get('held_out') and not row.get('not_evidence') and
            '2017' not in row['family'] and '2017_' not in row['path'] and
            row['kind'] in {'video still','surface patch','object crop'} and not row.get('mixed'))

def classify(label):
    if label in REJECT:
        return 'Exclude modern equipment'
    if label in REVIEW:
        return 'Check period and ship state'
    return 'Inspect visually before use'

def load(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def confirmed(path):
    if not path.is_file() or not path.stat().st_size:
        raise FileNotFoundError(path)
    return path.resolve()

def report(folder):
    rows = {}
    for row in load(folder/'report.json')['results']:
        path = confirmed(folder/(row['name']+'.jpg'))
        if sha256(path.read_bytes()).hexdigest()!=row['sha256']:
            raise ValueError(f'Image changed since capture: {path}')
        rows[row['name']] = (path,row)
    return rows


def differences(a, b):
    """Report image changes by region. Magnitude says nothing about artistic merit."""
    with Image.open(a) as left, Image.open(b) as right:
        if left.size != right.size:
            raise ValueError('Viewport mismatch')
        w,h=left.size
        # Ignore the outer two percent where the browser may draw a focus ring.
        delta=ImageChops.difference(left.convert('RGB'),right.convert('RGB'))
        regions=[]
        for y in range(4):
            for x in range(6):
                box=tuple(round(length*(.02+.96*index/div)) for length,index,div in
                          [(w,x,6),(h,y,4),(w,x+1,6),(h,y+1,4)])
                change=sum(ImageStat.Stat(delta.crop(box)).mean)/3
                regions.append(dict(cell='ABCDEF'[x]+str(y+1), rgb_delta=round(change,2)))
        return sorted(regions,key=lambda r:-r['rgb_delta'])


# Hand-inspected rectangles in the standard default-lens cameras and
# corresponding reference patches. Avoid the ring bolt, rope and highlights.
# The regions do not have matched optics, so these are review cues only.
SAMPLES = [
    ('Middle deck · fore and aft seams', 'approach', (.64,.61,.836,.76),
     '2019_0h00m58s_middle_gun_deck_001750.jpg', (.71,.78,.94,.97),
     'Compare longitudinal seams under indirect light. Leave out the temporary queue barrier.'),
    ('Middle deck · passage', 'approach', (.64,.61,.836,.76),
     '2019_0h40m23s_middle_gun_deck_072636.jpg', (.101,.45,.268,.563),
     'Check board width and relative darkness. Oblique camera angles change the apparent pitch.'),
    ('Middle deck · inboard walkway', 'approach', (.64,.61,.836,.76),
     '2019_0h46m52s_middle_gun_deck_084298.jpg', (.146,.57,.225,.93),
     'Compare the darker seams and small timber plugs. All three observations come from one tour.'),
    ('Deck', 'approach', (.64,.61,.836,.76),
     '25_2019_0h38m48s_upper_gun_deck_069780.jpg', (0,0,1,1),
     'Check seam shadows and plug contrast. The sampled decks differ. Do not copy splits and holes from conserved timber.'),
    ('Gun blacking', 'cheek', (.526,.31,.623,.462),
     '00_2019_0h16m14s_poop_029218.jpg', (.12,.32,.9,.89),
     'Judge mottling away from the highlights. Do not force the photographed gloss onto a working gun.'),
    ('Carriage', 'cheek', (.318,.535,.419,.591),
     '01_2019_0h10m11s_quarterdeck_018322.jpg', (.414,.077,.709,.19),
     'Inspect how well paint hides grain. The colour of modern restoration paint is not a target.'),
]


def texture_stats(image, rect):
    with Image.open(image) as frame:
        w,h=frame.size
        x,y,right,bottom=[round(c*d) for c,d in zip(rect,(w,h,w,h))]
        pixels=np.asarray(frame.convert('RGB'),dtype=np.float32)[y:bottom,x:right]/255
    if min(pixels.shape[:2])<6:
        raise ValueError('Sample too small')
    level=pixels @ np.array([.2126,.7152,.0722])
    p10,p50,p90=np.percentile(level,[10,50,90])
    # The 10th-to-90th percentile spread is less sensitive to isolated glints.
    spread=(p90-p10)/(p90+p10+.01)
    contrast=np.abs(np.diff(level,axis=0)[:,:-1])+np.abs(np.diff(level,axis=1)[:-1,:])
    return dict(median=round(float(p50)*255,1), spread=round(float(spread),3),
                local=round(float(np.median(contrast))*255,2),rect=rect,dimensions=[right-x,bottom-y])


def sample_surfaces(rows,lib,installed):
    output=[]
    for name,view,box,file,patch,action in SAMPLES:
        if view not in installed:continue
        if abs(installed[view][1]['fov']-65)>.02:
            raise ValueError('Surface sampling requires the 65 degree review lens')
        hits=[r for r in rows if r['kind'] in ('surface patch','video still') and Path(r['path']).name==file]
        if len(hits)!=1:raise ValueError(file)
        source=confirmed(lib/hits[0]['path'])
        if not source.is_relative_to(lib):raise ValueError(source)
        rendered=installed[view][0]
        a,b=texture_stats(source,patch),texture_stats(rendered,box)
        flag='greater' if b['spread']>a['spread']+.035 else 'lower' if b['spread']<a['spread']-.035 else 'similar'
        output.append(dict(name=name,view=view,source=hits[0]['path'],sample=a,viewer=b,spread=flag,action=action))
    return output


def compare_deck(ship, deck, code):
    """Create review leads in ship metres. Never count detections as items aboard."""
    if not deck['placed_on_ship']:
        raise ValueError('Unregistered deck')
    guns=[(g['m'][12],g['m'][14]) for g in ship['guns'] if g['n'].startswith(code+'_')]
    leads=[]
    for item in deck['items']:
        if not item['tours'] or not set(item['tours']) <= {'2019','2022'}:
            continue
        if (any(not s.startswith(('19_','22_')) for s in item['sections'])
                or not item['best_still'].startswith(('2019_','2022_'))):
            continue
        label=item['label']
        x,_,z=item['centre']
        row=dict(deck=code,id=item['id'],sources=sorted(set(item['tours'])),
                 position=item['centre'],evidence=item['best_still'],review=classify(label))
        if item['museum'] or label in REJECT:
            row['review']='Exclude modern equipment'
        elif item['certainty']=='low':
            row['review']='Defer single sighting'
        elif label in {'gun','gun_carriage'}:
            # Registration already used gun stations. Never score position error here.
            row['review']='Check silhouette only' if any(
                (gz>0)==(z>0) and abs(gx-x)<1.5 for gx,gz in guns
            ) else 'Inspect possible unmatched station'
        elif label in {'capstan','stairs_ladder','grating'}:
            distances=({key:math.hypot(x-cx,z) for key,cx in ship['capstans'].items()}
                       if label=='capstan' else
                       {key:math.hypot(max(0,lo-x,x-hi),max(0,abs(z)-half))
                        for key,(lo,hi,half) in ship['hatches'].items()})
            row['near']=min(distances,key=distances.get)
            row['distance_m']=round(min(distances.values()),2)
            row['review']=('Check label, placement and period drawing' if row['distance_m']>1.5
                           else 'Within registration tolerance')
            if row['distance_m']>1.5 and row['evidence'] in CHECKED:
                row['disposition']=CHECKED[row['evidence']]
        leads.append(row)
    return leads

BELFRY = ('Ship’s bell','19_forecastle_p2','026782 022546 013238','belfry clapper bronze',
          '', '', [
              ('Identity','Exclude','The Dockyard identifies the displayed bell as a transfer from HMS Africa. Do not copy its inscription, date or dimensions.'),
              ('Detection','Reject','022546 shows a block. 013238 shows a bucket. Neither is a second bell sighting.'),
              ('Finish','Interpret','Use 026782 for the contrast between the lip and the weathered surface. Check the fitted clapper and pull in the running viewer. The export alone omits the working assembly.')])


def build(lib, before, after, studio, out, installed=None, bow=None, hold=None, fittings=None, belfry=None):
    lib, before, after, studio, out = [p.resolve() for p in (lib,before,after,studio,out)]
    if out.is_relative_to(Path(__file__).resolve().parents[2]) or out.is_relative_to(lib):
        raise ValueError('Use a fresh private folder outside Git and the library')
    rows = [r for r in map(json.loads,(lib/'sources.jsonl').read_text(encoding='utf-8').splitlines()) if eligible(r)]
    originals, candidates = report(before), report(after)
    fitted = report(installed.resolve()) if installed else {}
    links = set()
    def uri(path):
        path=confirmed(path)
        links.add(path)
        return escape(path.as_uri())
    def tile(path, caption):
        link=uri(path)
        return f'<figure><a href="{link}"><img loading="lazy" src="{link}" alt="{escape(caption)}"></a><figcaption>{escape(caption)}</figcaption></figure>'
    sheets=[]
    body=['''<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Victory · Private study</title>
<style>body{background:#161b1c;color:#eee9df;margin:4vw;font:16px/1.5 system-ui}h1,h2{font:normal clamp(32px,4vw,68px) Georgia;margin:.5em 0}h3,a,b{color:#e7bf80}section{border-top:1px solid #675d4a;margin:4em 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:12px}figure{margin:0}img{width:100%;max-height:68vh;object-fit:contain;background:#101313}figcaption{color:#bebbb3;font-size:13px}p{max-width:85ch}summary{cursor:pointer;padding:1em 0}small{letter-spacing:.18em}li{margin:.6em 0}</style>
<small>PRIVATE STUDY &nbsp; / &nbsp; OCTOBER 1805</small><h1>Victory · Art direction</h1>
<p>Compare each pair at full size. Record a preference or neither, the first visible giveaway, its location and a repair. Judge history, art and clearance independently. No weighted score can override an unconvincing picture.</p>''',
          f'<a href="{uri(lib/"1805.html")}">Period research</a> · <a href="{uri(lib/"gap-check/verified.md")}">Checked observations</a>']
    jobs = [(brief, originals, candidates, fitted) for brief in BRIEFS+(SUPPLEMENT if installed else [])]
    if belfry:
        jobs.append((BELFRY, {}, {}, report(belfry.resolve())))
    for folders, briefs in [(bow,BOW),(hold,HOLD),(fittings,FITTINGS)]:
        if folders:
            left,right=[report(folder.resolve()) for folder in folders]
            jobs.extend((brief,left,right,right) for brief in briefs)
    for (title,piece,ids,views,surfaces,labels,decisions),originals,candidates,extra_views in jobs:
        ref=[]
        for suffix in ids.split():
            hits=[r for r in rows if r['kind']=='video still' and r['path'].endswith('_'+suffix+'.jpg')]
            if len(hits)!=1: raise ValueError(suffix)
            ref+=hits
        for key in (surfaces+' '+labels).split():
            pool=[r for r in rows if key in (r.get('surface'),r.get('label'))]
            pool.sort(key=lambda r:(r['place']==ref[0]['place'],bool(r.get('whole')),r.get('score') or 0),reverse=True)
            if pool:ref.append(pool[0])
        obj=load(lib/'objects'/(piece+'.json'))
        if not piece.startswith(('19_','22_')): raise ValueError('Unapproved source')
        spatial=[dict(label=o['label'],local_xyz=[o[k] for k in 'xyz'],review=classify(o['label']),
                      still=o['best_still'],sightings=o['sightings']) for o in obj['objects'] if o['sightings']>1]
        body += [f'<section><h2>{title}</h2><h3>Installed views</h3>']
        comparisons={}
        for key in views.split():
            if key not in candidates or key not in originals:continue
            old,new=originals[key],candidates[key]
            if abs(old[1]['fov']-new[1]['fov'])>.02 or max(abs(a-b) for a,b in zip(old[1]['world'],new[1]['world']))>.001:
                raise ValueError('Camera drift: '+key)
            for field in ('time','sunOffset','cloud','wind'):
                if old[1]['weather'][field]!=new[1]['weather'][field]:raise ValueError('Weather drift: '+key)
            pair=sorted((old,new),key=lambda item:item[1]['sha256'])
            comparisons[key]=dict(candidate='AB'[pair.index(new)],digests=[r[1]['sha256'] for r in pair],
                                  changes=differences(old[0],new[0]))
            # Match the scored area. Older runs have a gold focus ring at the perimeter.
            body.append('<div class=grid style="overflow:hidden">'+''.join(
                f'<figure><div style="overflow:hidden"><img style="display:block;max-height:none;transform:scale(1.041667)" src="{uri(x[0])}" alt="{escape(key)} {side}"></div><figcaption>{escape(key)} · {side}</figcaption></figure>'
                for side,x in zip('AB',pair))+'</div>')
            cells=', '.join(r['cell'] for r in comparisons[key]['changes'][:3] if r['rgb_delta']>1)
            body.append('<p>Largest visible changes on a 6 × 4 grid, A1 at top left — '+(cells or 'none above threshold')+'</p>')
        extra={k:extra_views[k] for k in views.split() if k in extra_views and k not in comparisons}
        if not comparisons and not extra: raise ValueError('Missing views for '+title)
        if extra:
            body.append('<h3>Additional installed views · no matched control</h3><div class=grid>')
            body.extend(tile(path,k) for k,(path,row) in extra.items())
            body.append('</div>')
        body.append('<h3>Evidence · private photographs and surface samples</h3><div class=grid>')
        for r in ref:
            photo=confirmed(lib/r['path'])
            if not photo.is_relative_to(lib): raise ValueError(photo)
            body.append(tile(photo,r['family']+' · '+r['place']+' · '+r['subject']+' · '+photo.stem.split('_')[-1]))
        body.append('</div><h3>Spatial context</h3>')
        body.append(tile(lib/'plans'/(piece+'.jpg'),piece+' · local frame only · no survey scale'))
        body.append(f'<p>{obj["info"]["cameras"]} cameras. Labels seen from multiple angles remain tentative. Several pictures from one tour count as one source. Inspect the photograph before relying on a label.</p>')
        body.append('<ul>'+''.join('<li>'+group+' — '+', '.join(sorted({o['label'] for o in spatial if o['review']==group}))+'</li>' for group in sorted(set(o['review'] for o in spatial)))+'</ul>')
        body.append('<details><summary>Period decisions and implementation notes</summary>')
        for topic,state,reason in decisions:body.append(f'<p><b>{state} · {topic}</b> — {reason}</p>')
        body.append('</details></section>')
        sheets.append(dict(title=title,views=comparisons,installed={k:r[1] for k,r in extra.items()},
                           references=ref,section=obj['info'],spatial=spatial,decisions=decisions))
    samples=sample_surfaces(rows,lib,fitted)
    if samples:
        body.append('<h2>Surface checks</h2><p>Boxes mark the regions sampled. The reported spread is the normalised difference between the 90th and 10th brightness percentiles. Camera, illumination, service history and image resolution all differ. These cues prompt review, never automatic recolouring.</p>')
        for sample in samples:
            body.append(f'<h3>{sample["name"]}</h3><div class=grid>')
            for path,key in [(lib/sample['source'],'sample'),(fitted[sample['view']][0],'viewer')]:
                info=sample[key]
                x,y,r,b=info['rect']
                box=f'left:{x*100}%;top:{y*100}%;width:{(r-x)*100}%;height:{(b-y)*100}%'
                body.append(f'<figure><a href="{uri(path)}" style="display:block;position:relative"><img alt="{key}" src="{uri(path)}" style="max-height:none;display:block"><span style="position:absolute;outline:2px solid #f0b25d;{box}"></span></a><figcaption>{key} · spread {info["spread"]} · median {info["median"]}/255</figcaption></figure>')
            body.append(f'</div><p>Viewer spread is {sample["spread"]}. {sample["action"]}</p>')
    body.append('<h2>Studio · geometry under two lights</h2>')
    for item in ['gun','breeching','falls','lantern','carronade','bitts','stool','linen','pillar']:
        if item not in ('gun','breeching','falls','lantern') and not (studio/(item+'.jpg')).is_file():continue
        body.append('<div class=grid>'+tile(studio/(item+'.jpg'),item)+tile(studio/(item+'-rake.jpg'),item+' · raking')+'</div>')
    ship=load(Path(__file__).resolve().parents[1]/'public/ship/ship.json')
    leads=[]
    for level,code in [('lower','LGD'),('middle','MGD'),('upper','UGD')]:
        leads.extend(compare_deck(ship,load(lib/'shell'/(level+'_gun_deck.json')),code))
    body.append('<h2>Spatial leads</h2><p>2019 and 2022 only. The shell fits use gun stations. Compare gun profiles by eye. Check the items below against the photographs and period drawings before moving anything. Distances are to the nearest model hatch or capstan, with about a metre of uncertainty.</p><ul>')
    for row in leads:
        if row.get('distance_m',0)>1.5:
            photo=confirmed(lib/'stills'/row['evidence'])
            if not photo.is_relative_to(lib):raise ValueError(photo)
            body.append(f'<li>{row["deck"]} · {escape(row["id"])} · {row["distance_m"]} m from {row["near"]} · <a href="{uri(photo)}">{escape(row["evidence"])}</a><p>{escape(row.get("disposition","Pending inspection"))}</p></li>')
    body.append('</ul><a href="leads.json">Review queue including exclusions</a>')
    out.mkdir(exist_ok=False)
    (out/'surfaces.json').write_text(json.dumps(samples,indent=2),encoding='utf-8')
    (out/'leads.json').write_text(json.dumps(leads,indent=2),encoding='utf-8')
    (out/'index.html').write_text('\n'.join(body),encoding='utf-8')
    (out/'briefs.json').write_text(json.dumps(sheets,indent=2),encoding='utf-8')
    print(len(links),'verified local links;',len(sheets),'private sheets')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ['library','before','after','studio','out']:p.add_argument(key,type=Path)
    p.add_argument('--installed',type=Path)
    p.add_argument('--bow',nargs=2,type=Path,metavar=('BEFORE','AFTER'))
    p.add_argument('--hold',nargs=2,type=Path,metavar=('BEFORE','AFTER'))
    p.add_argument('--fittings',nargs=2,type=Path,metavar=('BEFORE','AFTER'))
    p.add_argument('--belfry',type=Path)
    build(*vars(p.parse_args()).values())
