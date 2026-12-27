"""Check the lighting split for the locked bay camera. Requires Pillow."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageStat


def review(folder):
    report = json.loads((folder / 'report.json').read_text(encoding='utf8'))
    shot = report['reports'][0]
    if (shot['id'] != 'port' or shot['mode'] != 'standard' or shot['day'] < .9
            or any(abs(a-b) > .002 for a, b in zip(shot['mat'][12:15], (4.7, 4.71, -2.81)))
            or abs(shot['projection'][5] - 1.56969) > .001):
        raise ValueError('Expected the daylight middle-battery inspection camera')
    frames = {}
    for name in ('standard-port', 'fill', 'indirect', 'direct', 'normal', 'albedo', 'ao', 'roughness', 'specular'):
        with Image.open(folder / (name + '.jpg')) as source:
            image = source.convert('L')
            if image.size != (1280, 720) or ImageStat.Stat(image).stddev[0] < 3:
                raise ValueError('Invalid diagnostic frame ' + name)
            frames[name] = image
    deck = ImageStat.Stat(frames['specular'].crop((420, 628, 865, 707))).mean[0]
    print(f'Deck indirect specular {deck:.2f}')
    if deck < .5:
        raise ValueError('Missing room reflections. Check for duplicate sky occlusion.')
    # Display luma thresholds are deliberately broad. No radiometric claims.
    for name, rect in [('overhead', (300, 10, 950, 110)),
                       ('breeching and carriage', (538, 398, 592, 531)),
                       ('deck', (420, 628, 865, 707))]:
        full, fill, bounce = [ImageStat.Stat(frames[k].crop(rect)).mean[0]
                              for k in ('standard-port', 'fill', 'indirect')]
        print(f'{name}   final {full:.1f}   fill {fill:.1f}   indirect {bounce:.1f}')
        if not 25 < full < 210 or fill > full * .58 or bounce < full * .42:
            raise ValueError('Inspect exposure or excess additive light on ' + name)


if __name__ == '__main__':
    review(Path(sys.argv[1]))
