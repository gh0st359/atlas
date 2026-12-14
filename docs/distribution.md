# Private builds and publisher signing

Atlas is proprietary. Keep source access private. A GitHub draft is visible to collaborators with write access only. These workflows never publish a release or change repository visibility.

## Build a version

1. Set the package and lockfile version together with `npm version X.Y.Z --no-git-tag-version`. Check `atlas --version`, Desktop → Settings and the installer version. Push the tested commit to main.
2. Run **Atlas native builds** on main. The default builds use ad-hoc Mac signing and no Windows publisher certificate. The two signing inputs are separate so the absence of one identity never silently downgrades the other.
3. Review all four results. Starting in 1.0 the workflow exercises the installed Windows app, the app copied from each Mac DMG and the extracted Linux AppImage. It also tests the portable CLI in a real terminal on Linux and Mac.
4. Run **Verify extracted CLI archives** with the native build run ID. This checks launchers, native key storage, a document round trip and a repair with undo. Then run **Collect private desktop packages** using that same ID. Check the draft contains the twelve expected files and SHA256SUMS. Use a new patch number for rebuilt packages so earlier downloads stay distinguishable.
5. For a public launch, run on clean consumer machines after downloading through a browser. Verify each signature, checksum, install, update, uninstall, first-run setup and saved session. The owner controls publication and licensing. Keep the private repository private when distributing binaries.

## Publisher builds

Configure encrypted GitHub Actions secrets in a protected repository. Never commit identities or print them in logs. Limit the right to change workflows and main to trusted maintainers. Credentials are only passed to the requested signing steps.

- **Apple** requires `MAC_CSC_LINK` (base64-encoded Developer ID Application .p12 including its private key), `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`. Set the Apple input. The builder signs with hardened runtime and notarizes the app. The workflow submits the signed disk image to Apple's notary service and staples the result. It checks both tickets and requires Gatekeeper to accept the app and disk image.
- **Windows** requires a compatible signing identity in `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD`. Set the Windows input. The workflow requires a valid Authenticode signature on the installed payload and the installer. A hardware-backed signing service may require a different integration.
- **Linux** packages ship with SHA-256 checksums. The checksum detects a damaged download. Authenticate its source separately.

Do not distribute a private testing build as publisher signed. A successful direct launch on a build runner cannot establish how a separately downloaded application will be treated under each user's device policy.
