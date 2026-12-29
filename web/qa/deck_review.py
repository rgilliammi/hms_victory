"""Map private 2019 and 2022 sightings against viewer landmarks without copying images."""
from pathlib import Path
import argparse
import json
import math
from evidence import compare_deck, load


def build(library, root):
    root=root.resolve(strict=True)
    library=library.resolve(strict=True)
    here=Path(__file__).resolve()
    if root.is_relative_to(library) or root.is_relative_to(here.parents[2]):
        raise ValueError('Use the private capture parent')
    ship=load(here.parents[1]/'public/ship/ship.json')
    rows=[]
    guns={}
    for level,code in [('lower','LGD'),('middle','MGD'),('upper','UGD')]:
        guns[code]=[[g['m'][12],g['m'][14]] for g in ship['guns'] if g['n'].startswith(code+'_')]
        rows.extend(compare_deck(ship,load(library/'shell'/(level+'_gun_deck.json')),code))
    if rows != load(root/'ArtBook/leads.json'):
        raise ValueError('Rebuild the art sheets against the same viewer and reference library')
    for i,row in enumerate(rows):
        path=(library/'stills'/row['evidence']).resolve(strict=True)
        if (path.parent!=library/'stills' or path.suffix!='.jpg'
                or not path.name.startswith(('2019_','2022_')) or not path.is_file()):
            raise ValueError('Unexpected image source')
        x,y,z=row['position']
        if not all(map(math.isfinite,(x,y,z))):
            raise ValueError('Invalid sighting')
        row.update(index=i,src=path.as_uri(),outside=abs(z)>8)
    payload=dict(rows=rows,guns=guns,hatches=ship['hatches'],capstans=ship['capstans'])
    page=here.with_suffix('.html').read_text(encoding='utf-8')
    with (root/'DeckReview.html').open('x',encoding='utf-8') as f:
        f.write(page.replace('@DATA',json.dumps(payload,allow_nan=False).replace('<','\\u003c')))
    print(len(rows),'sightings,',len({r['src'] for r in rows}),'frames,',
          sum(r['outside'] for r in rows),'outside the 16 m wide walk grid')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('library',type=Path)
    parser.add_argument('root',type=Path)
    args=parser.parse_args()
    build(args.library,args.root)
