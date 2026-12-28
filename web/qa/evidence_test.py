"""Run with python -B qa/evidence_test.py. No private library required."""
import unittest
import ast
import json
import hashlib
import math
import struct
import numpy as np
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from evidence import classify, compare_deck, differences, eligible
from sightlines import comparison, calibration
from photograph import schedule, verify_transfer, LIVE
from collection import verify_frame
from inventory import inventory


class EvidenceChecks(unittest.TestCase):
    def test_catalogue(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/'file').write_bytes(b'example')
            sha=hashlib.sha256(b'example').hexdigest()
            camera=root/'track/0'
            camera.mkdir(parents=True)
            for key in ('images','points3D','cameras'):
                (camera/(key+'.bin')).write_bytes(b'mock')
            (root/'catalogue.csv').write_text(
                'path,kind,family,sha256\n'
                'file,video still,video-2017,'+sha+'\n'
                'track,camera model,,\n'
                'downloads,source video,,\n',encoding='utf-8')
            _,counts,errors=inventory(root)
            self.assertFalse(errors)
            self.assertEqual(counts['held-out stills'],1)
            self.assertEqual(counts['external video records'],1)
            self.assertEqual(counts['sparse model directories'],1)
            (root/'file').write_bytes(b'changed')
            self.assertEqual(len(inventory(root)[2]),1)

    def test_projected_frame(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            image=root/'view.png'
            Image.new('RGB',(32,16)).save(image)
            row=dict(eye_m=[0,0,0],to_sun=[0,1,0],sha256=hashlib.sha256(image.read_bytes()).hexdigest())
            info=dict(width=32,height=16,projection='equirectangular',views=dict(view=row))
            record=root/'settings.json'
            record.write_text(json.dumps(info),encoding='utf-8')
            self.assertEqual(verify_frame(image,True),record)
            with self.assertRaises(ValueError):
                verify_frame(image,False)
            image.write_bytes(b'changed')
            with self.assertRaises(ValueError):
                verify_frame(image,True)

    def test_camera_calibration(self):
        row=dict(section='19_lower_gun_deck_a_p2',roll=3,pose=[0,0,0,0,.3],
                 fov=math.degrees(2*math.atan(540/960)))
        with TemporaryDirectory() as tmp:
            root=Path(tmp).resolve()
            camera=root/'recon/19_lower_gun_deck_a/sparse/0/cameras.bin'
            camera.parent.mkdir(parents=True)
            camera.write_bytes(struct.pack('<QiiQQ8d',1,1,5,1920,1080,955,960,960,540,.01,-.2,.01,0))
            lens=calibration(root,row)
            self.assertAlmostEqual(math.sin(lens[-1])*math.cos(.3),math.sin(math.radians(3)))
            with self.assertRaises(ValueError):
                calibration(root,row | dict(section='17_lower_gun_deck_a_p2'))
            with self.assertRaises(ValueError):
                calibration(root,row | dict(fov=50))

    def test_finish_ratios(self):
        from finish import stats
        patch=np.full((512,512,3),128,dtype='uint8')
        uniform=stats(patch,True)
        self.assertAlmostEqual(uniform['seam_over_plank'],1)
        self.assertAlmostEqual(uniform['grain_contrast'],0)
        patch[:,248:256]=30
        self.assertLess(stats(patch,True)['seam_over_plank'],.1)
        patch[:16]=255
        self.assertAlmostEqual(stats(patch,False)['clipped'],16/512)

    def test_plank_detail_cannot_hide_behind_average_contrast(self):
        from copy import deepcopy
        from surface import decisions, local_ratio
        image=np.full((64,64),120,dtype=np.uint8)
        image[28:37,28:37]=24
        self.assertEqual(local_ratio(image,[(32,32)],64,(3,8,12)),[.2])
        with self.assertRaises(ValueError):
            local_ratio(image,[(4,2)],64,(3,8,12))
        control={0:dict(centre=.27,ratios=[.2,.3]*4,width_mm=14,width_range_mm=6),
                 1:dict(centre=.41),2:dict(edge_response=8)}
        def score(d):
            return decisions({'pairs':d})['pairs']
        self.assertTrue(all(score(control).values()))
        for feature,channel,field,value in [
                ('paired',0,'ratios',[.2,.93]*4),
                ('dark_centres',0,'centre',.95),
                ('dark_material',1,'centre',.99),
                ('pitch',0,'width_mm',3),
                ('variable',0,'width_range_mm',.2),
                ('edge_relief',2,'edge_response',0)]:
            trial=deepcopy(control)
            trial[channel][field]=value
            self.assertEqual([k for k,v in score(trial).items() if not v],[feature])

    def test_fixed_highlights_do_not_count_as_lanterns(self):
        from night_watch import lamps, same_view
        fixtures=[dict(p=[.6],uv=[.01,.02]),dict(p=[12.4],uv=[.03,.02])]
        lit=np.zeros((96,160,3),dtype=np.int16)
        lit[39:48,34:43]=[200,133,60]
        lit[39:48,111:120]=[200,133,60]
        off=lit.copy()
        off[39:48,34:43]=0
        matches=lamps(lit,off,fixtures)
        self.assertEqual(matches['0.6']['warm'],81)
        self.assertEqual(matches['12.4']['warm'],0)
        view=dict(world=[1,2,3],fov=66,buffer=[3840,2160],weather={},elapsed=1)
        same_view(view,dict(view))
        with self.assertRaises(ValueError):
            same_view(view,dict(view,world=[1,2,3.05]))

    def test_detail_checks_are_independent_of_image_average(self):
        from light_review import details
        sample=dict(white_sliver=.001,paper_sun=216,paper_shade=91,stem=.3)
        self.assertTrue(all(details(sample).values()))
        for key,what,value in [('wall','white_sliver',.1),('shadow','paper_shade',211),('stem','stem',0)]:
            result=details({**sample,what:value})
            self.assertEqual([k for k,v in result.items() if not v],[key])

    def test_books(self):
        def plan(name):
            return json.loads(Path(__file__).with_name(name).read_text(encoding='utf-8'))
        shots = schedule(plan('portfolio.json'))
        self.assertEqual(sum(len(keys) for key, keys in shots.items() if key in LIVE), 22)
        self.assertEqual(sum(map(len, shots.values())), 68)
        self.assertEqual(len(schedule(plan('sea-studies.json'), True)['Prints']), 13)
        self.assertEqual(len(schedule(plan('gun-study.json'), gun=True)['GunStudy']), 8)
        self.assertEqual(len(schedule(plan('forecastle.json'))['Forecastle']), 7)
        self.assertEqual(len(schedule(plan('counter.json'),counter=True)['Aftercast']),10)
        self.assertEqual(sum(map(len,schedule(plan('daylight.json'),light=True).values())),11)
        self.assertEqual(len(schedule(plan('night.json'),night=True)['BlueWatch']),10)
        self.assertEqual(len(schedule(plan('berth.json'),berth=True)['SickBerth']),4)
        for pair in [('Scud', '../foo'), ('../Scud', 'foo'), ('Scud', 'foo|bar')]:
            with self.assertRaises(ValueError):
                schedule([dict(groups=[[(*pair, 'label')]])])
        with self.assertRaises(ValueError):
            schedule(plan('portfolio.json') * 2)

    def test_transfer(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            source = root/'section.bin'
            source.write_bytes(bytes(96))
            (root/'.victory-capture').touch()
            frame = root/'shot.png'
            frame.write_bytes(b'frame')
            def digest(path):
                return hashlib.sha256(path.read_bytes()).hexdigest()
            info = dict(section_sha256=digest(source), records=1,
                        views=dict(shot=dict(sha256=digest(frame))))
            (root/'settings.json').write_text(json.dumps(info), encoding='utf-8')
            outputs = [(root, ['shot'])]
            self.assertEqual(verify_transfer(root, outputs), source)
            with self.assertRaises(ValueError):
                verify_transfer(root, [])
            frame.write_bytes(b'incomplete')
            with self.assertRaises(ValueError):
                verify_transfer(root, outputs)
            source.write_bytes(bytes(95))
            with self.assertRaisesRegex(ValueError, 'Section mismatch'):
                verify_transfer(root, outputs)

    def test_render_comparison(self):
        first=dict(weather={'time':925}, pose=[0,1,2,3,4], fov=50, name='aft',exposure=2)
        old=(Path('earlier.jpg').resolve(),first)
        path=Path('later.jpg').resolve()
        for change in [dict(weather={'time':715}),dict(fov=51),dict(pose=[0,1,2,4,4])]:
            with self.assertRaises(ValueError):
                comparison(old,(path,first|change))
        with patch('sightlines.differences',return_value=[dict(cell='A1',rgb_delta=1.2)]):
            self.assertIn('2.00 → 3.00',comparison(old,(path,first|dict(exposure=3))))

    def test_unique_lenses(self):
        source=Path(__file__).with_name('section-cycles.py').read_text(encoding='utf-8')
        views=next(n.value for n in ast.parse(source).body if isinstance(n,ast.Assign)
                   and getattr(n.targets[0],'id',None)=='views')
        self.assertEqual(len(views.keys),len(ast.literal_eval(views)))

    def test_private_sources(self):
        row = dict(family='2019', path='stills/2019_a.jpg', kind='video still')
        self.assertTrue(eligible(row))
        for change in [dict(family='2017'), dict(path='2017_a.jpg'), dict(mixed=True),
                       dict(not_evidence=True), dict(kind='render'), dict(held_out=True)]:
            self.assertFalse(eligible(row | change))
        self.assertEqual(classify('exit_sign'), 'Exclude modern equipment')
        self.assertEqual(classify('powder_horn'), 'Check period and ship state')

    def test_unregistered_and_fitted_observations(self):
        ship = dict(guns=[dict(n='MGD_P09', m=[0]*12+[4.7,0,-6])],
                    capstans={'fore':10}, hatches={'main':[4,7,1.2]})
        gun = dict(id='example', label='gun', centre=[4.65,1,-6.1],
                   sections=['19_section'], tours=['2019'], best_still='2019_a.jpg',
                   certainty='medium', museum=False)
        deck = dict(placed_on_ship=True, items=[
            gun, gun | dict(tours=['2017','2019']), gun | dict(sections=['17_x']),
            gun | dict(best_still='2017_held.jpg'), gun | dict(museum=True),
            gun | dict(label='grating'), gun | dict(label='capstan',certainty='low')])
        a,b,c,d = compare_deck(ship,deck,'MGD')
        self.assertNotIn('distance_m',a)
        self.assertEqual(a['review'],'Check silhouette only')
        self.assertEqual(b['review'],'Exclude modern equipment')
        self.assertAlmostEqual(c['distance_m'],4.9)
        self.assertNotIn('distance_m',d)
        with self.assertRaises(ValueError):
            compare_deck(ship,deck | dict(placed_on_ship=False),'MGD')

    def test_region_detection(self):
        a = Image.new('RGB',(600,400))
        b = a.copy()
        b.paste('white',(410,210,460,250))
        with patch('evidence.Image.open', side_effect=[a,b]):
            changes = differences('a','b')
        self.assertEqual(changes[0]['cell'],'E3')
        self.assertEqual(changes[1]['rgb_delta'],0)


if __name__ == '__main__':
    unittest.main()
