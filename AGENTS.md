# Working on HMS Victory

## Project layout

- Work in the existing viewer. Preserve the desktop WebGPU path, portable WebGL 2 path and exterior preview.
- Edit web/src and web/public. Vite generates web/dist. Avoid hand edits to bundles or files under node_modules.
- Coordinates are in metres. X increases toward the bow, Y is up and Z spans the beam. Keep exported geometry, collision fields and portable data aligned.

## Checks

From `web`, install with `npm ci` when needed. Run `python -B qa/paths.py`, `npm run check`, `npm run build`, `npm test`, `python -B serve.py --check` and `npm run smoke`. Use `python3` on Linux. See [viewer checks](web/README.md) for browser prerequisites and desktop testing.

Exercise both `?render=standard` and `?render=aboard` after shared changes. Check a broadside, a cabin, a gun deck and a route between decks. For rendering changes, record the camera, lighting, device and viewport. Distinguish simulated inputs from tests on physical devices.

## Assets

Use a new output directory for bakes. Keep hand-edited masters intact. Document input sources and licenses in THIRD_PARTY.md before adding external assets. Keep machine-specific data, credentials, local builds and unpublished assets out of Git. Only publish images rendered from the project in docs/images.

Preserve the launcher and existing controls. Do not publish releases, push branches or change network exposure without the maintainer’s request.

## Render storage

Use a single dedicated scratch parent outside the checkout for comparisons. Put runs side by side and use the shared capture writer for new QA scripts. Reuse the normal build directory. Avoid copying whole builds for each iteration.

Before finishing, verify retained gallery links and report the size of remaining captures. Remove your own disposable frames, test movies and superseded comparisons from this task. Keep original references, masters and requested deliverables separate. Never prune other work by age or filename alone.

Keep only the two newest generated review sets under the shared parent and expire them at 14 days. Set one fresh VICTORY_REVIEW_SET ID for the entire comparison, including its inputs, timing runs, gallery and videos. Use the same parent across reviews. Put original references, hand-edited files and permanent deliverables outside those sets. Only the shared writer's verified manifests authorize automatic removal. Leave legacy, unmarked, modified and active work alone.
