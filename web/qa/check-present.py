"""Separate CPU frame starts, GPU work and display cadence in a display-review folder."""
import csv
import datetime
import json
import sys
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def check(folder):
    for run in read(folder / 'display.json'):
        source = folder.parent / run['name']
        assert source.resolve().parent == folder.resolve().parent
        with (source / 'present.csv').open(encoding='utf-8-sig') as handle:
            frames = list(csv.DictReader(handle))
        for frame in frames:
            stamp = datetime.datetime.fromisoformat(frame['CPUStartDateTime'][:23] + '+00:00')
            frame['utc'] = round(stamp.timestamp() * 1000) + run['offset']
        print(run['name'], 'percent of intervals below 10 ms')
        for record, trial in zip(read(source / 'report.json')['results'], run['rows'], strict=True):
            assert (record['name'], record['pass']) == (trial['key'], trial['repeat'])
            m = record['motion']
            rows = [r for r in frames if m['beginUTC'] <= r['utc'] < m['endUTC']]
            assert len(rows) == trial['shown'] + trial['missing']
            values = []
            for field in ('FrameTime', 'GPUBusy', 'DisplayedTime'):
                data = [float(r[field]) for r in rows if r[field] != 'NA']
                if field == 'DisplayedTime':
                    data = [t for t in data if t > 0]
                    assert len(data) == trial['shown']
                fraction = sum(t < 10 for t in data) / len(data)
                if field == 'DisplayedTime':
                    assert abs(fraction - trial['fraction']) < 1e-8
                values.append(f'{field} {fraction:.1%} ({len(data)})')
            print(trial['key'], *values)


if __name__ == '__main__':
    check(Path(sys.argv[1]))
