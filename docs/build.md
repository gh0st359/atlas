# Build Atlas locally

Use a trusted checkout of the [preview tag](https://github.com/gh0st359/atlas/tree/v1.1.1), Git and Node.js 24 with npm. Building downloads dependencies and the Electron runtime. For the Mac installer see [the Mac guide](mac.md).

```sh
npm ci
npx install-electron --no
npm test
npm run desktop
npm run test:desktop
npm run package
npm run package:cli
```

The CLI entry point is `bin/atlas.js`. The shared engine is in `src/`. The Electron main process owns tool execution and secrets, with an isolated renderer and a narrow IPC bridge. The integration tests use a loopback HTTP fixture, a stdio MCP server and temporary workspaces. No paid API account is required. The desktop test needs a display and uses a test-only Chromium sandbox flag. On headless Linux with Xvfb, run `xvfb-run -a npm run test:desktop`.

Packaging builds for the host in `release/`. The manual [native workflow](../.github/workflows/desktop.yml) tests the installed Windows app, the app copied from each Mac disk image and the extracted Linux AppImage. See [building and verifying packages](distribution.md) for the release checks, publisher signing and private draft process.
