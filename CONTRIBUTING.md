# Contributing

Start with the [local setup](README.md#run-locally). Use a focused branch and describe the change, the affected renderer and the checks you ran. For a visual change, include a matched view from the viewer with the same weather and camera.

## Before submitting

1. In `web`, run `npm run check` and `npm run build`. Use `npm run format` to fix formatting and review its diff.
2. Run `npm test`, `npm run smoke` and the [viewer checks](web/README.md). Try the desktop and portable paths.
3. For new props, check their support, deck clearance, scale, silhouette and collision bounds from eye level. Check repeating assets at the bow and stern too.
4. List any new assets, their source and redistribution terms in [THIRD_PARTY.md](THIRD_PARTY.md). Cite historical evidence by link and describe uncertainties.
5. For controls, text, sound or motion, follow the [accessibility checks](.github/ACCESSIBILITY.md#contributing-accessible-changes).
6. Run `git config core.hooksPath .githooks` once per clone. It stops personal details and narrative history before a commit. Describe what changed and why in the commit or pull request, not in documents or comments.
7. Check `git status --short` and `git diff --cached --stat`. Keep generated builds, private assets, cache directories and credentials local.

A useful bug report includes the browser, GPU or device, renderer query, viewpoint, steps, expected behaviour and actual result. A screenshot from the viewer can help locate geometry problems.


## Review workflow

Read the [community guidelines](.github/CODE_OF_CONDUCT.md). Discuss large changes or historical interpretations in Discussions first. Fork the repository if needed, branch from current main and open a pull request against main. Link the issue, explain tradeoffs, list untested devices and respond to review with small commits. Use the [security policy](.github/SECURITY.md) for sensitive problems.

In web, start with npm ci and python -B qa/paths.py. After building, run python -B serve.py --check. For WebGPU changes run node qa/browser.mjs standard on a machine with Chrome. Review the [prop sheets](web/qa/props.md) for model changes. Include a reverse angle and a profile with the supporting furniture visible. For shared geometry regenerate the [portable assets](scripts/aboard/README.md). Check the staged diff for stale bakes, personal details and unrelated changes.

Contribute only work you can offer under the project license or clearly documented compatible terms. A pull request should include a test for the defect where practical. See the [maintainer guide](docs/MAINTAINERS.md) for CI and visual baseline policy.
