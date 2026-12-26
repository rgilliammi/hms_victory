#!/bin/sh
set -eu
cd -P -- "$(dirname -- "$0")"
exec python3 -B web/serve.py "$@"
