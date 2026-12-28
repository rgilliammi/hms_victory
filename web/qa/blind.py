"""Shuffle installed portraits independently of their implementation. Keep key outside the review folder."""
from pathlib import Path
from hashlib import sha256
from secrets import SystemRandom
import json,sys
base=Path(sys.argv[1])
sources=sys.argv[2:]
assert 2<=len(sources)<=6 and len(sources)==len(set(sources))
dest=base/'blind'
dest.mkdir()
SystemRandom().shuffle(sources)
key={}
for label,folder in zip('ABCDEF',sources):
    data=json.loads((base/folder/'report.json').read_text())
    signature=[(r['id'],r['mat'],r['projection'],r['sunlight'],r['exposure'],r['tick']) for r in data['reports']]
    if label=='A':
        expected=signature
    if signature!=expected:
        raise ValueError('Lighting or camera mismatch')
    key[label]=folder
    for r in data['reports']:
        file=base/folder/('standard-'+r['id']+'.jpg')
        raw=file.read_bytes()
        if r.get('sha256') and sha256(raw).hexdigest()!=r['sha256']:
            raise ValueError('Source frame changed')
        (dest/(label+'-'+r['id']+'.jpg')).write_bytes(raw)
(base/'key.json').write_text(json.dumps(key))
