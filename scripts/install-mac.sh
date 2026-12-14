#!/bin/bash
# Local source installation for private testers who have checked out Atlas.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname -s)" == Darwin ]] || { echo "Run this on a Mac." >&2; exit 1; }
version=$(node -p "require('./package.json').version")
dest="$HOME/Applications/Atlas $version.app"
[[ ! -e "$dest" ]] || { echo "Already installed at $dest" >&2; exit 1; }
npm ci
npx install-electron --no
npm run package -- --dir -c.mac.identity=- -c.mac.hardenedRuntime=false
origin=release/mac/Atlas.app
if [[ "$(node -p process.arch)" == arm64 ]]; then origin=release/mac-arm64/Atlas.app; fi
codesign --verify --deep --strict "$origin"
mkdir -p "$HOME/Applications"
ditto "$origin" "$dest"
codesign --verify --deep --strict "$dest"
echo "Atlas $version installed at $dest"
