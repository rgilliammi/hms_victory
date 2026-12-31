"""Keep personal details and narrative history out of the repository.

python -B web/qa/hygiene.py                 scan the working tree
python -B web/qa/hygiene.py --staged        scan what is about to be committed
python -B web/qa/hygiene.py --message FILE  scan a commit message or PR text, - for stdin

A report names the file, line and rule. It never repeats the matched value,
because CI logs are public. Messages may tell history. They may not hold
personal details.
"""
from pathlib import Path
import argparse
import os
import re
import socket
import struct
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
# These tests must contain the patterns they look for.
SELF = {'web/qa/hygiene.py', 'web/qa/hygiene_test.py'}
CODE = {'.js', '.mjs', '.py', '.css', '.html', '.yml', '.yaml', '.sh', '.cmd', '.ps1', '.toml'}
TEXT = CODE | {'.md', '.json', '.txt', '.csv', '.svg'}
IMAGE = {'.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff'}
SECRET_FILES = {'.pem', '.key', '.pfx', '.p12', '.log', '.env'}

PRIVATE = {
    'personal folder': r'(?i)\b[a-z]:[\\/]+users[\\/]+(?!public\b|you\b|name\b)[\w.-]{2,}'
                       r'|(?<![\w.:/>)}])/(?:home|Users)/(?!runner\b|you\b|name\b)[\w.-]{2,}',
    'personal email address': r'(?i)\b[\w.+-]+@(?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|gmx|'
                              r'proton|protonmail)\.[a-z]{2,}\b',
    'graphics card': r'(?i)\b(?:RTX|GTX)\s*\d{3,4}\b|\bRadeon\s+(?:RX\s*)?\d{3,4}\b',
    # 192.168.1.20 is the example address in the launcher guide.
    'private network address': r'(?<![\d.])(?!192\.168\.1\.20(?!\d))(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))'
                               r'\.\d{1,3}\.\d{1,3}(?![\d./])',
    'credential': r'-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[opsur]_\w{30,}|\bgithub_pat_\w{30,}'
                  r'|\bsk-[\w-]{24,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[\w-]{35}',
}
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
HISTORY = {
    'dated entry': rf'\b\d{{1,2}} (?:{MONTHS}) 20[2-9]\d\b|\b20[2-9]\d-\d\d-\d\d\b',
    'commit ID': r'(?<![\w#/.-])(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}(?![\w-]|\.\w)',
    'story of a past change': (
        r'(?i)(?<!is )(?<!are )(?<!be )\bused to (?:be|have|come|stop|remain|stall|fail|break|crash|show|sit|live|pierce|leave|look|run|compile)\b'
        r'|\b(?:formerly|we tried|turned out)\b'
        r'|\b(?:first|earlier|previous|last) attempt\b'
        r'|\b(?:was|were|has been|have been) (?:removed|replaced|rewritten|fixed)\b'
        r'|\bnow (?:fixed|uses|works)\b|\bthis fixes\b'),
    'test result': r'(?i)\ball \d+ (?:\w+ )?tests\b|\btests? passed\b|\breviewers? (?:found|noted|said)\b',
    'conversation': r'(?i)\bthe (?:user|maintainer|owner) (?:asked|said|wanted|reported|requested)\b|\bas requested\b'
                    r'|\b(?:ChatGPT|GPT-\d)',
}
# Licences and source credits need dates. Period documents are not ours to edit.
HISTORY_FREE = ('THIRD_PARTY.md', 'LICENSE', 'web/public/history/', '.github/workflows/', 'web/src/style.css')

# Words per document. A new document gets the default. Lower a limit after
# trimming. Raising one needs a reason in the pull request.
WORDS = 1700
LONG = {
    'docs/sea-plan.md': 4300,
    'docs/wake-plan.md': 3400,
    'docs/interior-plan.md': 3700,
    'web/README.md': 3800,
    'web/qa/photography.md': 5000,
}
# Lines in one run of // or # comments. File headers may explain usage.
COMMENT, HEADER = 10, 24


