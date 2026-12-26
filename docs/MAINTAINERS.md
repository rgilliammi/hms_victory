# Maintaining the viewer

## First publication

Keep the repository private until distribution rights and the staged file list are reviewed. After the first authorized push to main, check Actions → Viewer checks, then inspect Insights → Dependency graph → Dependabot. A badge can show no status until the first run.

Viewer CI combines the three operating system jobs and, on public repositories, CodeQL and pull request dependency review. The latter rejects newly introduced high or critical advisories. Chrome runs the portable and miniature tests on Linux and Windows. Use the full WebGPU smoke test locally for desktop changes. A regression screenshot is retained for seven days on failed frame checks.

Where supported, create an active default branch ruleset requiring pull requests, an up-to-date **Viewer CI** check from GitHub Actions, resolved conversations, blocked force pushes and deletion protection. Enable private vulnerability reports, secret scanning and push protection when available. Avoid duplicating advanced CodeQL with default setup.

## Automated updates

Dependabot checks web/npm and GitHub Actions weekly. After Viewer checks succeeds on a pull request, a separate workflow on the default branch verifies the run, successful gate, repository, author, branch and exact head SHA before requesting a squash merge. This includes major updates. GitHub policy can still block a merge. It does not need GitHub’s optional native auto-merge setting or a personal token.

The merge job must never check out PR code, download artifacts or import PR-controlled scripts. Keep Actions pinned by full commit. To pause merges, disable **Merge verified dependency updates** in Actions. To test, inspect a Dependabot PR and compare its head SHA to the passing run. Human and fork PRs must stay open. Merges performed with the workflow token generally do not start another push workflow.

## Visual changes

Use the [review sheets](../web/qa/props.md). The portable baseline in web/qa/frame.mjs measures a coarse luminance grid at four stops. For intentional changes, inspect the actual frames first, repeat across runs, and explain every baseline change. Never update expected values automatically from a failing build.
