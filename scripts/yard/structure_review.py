"""Record geometry probes and reject a known-fault control before promotion."""
import argparse
import json
from pathlib import Path
import numpy as np

from openings import audit
from slings import Frame, stations


def measure_shell(source, original=False):
    meta = json.loads((source / "shell.json").read_bytes())
    result = audit(source)
    frame = Frame(source)
    if original:
        # Reconstruct the old endpoints from the authored ropes. These are
        # diagnostic, not the fitted endpoints in a later viewer export.
        lines = stations(original=True)
        feet = np.array([row[2] for row in lines])
        eyes = np.array([row[3] for row in lines])
        d, _, _, end = frame.cast(feet, eyes)
        result["too_long_100mm"] = int(np.sum(end > d + .10))
    else:
        leads, hangers = meta["slings"], meta["pendants"]
        if len(leads) != 160 or len(hangers) != 27:
            raise ValueError("Missing rope or lantern assembly")
        frame.verify([(v["key"],v["corner"],v["foot"]) for v in leads],
                     [v["eye"] for v in leads])
        frame.verify([(None,None,v["foot"]) for v in hangers],
                     [v["eye"] for v in hangers], .009)
        feet = [v["foot"] for v in leads]
        result["hangers"] = len(hangers)
    free, sleeves = frame.bores(feet)
    result.update(free=int(free.sum()), lined=int(sleeves.sum()), stations=len(feet))
    result["failed"] = [name for name, test in result["tests"].items() if not test["ok"]]
    result["passed"] = not result["failed"] and bool((free & sleeves).all())
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("shell",type=Path)
    parser.add_argument("--original",type=Path,help="Original, before opening the hatches and boring the boards")
    parser.add_argument("--output",type=Path,required=True)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error("Use a private folder outside the checkout")
    result = {}
    if args.original:
        old = result["original"] = measure_shell(args.original, True)
        if not old["failed"] or old["free"] == old["stations"] or not old["too_long_100mm"]:
            raise ValueError("Negative control no longer reproduces the old defects")
    now = result["current"] = measure_shell(args.shell)
    with args.output.open("x",encoding="utf8") as dest:
        json.dump(result,dest,indent=2,allow_nan=False)
    for key, row in result.items():
        print(key,len(row["failed"]), "of",len(row["tests"]),"checks failed",
              row["free"],"open bores",row["lined"],"sleeves")
    if not now["passed"]:
        raise SystemExit("Failed structural checks")
