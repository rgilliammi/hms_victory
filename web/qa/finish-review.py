"""Measure the locked 4K review shots without editing the images."""
import sys
import json
from pathlib import Path
import numpy as np
from PIL import Image
from light_review import frame

root = Path(sys.argv[1])
records = []
for folder in ('AfterDesktopR', 'FinishLive'):
    run = json.loads((root / folder / 'report.json').read_text())
    views = {v['name']: v for v in run['results']}
    if records:
        for key, shot in views.items():
            for field in ('pose', 'fov', 'weather', 'buffer'):
                if prior[key][field] != shot[field]:
                    raise ValueError(f'{field} changed at {key}')
    prior = views

    def plate(key):
        shot = views[key]
        im = frame(root / folder / (key + '.jpg'), shot['sha256'])
        if im.size != (3840, 2160):
            raise ValueError('Use the UHD lens set')
        return np.asarray(im, dtype=np.float32)

    # Compare the shadow of the left auger with the adjacent lit wall.
    # Split at the board seams. A vanished shadow would score well on
    # ripple alone, so keep a second measurement of the actual contrast.
    wall = plate('Below_tools')
    shade = wall[:, 2148:2175].mean(1) - wall[:, 2095:2122].mean(1)
    boards = [shade[548:714], shade[750:980], shade[1014:1185]]
    records.append({
        'folder': folder,
        'shadow_contrast': [float(t.mean()) for t in boards],
        'shadow_ripple': [float(t.std()) for t in boards],
        'breech_luma': float(plate('Skylight_haze').mean()),
        'chart_luma': float(plate('ChartLight_meridian').mean()),
    })
print(json.dumps(records, indent=2))
a, b = records
for i in range(3):
    if b['shadow_contrast'][i] < .75 * a['shadow_contrast'][i]:
        raise ValueError('Lost the auger shadow')
    if b['shadow_ripple'][i] >= a['shadow_ripple'][i]:
        raise ValueError('Check auger shadow banding')
if abs(b['chart_luma'] - a['chart_luma']) > 3:
    raise ValueError('Inspect the cabin exposure')
if not 0 < b['breech_luma'] - a['breech_luma'] < 20:
    raise ValueError('Check for absent or excessive scattering')
