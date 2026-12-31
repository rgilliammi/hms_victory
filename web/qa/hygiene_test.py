"""Run with python -B web/qa/hygiene_test.py. Each rule needs text it rejects and text it leaves alone."""
import struct
import unittest

import hygiene


def problems(name, text):
    return hygiene.scan(name, text.encode())


class Hygiene(unittest.TestCase):
    def test_personal_details(self):
        for text in ['C:\\Users\\pat\\render', 'c:/users/pat/render', 'saved in /home/pat/out', 'pat@gmail.com',
                     'an RTX 4080', 'http://192.168.0.7:8443', '10.1.2.3', 'ghp_' + 'a' * 36]:
            for name in ['docs/a.md', 'web/qa/a.mjs', 'web/a.json']:
                self.assertTrue(problems(name, text), (name, text))
            self.assertTrue(hygiene.message(text), text)
        for text in ['/home/runner/work', 'pat@example.com', '--lan 192.168.1.20 --port', 'three 0.188.0',
                     'https://example.com/home/page', 'C:\\Users\\<name>']:
            self.assertFalse(problems('docs/a.md', text), text)

    def test_reports_never_repeat_the_value(self):
        self.assertNotIn('pat', ''.join(problems('docs/a.md', 'pat@gmail.com')))

    def test_local_details(self):
        self.assertTrue(hygiene.scan('a.bin', b'\0\1my-host-77\0', {'your computer name': 'my-host-77'}))

    def test_history(self):
        for text in ['On 27 December 2026 the build was slow.', 'Checked 2026-12-27.', 'Baseline at 3bb430a.',
                     'The rope used to stop in the air.', 'The boost was removed.', 'All 67 tests ran.',
                     'The maintainer asked for this.', 'A first attempt spaced them too far apart.']:
            self.assertTrue(problems('docs/a.md', text), text)
            self.assertTrue(problems('web/src/a.js', 'x()\n// ' + text), text)
            self.assertTrue(problems('scripts/a.py', 'x()\n# ' + text), text)
        for text in ['The table is used to find the slope.', 'The section table used to build the timbers.', 'Launched in 1765, refitted on 21 October 1805.',
                     'Make the test pass.', 'The facade and the defaced sign.']:
            self.assertFalse(problems('docs/a.md', text), text)
        self.assertFalse(problems('web/src/a.js', "const key = 'facade1'"))
        self.assertFalse(hygiene.message('The rope used to stop in the air. Found on 2026-12-27.'))

    def test_length(self):
        self.assertTrue(problems('docs/a.md', 'word ' * (hygiene.WORDS + 1)))
        self.assertFalse(problems('docs/a.md', 'word ' * hygiene.WORDS))
        self.assertTrue(problems('web/src/a.js', 'x()\n' + '// why\n' * (hygiene.COMMENT + 1)))
        self.assertFalse(problems('web/src/a.js', '// usage\n' * hygiene.COMMENT + 'x()'))

    def test_files(self):
        self.assertTrue(problems('web/local.pem', ''))
        self.assertTrue(problems('web/ship.bin', '\0C:\\Users\\pat\\ship.blend'))
        gps = b'Exif\0\0II*\0' + struct.pack('<IHHHII', 8, 1, 0x8825, 4, 1, 26)
        plain = b'Exif\0\0II*\0' + struct.pack('<IHHHII', 8, 1, 0x0112, 3, 1, 1)
        self.assertTrue(hygiene.scan('a.jpg', gps))
        self.assertFalse(hygiene.scan('a.jpg', plain))


if __name__ == '__main__':
    unittest.main()
