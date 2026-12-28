"""Build individual artist and reviewer pages from an existing private ArtBook."""
from pathlib import Path
from html import escape
import argparse
import hashlib
import re
from evidence import eligible, load
from gallery import Links


# Suggested starting points. Assets sharing a file need one integration owner.
SCOPES = {
    'The battery': ('framing batteryJoinery','framing bay gear'),
    'The gun and its tackle': ('battery cascabel tackle gunLines','bay cascabel tackle'),
    'The great cabin': ('cabinJoinery cabinDetails transom','cabinDetails joinery'),
    'Lower deck': ('lowerBattery ridingBitts bittStations','lowerBattery weatherDeck'),
    'Upper gun deck': ('pillarStations framing','pillars framing'),
    'At the wheel': ('steering','weatherDeck'),
    'Poop rail': ('poop','weatherDeck'),
    'Orlop': ('orlopJoinery orlopSide','orlopJoinery'),
    'Ship’s bell': ('weather watch',''),
    'The bow': ('broadside channels','weatherDeck bay'),
    'Anchor tackle': ('broadside ridingBitts','weatherDeck'),
    'Hold and magazine': ('magazine stores','magazine'),
    'Forecastle slide': ('carronadeSlide','carronadeSlide'),
    'Sick berths and slung cots': ('sickBay slungCots','sickBay slungCots'),
    'Galley and forward capstan': ('hearthFit capstan','hearthFit weatherDeck'),
    'The workshop bench': ('orlopJoinery','orlopJoinery'),
    'Stowage at the guns': ('caskLashings','caskLashings'),
}

STYLE="""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Victory · Private art review</title><style>
body{background:#10191d;color:#e7e8df;font:16px/1.55 system-ui;max-width:1500px;margin:3em auto;padding:0 4vw}
h1,h2{font:normal clamp(2em,4vw,3.8em) Georgia;margin:.6em 0}h2{font-size:1.8em}
small,a,b{color:#f1cb92}small{text-transform:uppercase;letter-spacing:.16em}p{max-width:83ch}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:1em}
figure{margin:0;min-width:0}figure div{overflow:hidden}img{width:100%;display:block}
.pair img{transform:scale(1.041667)}figcaption,code{overflow-wrap:anywhere}
article{border-top:1px solid #7c7159;padding:1.2em 0}article a{display:inline-block;margin-right:2em;padding:.6em 0}
</style>"""


def build(lib, root):
    web=Path(__file__).resolve().parents[1]
    lib=lib.resolve(strict=True)
    root=root.resolve(strict=True)
    if root.is_relative_to(web.parent) or root.is_relative_to(lib):
        raise ValueError('Use the private render parent')
    out=root/'Handoff'
    renders={}
    for report in root.glob('*/report.json'):
        if report.resolve().parent.parent!=root or not (report.parent/'.victory-capture').is_file():
            continue
        data=load(report)
        if not isinstance(data,dict):
            continue
        for row in data.get('results',[]):
            if 'sha256' in row and re.fullmatch('[a-z0-9_]+',row['name']):
                renders[row['name'],row['sha256']]=report.parent/(row['name']+'.jpg')

    def tile(path,label):
        uri=escape(path.resolve(strict=True).as_uri())
        return f'<figure><div><img loading="lazy" src="{uri}" alt="{escape(label)}"></div><figcaption>{escape(label)}</figcaption></figure>'

    def picture(key,digest,label):
        frame=renders[key,digest]
        if frame.is_symlink() or hashlib.sha256(frame.read_bytes()).hexdigest()!=digest:
            raise ValueError('Changed capture '+key)
        return tile(frame,label)

    index=[STYLE,'<small>Victory · Private study</small><h1>Art assignments</h1>',
           '<p>Give the artist and reviewer separate pages. Reviewers see the pictures without the answer key, change maps or proposed fixes. File paths can reveal run names. Ask reviewers to judge the displayed images first. Coordinate edits to shared files before dispatch.</p>']
    pages={}
    for number,brief in enumerate(load(root/'ArtBook/briefs.json'),1):
        title=brief['title']
        sources,tests=SCOPES[title]
        files=['src/'+s+'.js' for s in sources.split()]
        checks=['qa/'+s+'-test.mjs' for s in tests.split()]
        if not all((web/name).is_file() for name in files+checks):
            raise ValueError('Review the file assignments for '+title)
        deck=brief['section']
        if not deck['model'].startswith(('19_','22_')):
            raise ValueError('Unapproved camera family')
        plan=deck['model']+'_p'+str(deck['piece'])
        views=[]
        for key,record in brief['views'].items():
            left,right=record['digests']
            views.append('<section class="pair">'+picture(key,left,key+' · A')+picture(key,right,key+' · B')+'</section>')
        if brief['installed']:
            views.append('<h2>Installed views without controls</h2><section>')
            views.extend(picture(k,r['sha256'],k) for k,r in brief['installed'].items())
            views.append('</section>')
        views.append('<h2>Reference evidence</h2><section>')
        for ref in brief['references']:
            path=(lib/ref['path']).resolve(strict=True)
            if not eligible(ref) or not path.is_relative_to(lib):
                raise ValueError('Check reference family')
            views.append(tile(path,ref['family']+' · '+path.stem))
        views.extend(['</section><h2>Local camera plan</h2>',tile(lib/'plans'/(plan+'.jpg'),plan),
                      '<p>Use the camera track for spatial context only. The plan has an estimated scale. Repeated photographs from a tour are one source. Keep these references private.</p>'])
        review='<p>Record the first visible giveaway and its location. For paired views choose A, B or neither and explain why. For a single view report the gap without inferring a change. Give the evidence frame, a period caveat, a concrete repair and the view that would test it. Judge visual quality separately from geometry checks.</p>'
        artist=['<p>Check the current build against these earlier captures before making changes. Work in metres. Preserve clearances, movement and both render paths. Keep museum equipment and private pixels out of the ship.</p>',
                '<p>Start in web with <code>'+', '.join(files)+'</code>.</p>',
                '<p>Run <code>'+('node --test '+' '.join(checks) if checks else 'npm run smoke -- standard')+'</code> and the repository checks. Repeat the named views at matching settings. Report remaining uncertainties.</p>']
        for topic,state,reason in brief['decisions']:
            artist.append(f'<p><b>{escape(topic)} · {escape(state)}</b> &nbsp; {escape(reason)}</p>')
        index.append(f'<article><small>{number:02}</small><h2>{escape(title)}</h2>')
        for role,prompt in [('Artist',''.join(artist)),('Reviewer',review)]:
            name=f'{number:02}-{role.lower()}.html'
            index.append(f'<a href="{name}">{role} page</a>')
            pages[name]=STYLE+f'<small>1805 · {role} · {number:02}</small><h1>{escape(title)}</h1>'+prompt+''.join(views)+'</html>'
        index.append('</article>')
    pages['index.html']=''.join(index)+'</html>'
    out.mkdir()
    for name,page in pages.items():
        links=Links(out)
        links.feed(page)
        links.close()
        with (out/name).open('x',encoding='utf-8') as stream:
            stream.write(page)
    print(len(pages)//2,'paired handoffs')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('library',type=Path)
    parser.add_argument('root',type=Path)
    args=parser.parse_args()
    build(args.library,args.root)
