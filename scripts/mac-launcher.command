#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
[[ "$(uname -s)" == Darwin ]] || { echo "This installer runs on macOS." >&2; exit 1; }
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null || ! command -v npm >/dev/null || ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number); process.exit(major>22||major===22&&minor>=19?0:1)'; then
  echo "Install Node.js 24 with npm from https://nodejs.org and reopen this installer." >&2
  exit 1
fi
version=$(node -p 'require("./source/package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
echo "Building Atlas $version in your home account. This may take a few minutes."
bash source/scripts/install-mac.sh
open "$HOME/Applications/Atlas $version.app"
