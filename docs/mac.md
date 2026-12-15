# Installing Atlas on a Mac

Use the **arm64** build for Apple Silicon (M-series chips), and **x64** for Intel. Check the version on the download page. Avoid the 0.4.0 disk images. Those applications were packaged without re-signing the modified Electron bundle.

## Private testing

Check the DMG against the release's SHA256SUMS using `shasum -a 256 Atlas-*-mac-*.dmg` in the download folder. Open the disk image, drag Atlas to Applications, then launch the installed copy. If the checksum differs, delete the download. If the Mac reports damage, stop there. Do not disable Gatekeeper or remove quarantine flags.

Private builds starting with 0.8.1 have a local (ad-hoc) code signature for integrity. Apple does not verify the publisher of these builds and Gatekeeper can still block downloads. The public release needs Developer ID signing and notarization.

## Install from the private repository

With Git access to the repository, npm and Node.js 24, you can build the same version locally. This command creates a new folder named atlas-1.1.0 in your current directory. It runs the installer only if the clone succeeds.

```sh
git clone --depth 1 --branch v1.1.0 https://github.com/gh0st359/atlas.git atlas-1.1.0 && bash atlas-1.1.0/scripts/install-mac.sh
```

Starting with 1.0, the script builds and verifies a local copy under **Home → Applications** with the version in its name. It refuses to overwrite an existing install. For earlier source revisions run `npm ci && npx install-electron --no && npm run desktop`. For the CLI, run `npm install --global git+https://github.com/gh0st359/atlas.git#v1.1.0` and start `atlas`.

## Verification

For Atlas 1.0.0, a [macOS 15 Apple Silicon runner](https://github.com/gh0st359/atlas/actions/runs/49327667202) downloaded the actual DMG and CLI archive from GitHub. It checked both files against the [versioned checksums](releases/1.0.0-SHA256SUMS). Both the app copied out of the DMG and the locally built app passed the desktop tests. The portable CLI passed the Keychain, terminal and streaming tests. This automated download does not reproduce browser quarantine or establish Apple publisher trust.

Native CI verifies the disk image checksum, mounts read-only, copies Atlas to a path with spaces, unmounts, checks the version, CPU and nested code signatures, then runs the desktop acceptance suite against that copy. The publisher build also requires Gatekeeper and notarization checks.
