# Reporting a vulnerability

Please use [private vulnerability reporting](https://github.com/rgilliammi/hms_victory/security/advisories/new) when available. While this repository is private, contact the repository owner through your existing private collaboration channel. Avoid public issues for sensitive reports.

Include the affected revision, operating system, browser, local server flags and minimal reproduction steps. Redact credentials, certificates and personal paths. Security fixes target the latest main branch.

The launcher is a development server. Keep it on loopback unless testing on a trusted network. For public hosting, serve only the built web/dist directory over HTTPS.
