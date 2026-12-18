#!/bin/bash
# Build a source kit with no dependency on GitHub access during installation.
set -euo pipefail
cd "$(dirname "$0")/.."
version=${1:-$(node -p 'require("./package.json").version')}
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
revision=$(git rev-parse --verify "refs/tags/v$version^{commit}")
output="$PWD/release/$version"
file="$output/Atlas-$version-Mac-Source.zip"
mkdir -p "$output"
[[ ! -e "$file" ]] || { echo "Kit already exists at $file" >&2; exit 1; }
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
name="Atlas $version"
mkdir -p "$temp/$name/source"
git archive "$revision" | tar -xf - -C "$temp/$name/source"
actual=$(cd "$temp/$name/source" && node -p 'require("./package.json").version')
[[ "$actual" == "$version" ]]
cp scripts/mac-launcher.command "$temp/$name/Install Atlas.command"
chmod 755 "$temp/$name/Install Atlas.command"
cat >"$temp/$name/Read Me.txt" <<EOF
Atlas $version for Mac · Local source installer
Source revision $revision

This kit builds the early-access app on your Mac. It includes the source code
and lockfile. Installation needs Node.js 24 with npm and an internet connection
to download dependencies. No GitHub login is required. Review the source and
the proprietary license in the source folder before installation.

Open Install Atlas.command. You can also run the following from Terminal in
this unzipped folder after reviewing the included scripts.

bash "Install Atlas.command"

Atlas installs under your home folder in Applications as Atlas $version.app.
The installer verifies the local ad-hoc signature. Apple has not notarized
this build. Keep macOS protections on. An existing install is left in place.
EOF
(cd "$temp" && zip -qr "$file" "$name")
unzip -tq "$file"
printf '%s\n' "$file"