def local_details():
    """Details of this computer, read when the check runs so none is written down here."""
    found = {}
    home = str(Path.home())
    if len(home) > 6 and 'runner' not in home:
        found['your home folder'] = re.escape(home).replace(re.escape(os.sep), r'[\\/]+')
    host = socket.gethostname().split('.')[0]
    if len(host) > 5 and re.search(r'[\d-]', host) and not os.environ.get('CI'):
        found['your computer name'] = rf'(?<![\w-]){re.escape(host)}(?![\w-])'
    mail = subprocess.run(['git', 'config', 'user.email'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    if '@' in mail and 'noreply' not in mail:
        found['your email address'] = re.escape(mail)
    return {kind: '(?i)' + pattern for kind, pattern in found.items()}


def search(rules, text):
    for kind, pattern in rules.items():
        match = re.search(pattern, text)
        if match:
            yield kind, text.count('\n', 0, match.start()) + 1


def comments(name, text):
    """Blank everything but comments, keeping line numbers."""
    mark = r'(?:^|\s)(?://|/?\*+(?!/)|<!--)(.*)' if Path(name).suffix in {'.js', '.mjs', '.css', '.html'} else r'(?:^|\s)#(.*)'
    return '\n'.join(m[1] if (m := re.search(mark, line)) else '' for line in text.splitlines())


def long_comment(text):
    run, code = 0, False
    for number, line in enumerate(text.splitlines(), 1):
        if re.match(r'\s*(?://|#(?!!))', line):
            run += 1
            if run > (COMMENT if code else HEADER):
                return number
        else:
            run = 0
            code = code or bool(line.strip()) and not line.startswith('#!')
    return None


def location(data):
    """True if a photo records where it was taken."""
    start = data.find(b'Exif\0\0')
    tiff = data[start + 6:] if start >= 0 else data[data.find(b'eXIf') + 4:] if b'eXIf' in data[:65536] else b''
    order = {b'II': '<', b'MM': '>'}.get(tiff[:2])
    if order:
        try:
            at, = struct.unpack_from(order + 'I', tiff, 4)
            count, = struct.unpack_from(order + 'H', tiff, at)
            if any(struct.unpack_from(order + 'H', tiff, at + 2 + 12 * i)[0] == 0x8825 for i in range(count)):
                return True
        except struct.error:
            pass
    return b'GPSLatitude' in data


def scan(name, data, local=None):
    """List the problems in one file."""
    path, found = Path(name), []
    if path.suffix.lower() in SECRET_FILES or path.name.startswith('.env'):
        return [f'{name}: keep keys, environment files and logs outside Git']
    if name in SELF:
        return []
    if path.suffix not in TEXT:
        # Bakes and archives can record the folder they were made in.
        binary = {'personal folder': r'(?i)[a-z]:[\\/]users[\\/][\w.-]{2,}[\\/]|/(?:home|Users)/[\w.-]{2,}/'}
        text = data.decode('latin-1')
        found += [f'{name}: {kind}' for kind, _ in search({**binary, **(local or {})}, text)]
        if path.suffix.lower() in IMAGE and location(data):
            found.append(f'{name}: photo location')
        return found
    text = data.decode('utf-8', 'replace').replace('\r\n', '\n')
    found += [f'{name}:{line}: {kind}' for kind, line in search({**PRIVATE, **(local or {})}, text)]
    prose = path.suffix == '.md'
    if (prose or path.suffix in CODE) and not name.startswith(HISTORY_FREE):
        body = text if prose else comments(name, text)
        found += [f'{name}:{line}: {kind}. Put history in the commit or pull request' for kind, line in search(HISTORY, body)]
    if prose and not name.startswith(HISTORY_FREE):
        count, limit = len(text.split()), LONG.get(name, WORDS)
        if count > limit:
            found.append(f'{name}: {count} words, limit {limit}. Trim it before adding more')
    elif path.suffix in {'.js', '.mjs', '.py'} and (line := long_comment(text)):
        found.append(f'{name}:{line}: long comment. Say how the code works now in a few lines')
    return found


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, check=True, capture_output=True).stdout


def tree(names):
    local = local_details()
    return [p for name in sorted(names) if (ROOT / name).is_file()
            for p in scan(name, (ROOT / name).read_bytes(), local)]


def staged():
    names = git('diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR').decode().split('\0')[:-1]
    local = local_details()
    return [p for name in names for p in scan(name, git('show', ':' + name), local)]


def message(text):
    return [f'line {line}: {kind}' for kind, line in search({**PRIVATE, **local_details()}, text)]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--staged', action='store_true')
    parser.add_argument('--message', metavar='FILE')
    args = parser.parse_args()
    if args.message:
        raw = sys.stdin.buffer.read() if args.message == '-' else Path(args.message).read_bytes()
        problems = message(raw.decode('utf-8', 'replace'))
    elif args.staged:
        problems = staged()
    else:
        files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
        problems = tree(set(files.decode().split('\0')[:-1]))
    if problems:
        raise SystemExit('\n'.join(problems))
    print('No personal details or narrative history found')
