"""Local features in fitted surfaces. Never use a rendered image as historical evidence."""
from pathlib import Path
import argparse
import hashlib
import json
import io

import numpy as np
from PIL import Image

# Coordinates selected by eye, in 1024 x 576 equivalents. Use the original
# pixels. Marks with crushed shadows, timber joints or people are excluded.
SITES = {
    '2019_0h51m42s_lower_gun_deck_092986': [(761,252),(781,283),(800,268),(824,297),(885,295),(911,323)],
    '2022_0h10m05s_lower_gun_deck_018141': [(462,488),(474,525),(544,543),(807,528)]
}


def image(path, expected=None):
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if expected is not None and digest != expected:
        raise ValueError(f'Recapture {path.name}, image does not match its report')
    with Image.open(io.BytesIO(data)) as pic:
        return np.array(pic.convert('L')), digest


def local_ratio(grey, sites, size, radii):
    f = grey.shape[1]/size
    inner, low, high = [r*f for r in radii]
    w = int(np.ceil(high))
    u, v = np.ogrid[-w:w+1, -w:w+1]
    d = np.hypot(u, v)
    values = []
    for x, y in sites:
        i, j = round(x*f), round(y*f)
        if i<w or j<w or i+w>=grey.shape[1] or j+w>=grey.shape[0]:
            raise ValueError('Feature site outside image')
        patch = grey[j-w:j+w+1, i-w:i+w+1]
        centre = np.median(patch[d<=inner])
        adjacent = np.median(patch[(d>low) & (d<high)])
        if adjacent < 12:
            raise ValueError('Too dark to establish contrast')
        values.append(round(float(centre/adjacent), 3))
    return values


def evidence(library):
    refs = {}
    for name, sites in SITES.items():
        grey, digest = image(library/'stills'/(name+'.jpg'))
        values = local_ratio(grey, sites, 1024, (1.6,6.4,11.47))
        refs[name] = dict(sha256=digest, ratios=values, median=round(float(np.median(values)),3))
    return refs


def project(row, image, x, z):
    x, z = np.broadcast_arrays(x, z)
    base = {'LGD': .62, 'MGD': 2.9, 'UGD': 5.1}[row['source']['deck']]
    y = base + np.where(x < 3, 1.6*((3-x)/31)**2, .95*((x-3)/25)**2) + .16*(1-(z/7.5)**2)
    mat = np.array(row['measured']['local']).reshape(4, 4).T
    p = np.stack((x, y, z), axis=-1) - mat[:3, 3]
    view = p @ mat[:3, :3]
    h, w = image.shape
    scale = -h/(2*np.tan(np.radians(row['fov']/2))*view[..., 2])
    i = np.floor(w/2+view[..., 0]*scale).astype(int)
    j = np.floor(h/2-view[..., 1]*scale).astype(int)
    if np.any((i<0)|(j<0)|(i>=w)|(j>=h)|(scale<=0)):
        raise ValueError('Off-camera sample in '+row['name'])
    return image[j, i]


def planking(folder):
    report = json.loads((folder/'report.json').read_bytes())
    if report['mode']!='standard' or report['watch'] or report['device']['quality']!=2:
        raise ValueError('Require the playing view on high')
    lookup = {(r['name'], r['channel']):r for r in report['results']}
    # Separate sites let a stronger central aisle fail at another station.
    positions = {
        'fast': (4.25, [-16,-15,-14], .14),
        'pairs': (2.55, [-18,-17,-16], .25),
        'other': (9.35, [10,11,12,13,14], .25),
        'middle': (2.55, [-17,-16,-15,-14,-13,-12], .25),
    }
    out = {}
    for key, (station, ids, extent) in positions.items():
        by_channel = {}
        for channel in (0, 1, 2, 3):
            rec = lookup['Surface_'+key, channel]
            grey, digest = image(folder/rec['file'], rec['sha256'])
            seams = np.array(ids)*.23
            # Compare centres to wood on the same strip just fore and aft.
            # Work in millimetres, independently of player resolution.
            xx, zz = np.mgrid[-9:10:2, -9:10:2]
            inside = np.hypot(xx, zz) < 8
            centres = (seams[:, None]+np.array([-.049,.049])).reshape(-1,1)
            px = station + xx[inside]/1000
            pz = centres + zz[inside]/1000
            def head(offset):
                return project(rec, grey, px+offset, pz)
            adjacent = np.concatenate([head(-.056),head(.056)], 1)
            level = np.median(adjacent, axis=1)
            if level.min()<10:
                raise ValueError('Cannot see the wood in '+key)
            ratio = np.median(head(0), axis=1)/level
            # Include long joint sections, but not the fasteners or a butt.
            x = station+np.r_[np.linspace(-extent,-.045,70),np.linspace(.045,extent,70)]
            z = seams[:, None, None]+np.arange(-32,33)*.001
            profile = project(rec, grey, x[None,:,None],z).reshape(-1,65)
            edge = np.median(np.hstack([profile[:,:8],profile[:,-8:]]), axis=1)
            width = (profile[:,12:-12] < (.58*edge[:,None])).sum(axis=1)
            span = np.percentile(width,90)-np.percentile(width,10)
            by_channel[channel] = dict(sha256=digest, ratios=np.round(ratio,3).tolist(),
                centre=round(float(np.median(ratio)),3), width_mm=float(np.median(width)),
                width_range_mm=float(span), edge_response=round(float(np.median(
                    np.percentile(profile,95,axis=1)-np.percentile(profile,5,axis=1))),2))
        out[key] = by_channel
    return out


def decisions(sites):
    # Thresholds are reconstruction tolerances, not measurements from 1805.
    # Grading can hide the joint, so the unlit material and lit frame both count.
    result = {}
    for name, s in sites.items():
        lower = name!='middle'
        result[name] = dict(
            dark_centres=.10 <= s[0]['centre'] <= (.65 if lower else .78),
            dark_material=.18 <= s[1]['centre'] <= (.75 if lower else .85),
            paired=min(np.mean(np.array(s[0]['ratios'][i::2])<.8) for i in (0,1)) >= .65,
            pitch=(10 if lower else 7) <= s[0]['width_mm'] <= 21,
            variable=s[0]['width_range_mm'] >= (4 if lower else 2),
            edge_relief=4 <= s[2]['edge_response'] <= 18,
        )
    return {n:{k:bool(v) for k,v in d.items()} for n,d in result.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('capture', type=Path)
    parser.add_argument('--reference', type=Path)
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    refs = evidence(args.reference) if args.reference else {}
    sites = planking(args.capture)
    verdict = decisions(sites)
    if args.json:
        print(json.dumps(dict(reference=refs, measurements=sites, checks=verdict), indent=2))
    else:
        for key, value in refs.items():
            print(key, value['ratios'])
        for name, v in sites.items():
            r = v[0]
            print(name, r['centre'], v[1]['centre'], r['width_mm'], r['width_range_mm'],
                  'normal', v[2]['edge_response'], 'review', [k for k,t in verdict[name].items() if not t])
    if not all(all(v.values()) for v in verdict.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
