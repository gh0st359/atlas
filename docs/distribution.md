# Release builds and publisher signing

Atlas is proprietary. The public source is available under the [Atlas license](../LICENSE). A GitHub draft is visible to collaborators with write access only. The build and verification workflows leave publication to the owner. No workflow changes repository visibility.

## Launch the 1.2.1 preview

The [1.2.1 release workflow](../.github/workflows/launch-1.2.1.yml) is a one-time exception for this preview. Making the repository public triggers it. An owner can also run it from Actions on public main. It checks the repository, source tag, existing draft and original native build before resuming the failed jobs. GitHub permits reruns for 30 days after a workflow's initial run.

The workflow verifies the twelve packages, exercises the extracted CLI archives, pins the checksums and tests installation on Apple Silicon. Once those checks pass, it publishes the pinned draft as an early-access prerelease with signing warnings, updates the download links on main and checks them without credentials. If a check fails before publication, review the failed job in Actions. The launcher refuses to replace a conflicting package or publish another revision. It requires permission to run workflows and push the checksums and documentation to main.

## Build a version

1. Set the package and lockfile version together with `npm version X.Y.Z --no-git-tag-version`. Check `atlas --version`, Desktop → Settings and the installer version. Push the tested commit to main.
2. Run **Atlas native builds** on main. The default builds use ad-hoc Mac signing and no Windows publisher certificate. The two signing inputs are separate so the absence of one identity never silently downgrades the other.
3. Review all four results. Starting in 1.0 the workflow exercises the installed Windows app, the app copied from each Mac DMG and the extracted Linux AppImage. It also tests the portable CLI in a real terminal on Linux and Mac.
4. Run **Verify extracted CLI archives** with the native build run ID. This checks launchers, native key storage, a document round trip and a repair with undo. Then run **Verify desktop and CLI packages** using that same ID. Check the draft contains the twelve expected files and SHA256SUMS. If an attachment cannot be uploaded, download and verify all twelve files and include the complete checksum list in the release body as in [1.2.0](releases/1.2.0.md#sha256sums). The verifier requires an exact match either way. Use a new patch number for rebuilt packages so earlier downloads stay distinguishable.
5. For a signed general release, run on clean consumer machines after downloading through a browser. Verify each signature, checksum, install, update, uninstall, first-run setup and saved session. The owner controls publication and licensing. For early access use a GitHub prerelease, with any missing publisher signatures disclosed next to the downloads.

## Direct uploads to a private draft

The three build and verification workflows accept an optional numeric `draft_id`. Use it when you want to avoid storing an additional copy in GitHub Actions. Leave it blank to use regular workflow artifacts.

1. Create an unpublished release named **Atlas X.Y.Z** with tag `vX.Y.Z` and the full 40-character source SHA on main as its target. The draft must exist before the build starts.
2. Supply its ID to **Atlas native builds**. Each runner checks that the name, version and revision match, uploads its three tested files, and compares byte sizes and SHA-256 hashes with GitHub. A file with a different digest stops the job. Partial drafts are incomplete.
3. Once all four jobs pass, supply the build run ID and the same draft ID to **Verify desktop and CLI packages** and **Verify extracted CLI archives**. The collector downloads all twelve files, verifies each one and adds `SHA256SUMS`. The CLI workflow checks each native download before extracting and running it. The workflows require write access to read private drafts. They use the repository token only for the corresponding release operations, with checkout credential persistence disabled.
4. Pin the checksum list under `docs/releases/` and run the checks below. Leave publication to the owner.

## Publisher builds

Configure encrypted GitHub Actions secrets in a protected repository. Never commit identities or print them in logs. Limit the right to change workflows and main to trusted maintainers. Credentials are only passed to the requested signing steps.

- **Apple** requires `MAC_CSC_LINK` (base64-encoded Developer ID Application .p12 including its private key), `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`. Set the Apple input. The builder signs with hardened runtime and notarizes the app. The workflow submits the signed disk image to Apple's notary service and staples the result. It checks both tickets and requires Gatekeeper to accept the app and disk image.
- **Windows** requires a compatible signing identity in `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD`. Set the Windows input. The workflow requires a valid Authenticode signature on the installed payload and the installer. A hardware-backed signing service may require a different integration.
- **Linux** packages ship with SHA-256 checksums. The checksum detects a damaged download. Authenticate its source separately.

Do not distribute a private testing build as publisher signed. A successful direct launch on a build runner cannot establish how a separately downloaded application will be treated under each user's device policy.

## Check a private draft

Push the lightweight version tag at the commit that passed the native workflow. For example, Atlas 1.1.1 uses tag `v1.1.1` on `66bb7aa`. Keep the draft pointed at the complete build SHA. If GitHub restricts draft creation for a past workflow revision, create a draft named **Atlas X.Y.Z** at that SHA, then run **Verify desktop and CLI packages** again. It checks existing files and refuses to overwrite a conflicting digest.

Keep the verified SHA256SUMS under `docs/releases/X.Y.Z-SHA256SUMS`. With GitHub CLI authenticated, run the verifier from the current maintenance checkout. Substitute the appropriate version and native build ID.

```sh
node scripts/verify-release.mjs --version 1.1.1 --build 49696778307
```

This checks the target revision, Git tag, four successful native jobs, all twelve expected package names and hashes, and either the hash of SHA256SUMS or the exact inline manifest. Add `--publisher` to require the Apple notarization and Windows signing jobs as well. The 1.1.1 preview fails the publisher check. A downloaded file can be checked offline against the repository copy of the manifest.

```sh
node scripts/verify-release.mjs --version 1.1.1 --file ~/Downloads/Atlas-1.1.1-mac-arm64.dmg
```

The manual **Check the Mac download and local installer** workflow accepts a version like `1.1.1`. It downloads the Apple Silicon disk image and portable CLI directly from the matching draft or release, checks their pinned hashes and tests the source installer, the mounted copy and the CLI separately. The Sequoia input selects macOS 15 for testing on an earlier OS. Enable its publisher input only for a Developer ID build.

## Local Mac source kit

From a checkout with the version tag, run `bash scripts/mac-source-kit.sh 1.2.1`. This needs Git, Node.js, zip, unzip and tar. It checks the tagged package version and includes the exact tagged source, the local install script and a Finder launcher. The ZIP is written to `release/1.2.1/`. This is a source distribution. Test installation on macOS before making claims about compatibility or signing.

## Public download check

[Check public Atlas downloads](../.github/workflows/public-downloads.yml) runs when the repository becomes public. A maintainer can rerun it on main after publishing a new preview. It uses the packaged version in `docs/releases/current`, requests the release page and all download URLs without GitHub credentials and checks each file against the manifest committed on main. Update the version file and README download links together when the release and its checksums are available. No downloaded executable runs during this check.

On Linux with Bash, Node.js, curl and sha256sum installed, run `bash scripts/check-public-downloads.sh`. This downloads all twelve packages, one at a time. It uses a temporary directory and removes each file after verification.
