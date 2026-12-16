#!/bin/bash
# Test the image a user actually receives, independently of the staging directory.
set -euo pipefail
file=$1
version=$2
kind=$3
dir=$(mktemp -d)
mount="$dir/volume"
mkdir "$mount"
trap 'if mount | grep -Fq " on $mount ("; then hdiutil detach "$mount" || exit 1; fi; rm -rf "$dir"' EXIT
shasum -a 256 "$file"
hdiutil verify "$file"
hdiutil attach -readonly -nobrowse -mountpoint "$mount" "$file"
app="$dir/User Apps/Atlas.app"
mkdir "$dir/User Apps"
ditto "$mount/Atlas.app" "$app"
hdiutil detach "$mount"
actual=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")
[[ "$version" == "$actual" ]]
binary="$app/Contents/MacOS/Atlas"
lipo "$binary" -verify_arch "$(uname -m)"
if [[ "$kind" == diagnose ]]; then
  codesign --verify --deep --strict --verbose=2 "$app" || echo "Invalid bundle signature"
  spctl --assess --type execute --verbose=4 "$app" || echo "Gatekeeper assessment failed"
  exit 0
fi
codesign --verify --deep --strict "$app"
codesign -dv "$app"
if [[ "$kind" == developer-id ]]; then
  xcrun stapler validate "$app"
  spctl --assess --type execute --verbose=4 "$app"
  xcrun stapler validate "$file"
  spctl --assess --type open --context context:primary-signature --verbose=4 "$file"
else
  codesign -dv "$app" 2>&1 | grep 'Signature=adhoc'
  echo "Ad-hoc signature. No Apple publisher identity or notarization."
fi
ATLAS_EXEC="$binary" node test/desktop.js
