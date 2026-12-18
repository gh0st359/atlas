#!/usr/bin/env bash
# Exercise the same unauthenticated download URLs used by the README.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(cat docs/releases/current)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
repo=https://github.com/gh0st359/atlas
base="$repo/releases/download/v$version"
sums="docs/releases/$version-SHA256SUMS"
test -s "$sums"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

fetch() {
  curl -q --fail --silent --show-error --location \
    --proto '=https' --proto-redir '=https' --max-time 180 \
    --retry 4 --retry-all-errors --retry-delay 5 --output "$2" "$1"
}
fetch "$repo/releases/tag/v$version" "$tmp/preview.html"
fetch "https://api.github.com/repos/gh0st359/atlas/releases/tags/v$version" "$tmp/release.json"
node --input-type=module - "$version" "$tmp/release.json" "$sums" <<'JS'
import { readFileSync } from "node:fs";
import { strictEqual } from "node:assert";
import { manifest } from "./scripts/verify-release.mjs";
const [version,metadata,sums]=process.argv.slice(2);
const release=JSON.parse(readFileSync(metadata,"utf8"));
strictEqual(release.draft,false);
strictEqual(manifest(version,release),readFileSync(sums,"utf8"));
JS
if node -e 'process.exit(require(process.argv[1]).assets.some(a=>a.name==="SHA256SUMS")?0:1)' "$tmp/release.json"; then
  fetch "$base/SHA256SUMS" "$tmp/SHA256SUMS"
  cmp "$sums" "$tmp/SHA256SUMS"
fi
node --input-type=module - "$version" "$sums" <<'JS'
import { readFileSync } from "node:fs";
import { deepStrictEqual, match } from "node:assert/strict";
import { expected } from "./scripts/verify-release.mjs";
const [version, path] = process.argv.slice(2);
const rows = readFileSync(path, "utf8").trimEnd().split("\n");
for (const row of rows) match(row, /^[a-f0-9]{64}  [a-zA-Z0-9._-]+$/);
deepStrictEqual(rows.map(row => row.slice(66)).sort(), expected(version));
JS
while read -r hash name; do
  fetch "$base/$name" "$tmp/$name"
  printf '%s  %s\n' "$hash" "$tmp/$name" | sha256sum --check
  rm -f "$tmp/$name"
done < "$sums"
echo "Atlas $version and all twelve packages are publicly downloadable and match the pinned hashes."
