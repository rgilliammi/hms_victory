"""Check the private reference catalogue in place without loading training or review images."""
from argparse import ArgumentParser
from collections import Counter
import csv
import hashlib
from pathlib import Path


def inventory(root):
    root = root.resolve(strict=True)
    assets, counts, errors = Counter(), Counter(), []
    with (root / "catalogue.csv").open(encoding="utf-8-sig", newline="") as stream:
        table = csv.DictReader(stream)
        for row in table:
            kind = row["kind"]
            assets[kind] += 1
            if kind == "source video":
                counts["external video records"] += 1
                continue
            relative = Path(row["path"])
            if relative.is_absolute() or ".." in relative.parts:
                errors.append(f"Outside library at line {table.line_num}")
                continue
            path = (root / relative).resolve()
            if not path.is_relative_to(root):
                errors.append(f"Outside library at line {table.line_num}")
                continue
            if kind == "camera model":
                if not path.is_dir() or not any(
                    all((model.parent / name).is_file() for name in ("cameras.bin", "points3D.bin"))
                    for model in path.rglob("images.bin")
                ):
                    errors.append(f"Incomplete camera model at line {table.line_num}")
                else:
                    counts["sparse model directories"] += 1
                continue
            marker = kind == "record" and path.name == ".victory-capture"
            if not path.is_file() or (not marker and not path.stat().st_size):
                errors.append(f"Missing or empty {kind} at line {table.line_num}")
                continue
            counts["files"] += 1
            if row["sha256"]:
                with path.open("rb") as stream:
                    digest = hashlib.file_digest(stream, "sha256").hexdigest()
                if digest != row["sha256"].lower():
                    errors.append(f"Digest mismatch at line {table.line_num}")
                else:
                    counts["matching digests"] += 1
            if kind == "video still" and row["family"] == "video-2017":
                counts["held-out stills"] += 1
            if "render" in kind:
                counts["renders excluded from evidence"] += 1
    return assets, counts, errors


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("library", type=Path)
    assets, counts, errors = inventory(cli.parse_args().library)
    print(sum(assets.values()), "records")
    for category in (assets, counts):
        for label, number in category.most_common():
            print(f"{number:6}  {label}")
    for message in errors:
        print(message)
    if errors or not assets:
        raise SystemExit(1)
