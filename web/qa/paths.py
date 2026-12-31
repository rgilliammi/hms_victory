"""Validate the public tree on both case-sensitive and insensitive systems."""
from pathlib import Path
import re
import subprocess
import unicodedata

import hygiene

root = Path(__file__).resolve().parents[2]


def git_files():
    # This check also works before the first commit.
    data = subprocess.check_output(
        ['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
        cwd=root,
    )
    return set(data.decode('utf-8').rstrip('\0').split('\0'))


def check(files):
    errors = []
    seen = {}
    readme = (root / "README.md").read_text(encoding="utf-8")
    gallery = set(re.findall(r"\]\((docs/images/[^)]+)\)", readme))
    for name in sorted(files):
        path = Path(name)
        if name.startswith('docs/images/') and name not in gallery:
            errors.append(f'Unlinked README media: {name}')
        if (path.suffix.lower() in {'.mp4', '.webm', '.mov', '.avi', '.gif'}
                and name != 'docs/images/underway.gif'):
            errors.append(f'Keep capture media outside Git: {name}')
        if {'renders', 'comparisons', 'captures'} & set(path.parts[:-1]):
            errors.append(f'Keep temporary capture directories outside Git: {name}')
        for part in path.parts:
            if (re.search(r'[<>:"\\|?*\x00-\x1f]', part) or part.endswith((' ', '.'))
                    or re.fullmatch(r'(?i:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])', part.split('.')[0].rstrip())):
                errors.append(f'Non-portable filename: {name}')
        for item in (path, *path.parents):
            key = unicodedata.normalize('NFC', item.as_posix()).casefold()
            original = seen.setdefault(key, item)
            if original != item:
                errors.append(f'Path collision: {original} and {item}')
        if not (root / path).is_file():
            errors.append(f'Missing file: {name}')
            continue
        if path.suffix not in {'.js', '.mjs', '.md'}:
            continue
        text = (root / path).read_text(encoding='utf-8')
        if path.suffix == '.md':
            targets = re.findall(r'\]\(([^)]+)\)', text)
        else:
            targets = re.findall(
                r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](\.\.?/[^'"]+)['"]""", text)
            # Files opened beside a module must be in Git too. Folders, packages and build output are not.
            targets += [
                target for target in re.findall(
                    r"""new URL\(\s*['"](\.\.?/[^'"]+)['"]\s*,\s*import\.meta\.url""", text)
                if not target.endswith('/') and not {'dist', 'node_modules'} & set(target.split('/'))
            ]
        for target in targets:
            if target.startswith(('https://', 'http://', 'mailto:', '#')):
                continue
            local = re.split('[?#]', target)[0]
            # Vite loads this exporter as web/src/__fitted_export.js.
            parent = Path('web/src') if name == 'scripts/aboard/prepare.mjs' else path.parent
            parts = list(parent.parts)
            for component in local.split('/'):
                if component == '..' and parts:
                    parts.pop()
                elif component != '.':
                    parts.append(component)
            if '/'.join(parts) not in files:
                errors.append(f'{name} refers to an absent or mis-cased file: {target}')
    if errors:
        raise SystemExit('\n'.join(errors))


if __name__ == '__main__':
    names = git_files()
    check(names)
    problems = hygiene.tree(names)
    if problems:
        raise SystemExit('\n'.join(problems))
    print(f'Checked {len(names)} Git paths, local document links, relative JS imports, personal details and narrative history')
