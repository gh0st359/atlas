# Installing Atlas on a Mac

Use the **arm64** build for Apple Silicon (M-series chips), and **x64** for Intel. Check the version on the download page. Avoid the 0.4.0 disk images. Those applications were packaged without re-signing the modified Electron bundle.

## Early access

Check the DMG against the release's SHA256SUMS using `shasum -a 256 Atlas-*-mac-*.dmg` in the download folder. Open the disk image, drag Atlas to Applications, then launch the installed copy. If the checksum differs, delete the download. If the Mac reports damage, stop there. Do not disable Gatekeeper or remove quarantine flags.

**Atlas 1.2.1 uses an ad-hoc signature.** Apple has not notarized this preview. Gatekeeper can block the download. The local build below is available if you have reviewed the source and trust it.

## Install the 1.2.1 source kit

The kit contains the source and an installer for Apple Silicon and Intel Macs. It needs Node.js 24 with npm and internet access to download dependencies. Unzip **Atlas-1.2.1-Mac-Source.zip**, review **Read Me.txt** and the included scripts, then open **Install Atlas.command**. This builds, verifies and opens **~/Applications/Atlas 1.2.1.app**. The installer stops if that destination exists. Keep your previous copy until you have checked the new app.

If you have a repository checkout, you can generate this kit with `bash scripts/mac-source-kit.sh 1.2.1`. Without the kit, use the command below.

## Build from the tagged source

With Git access to the repository, npm and Node.js 24, you can build Atlas 1.2.1 locally, including the new permissions menu and Keychain changes. This command creates a new folder named atlas-1.2.1 in your current directory. It runs the installer only if the clone succeeds.

```sh
git clone --depth 1 --branch v1.2.1 https://github.com/gh0st359/atlas.git atlas-1.2.1 && bash atlas-1.2.1/scripts/install-mac.sh
```

Starting with 1.0, the script builds and verifies a local copy under **Home → Applications** with the version in its name. It refuses to overwrite an existing install. For earlier source revisions run `npm ci && npx install-electron --no && npm run desktop`. For the CLI, run `npm install --global git+https://github.com/gh0st359/atlas.git#v1.2.1` and start `atlas`.

## Verification

For Atlas 1.1.1, a [macOS 15 Apple Silicon runner](https://github.com/gh0st359/atlas/actions/runs/49698447643) downloaded the actual DMG and CLI archive from GitHub. It checked both files against the [versioned checksums](releases/1.1.1-SHA256SUMS). Both the app copied out of the DMG and the locally built app passed the desktop tests. The portable CLI passed the Keychain, terminal and streaming tests. This automated download does not reproduce browser quarantine or establish Apple publisher trust.

Native CI verifies the disk image checksum, mounts read-only, copies Atlas to a path with spaces, unmounts, checks the version, CPU and nested code signatures, then runs the desktop acceptance suite against that copy. The publisher build also requires Gatekeeper and notarization checks.
