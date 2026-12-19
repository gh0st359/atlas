# Verifying Atlas

## Version 1.3.0 · Early access

[Source tag](https://github.com/gh0st359/atlas/tree/v1.3.0) · [Changes](releases/1.3.0.md) · [Checksums](releases/1.3.0-SHA256SUMS)

[Native builds](https://github.com/gh0st359/atlas/actions/runs/50530275374) · [Verified packages](https://github.com/gh0st359/atlas/actions/runs/50531197310) · [Extracted CLI checks](https://github.com/gh0st359/atlas/actions/runs/50531199429) · [Apple Silicon installation](https://github.com/gh0st359/atlas/actions/runs/50531343366)

The Linux suite passed all 87 tests. The Electron tests cover prompt copying, renaming and deleting inactive chats, keeping drafts intact, browser takeover, checkboxes, switches, web components, nested scrolling and double-clicks on changing pages.

Additional Linux tests used a local tool-calling provider. A desktop run completed 205 file-listing calls. Stop interrupted a separate run. The CLI completed 215 calls by default and stopped after two with `--steps 2`. In one approved browser visit, Atlas filled a test field 49 times and clicked Save once. The visit took about 73 seconds. These tests exercise the harness and do not measure a model’s reasoning or reliability.

Mac builds are ad-hoc signed without Apple notarization. Windows packages lack publisher signatures.

## Version 1.2.1 · Early access

[Source tag](https://github.com/gh0st359/atlas/tree/v1.2.1) · [Local install](mac.md#build-from-the-tagged-source) · [Changes](releases/1.2.1.md)

All 78 tests passed on Linux at `39924625af80d19d7e0ac02c21b87f7674dd0e39`. The terminal and Electron suites passed with a loopback tool-calling provider. Tests covered an Agent turn that wrote a file, ran an echo command and checked the browser without approval prompts. Switching to Default, changing modes and starting a new conversation restored the expected permissions. A temporary key was used for a request, removed and checked against the on-disk configuration. A simulated Keychain verified repeated lookups, invalidation, replacement, endpoint separation and disconnection.

The local [Linux x64 archive and Mac source kit checksums](releases/1.2.1-local-SHA256SUMS) identify two separately prepared files. The extracted Linux desktop application passed the Electron suite, including browser control, permission changes and temporary provider keys. The Mac kit passed an archive integrity check. Its 168 source files matched the tag byte for byte and both shell scripts passed syntax checks. These local files are separate from the GitHub installer release.

[Native builds](https://github.com/gh0st359/atlas/actions/runs/50387068767) · [Verified packages](https://github.com/gh0st359/atlas/actions/runs/50435827334) · [CLI checks](https://github.com/gh0st359/atlas/actions/runs/50435926040) · [Apple Silicon download and local installation](https://github.com/gh0st359/atlas/actions/runs/50436040447) · [Checksums](releases/1.2.1-SHA256SUMS)

All four native builds passed on retry. Mac builds are ad-hoc signed without notarization. Windows builds lack publisher signatures.

## Version 1.2.0 · Early access

[Preview release](https://github.com/gh0st359/atlas/releases/tag/v1.2.0) · [Checksums](releases/1.2.0-SHA256SUMS) · [Native builds](https://github.com/gh0st359/atlas/actions/runs/50385637069)

All four native jobs passed for `9274ddcc986aa217f601d78a9b721891ecdc6949`. The runners exercised installed copies from both Mac disk images, the Windows installer and the extracted Linux AppImage. They also tested the unpacked terminal on Mac and Linux. The browser suite uses a local provider and a sample site. It checked live input, tab reuse, denial, interruption, sensitive fields, screenshot sharing and site changes.

All twelve packages were downloaded and checked against the sizes and SHA-256 digests reported by GitHub. The eight ZIP and tar archives also passed checks for the license, privacy and security documents and third-party notices. The full checksum list is in the release notes and the repository. The separate post-build archive workflow was unavailable. The additional Mac download test and second round of native CLI checks were not run for 1.2.0.

The Mac apps use ad-hoc signatures and lack notarization. Windows packages lack publisher signatures. These preview checks cannot establish that Gatekeeper or SmartScreen will accept a browser download.

## Version 1.1.1 · Early access

[Preview release](https://github.com/gh0st359/atlas/releases/tag/v1.1.1) · [Checksums](releases/1.1.1-SHA256SUMS) · [Native builds](https://github.com/gh0st359/atlas/actions/runs/49696778307) · [Verified downloads](https://github.com/gh0st359/atlas/actions/runs/49698298292) · [CLI tests](https://github.com/gh0st359/atlas/actions/runs/49698302378)

The [v1.1.1 tag](https://github.com/gh0st359/atlas/tree/v1.1.1) identifies `66bb7aa3507b44488e65d3002aff3739215c0abd`. This preview uses the same agent and desktop features as 1.1.0 with new licensing, packaging and documentation.

- All four build jobs passed. The desktop tests ran against the apps copied from both Mac disk images, the installed Windows application and the extracted Linux AppImage. They use temporary folders and a local model fixture.
- The collector downloaded all twelve packages and compared file sizes and SHA-256 digests. The four extracted CLI archives passed their platform checks. Separate archive inspections confirmed that all four desktop archives and all four portable CLI archives include the proprietary license, privacy and security guides, and third-party notices.
- The tagged revision has 70 tests. A clean checkout with two additional documentation checks passed 72 tests. A global npm installation from the local Git revision passed the first-run and streaming terminal tests.
- The production dependency audit reported zero findings at release preparation. The full dependency audit reported ten moderate entries tracing to a `glob` advisory in the development packaging tools. Review updates before rebuilding, and build from trusted source in a simple directory path without braces.

A separate [Apple Silicon download check](https://github.com/gh0st359/atlas/actions/runs/49698447643) verified the release DMG and portable CLI against the repository checksums. It tested the app installed from the DMG, the local source installer and the terminal with a temporary macOS Keychain.

The Mac apps carry ad-hoc signatures and lack Apple notarization. Windows packages lack a publisher signature. The automated installation checks do not establish Gatekeeper or SmartScreen acceptance of browser downloads. [Read the preview warnings](releases/1.1.1.md) before installing.

## Version 1.1.0

[Release notes](releases/1.1.0.md) · [Checksums](releases/1.1.0-SHA256SUMS) · [Native jobs](https://github.com/gh0st359/atlas/actions/runs/49669951041) · [Package verification](https://github.com/gh0st359/atlas/actions/runs/49694171880) · [Portable CLI checks](https://github.com/gh0st359/atlas/actions/runs/49694175629)

The [v1.1.0 tag](https://github.com/gh0st359/atlas/tree/v1.1.0) points to `c4a5021567c431ee515f32490fa0edcf3bf98b87`. The four native builds passed. Tests exercised both Mac applications copied from mounted DMGs, the Windows application installed with NSIS and the extracted Linux AppImage. The Linux source suite passed all 70 tests.

- The desktop test checked motion and reduced motion, pinned tools, multi-file selection, drag and drop, and attachment removal. A local travel page exercised navigation, tabs, search, screenshots, text selection and review. The test checked that the page had its own session and no Atlas or Node bridge.
- A local test provider received the edited excerpt and the selected file snapshot. The test excluded the original query string, discarded text and an on-disk replacement of the selected file. These tests used local examples. Behavior can vary on sites that require special permissions or sign-in flows.
- In a separate Linux test of the packaged app, sidebar pins and motion preferences survived a reload. Keyboard shortcuts worked inside a page. The site could not obtain notification access. Closing the last tab cleared its local storage. The browser matched the split at 800 × 580, 980 × 700, 1101 × 590 and 1290 × 850.
- The [desktop recording](atlas-desktop.mp4) uses a sample itinerary served locally and a budget CSV. It ends with a prepared message, before calling a model.

The build uploaded the eight desktop packages and four portable archives directly into an unpublished draft. The collector downloaded each package and checked its size and SHA-256 digest before writing the checksum list. A separate verification matched the downloaded list to the repository copy. All four portable jobs checked the extracted CLI on its native platform. The Mac applications have ad-hoc signatures. The publisher check reports missing notarization. Windows packages lack a publisher signature.

A [macOS 15 Apple Silicon download test](https://github.com/gh0st359/atlas/actions/runs/49694305307) verified the pinned checksums against the private draft downloads, launched the local source install and the copy from the DMG, and exercised the portable CLI with a temporary Keychain. Automated downloads cannot establish the behavior of Gatekeeper with browser quarantine.

## Version 1.0.0

[Release notes](releases/1.0.0.md) · [Checksums](releases/1.0.0-SHA256SUMS) · [Native jobs](https://github.com/gh0st359/atlas/actions/runs/49211871382) · [Draft assembly](https://github.com/gh0st359/atlas/actions/runs/49326215586) · [Portable acceptance jobs](https://github.com/gh0st359/atlas/actions/runs/49328163839)

The [v1.0.0 tag](https://github.com/gh0st359/atlas/tree/v1.0.0) identifies build revision `54e644bc32ee5a663313ff07c271df1de0955977`. All four native jobs and all four archive acceptance jobs passed. The second suite extracted the shipped CLI, checked its runtime architecture and version, and exercised native credential storage on each platform. It used macOS 15 for Apple Silicon. The release has eight desktop packages, four portable archives and SHA256SUMS. A separate download of each of the thirteen assets matched the size and SHA-256 supplied by GitHub. The [integrity verifier](../scripts/verify-release.mjs) checks the tag, revision, native job results, package names and complete manifest. The publisher check rejects this internal release because it lacks Apple notarization and Windows Authenticode signing.

| Target | Installed application check |
| --- | --- |
| Apple Silicon and Intel macOS | Verified the disk image. Mounted it read-only, copied the app to a path containing spaces and ejected the disk. Checked the version, CPU architecture and nested signatures before running the app tests. |
| Windows x64 | Ran the NSIS installer for the current user, then tested the installed executable. |
| Linux x64 | Extracted the AppImage, then tested its bundled executable. |

An [Apple Silicon test on macOS 15](https://github.com/gh0st359/atlas/actions/runs/49327667202) downloaded the DMG and portable CLI from the draft. The local source installer, app copied from the DMG, native Keychain operations and streamed terminal all passed. The original native build used macOS 26 on Apple Silicon. The Linux AppImage downloaded from the draft separately passed the packaged desktop tests after extraction. Browser quarantine and consumer Gatekeeper policy require separate testing.

The tagged test suite has 64 tests. The maintenance checkout adds three tests for incomplete downloads, unexpected assets and missing signing steps. All 67 passed on Linux. The package audit reported no known production dependency vulnerabilities at test time. The [refactor exercise](results/refactor-1.0.0.json) changed 73 of 74 files, checked 216 outputs, reported no diagnostics and restored every original byte. These checks exercise specific workflows. They do not establish market rankings.

### Terminal and model behavior

- The [terminal test](../test/terminal.py) runs Atlas in a real pseudo-terminal. A loopback provider withholds the rest of its response until the first text is visible. The test also exercises setup, multi-line paste, keyboard navigation and terminal restoration. The same test passed using the tag-based global npm installation and the downloaded Linux CLI archive extracted to a path containing spaces.
- The downloaded Linux portable runtime passed [the distribution suite](../test/distribution.mjs) in a temporary Secret Service session. It wrote and read a Word document, repaired a file, reversed the edit, inspected source code, processed a queued mission and stored, retrieved and removed a synthetic key.
- A local Qwen3 0.6B Q8 model served through llama.cpp b13171 repeatedly chose a planning tool when asked to make a checklist from a short itinerary. Atlas now withholds the planning tool after a planning-only response and stops a model that insists on repeating it. In [Chat mode](terminal.md) the same prompt and file produced all three correct times in one response. The terminal image in the README is a rendering of the captured terminal cells from that run. The server and model weights are separate from Atlas.
- The same small model passed four of six scored responses across two rounds of the [meeting notes suite](../examples/lab.json). Both failures were malformed JSON containing an unevaluated subtraction. See the [recorded Lab results](results/lab-1.0.0.json). The sample illustrates how checks catch errors. It is too small to measure comparative model quality.

### Changes since 0.4

| Version | Main change |
| --- | --- |
| [0.5](https://github.com/gh0st359/atlas/commit/464ad5e) | Workspace knowledge, model routing and usage |
| [0.6](https://github.com/gh0st359/atlas/commit/7d68442) | Specialist teams, persistent worker and recovery |
| [0.7](https://github.com/gh0st359/atlas/commit/49dbccf) | Browser workflows, screenshot comparison and window capture |
| [0.8](https://github.com/gh0st359/atlas/commit/2836df2) | Document workbench, Word export and language servers |
| [0.8.1](releases/0.8.1.md) | Mac package integrity fix and copied-app tests |
| [0.9](releases/0.9.0.md) | Full-screen terminal, Lab, workflow templates and the local mission API |
| [1.0](releases/1.0.0.md) | Chat mode, offline diagnostics, version checks, installer acceptance and opt-in publisher signing |

**Historical Mac warning** · The original 0.4.0 Apple Silicon disk image matched its checksum, but the app inside failed signature verification and Gatekeeper assessment. [Reproduction on Apple Silicon](https://github.com/gh0st359/atlas/actions/runs/49209576649). Do not use those disk images. The older checks below did not verify the signature of a copied app.

## Version 0.4 checks

The [native workflow](https://github.com/gh0st359/atlas/actions/runs/49143570618) builds [9e50a87](https://github.com/gh0st359/atlas/commit/9e50a8711e9c74365b107969e09162275f8b2a06). The 45 engine and CLI tests include mission scheduling, cancellation from another client, retaining completed stages on resume, advisory limits, staged verification, compiler operations, skill drafting, local conversation search, history conflicts and grouped restores. Desktop tests cover both the source application and packaged executable. Model-dependent tests here use a loopback service or a controlled adapter.

### Native packages

All four jobs passed for Linux x64, Windows x64, Intel Mac and Apple Silicon Mac. The [collection workflow](https://github.com/gh0st359/atlas/actions/runs/49144449502) assembled the [private draft](https://github.com/gh0st359/atlas/releases/tag/untagged-761e04e0a9866f999226) with eight desktop packages, four portable CLI archives and a checksum file. We reconstructed the [manifest](releases/0.4.0-SHA256SUMS) from GitHub’s twelve package digests. Its hash matches the manifest uploaded by the build.

The [portable acceptance jobs](https://github.com/gh0st359/atlas/actions/runs/49144446772) extracted the shipped archives and used their bundled Node runtimes to exercise the launchers, local repair and undo, compiler worker, local mission queue, report search and native credential store. All four passed. These tests launch the unpacked desktop executables and the extracted portable CLIs. Installer wizards, publisher trust and notarization remain separate release checks.

### Installed CLI

The one-line Git install upgraded a Linux installation from 0.3.0 to 0.4.0. In a clean workspace the installed CLI inspected a TypeScript symbol, queued and ran a local diagnostics mission, retrieved its session by prompt text, renamed the symbol in two modules and reported zero compiler diagnostics. A separate run of the [custom review workflow](../examples/review.json) used two fixture provider adapters. The reviewer received evidence from both earlier model stages. The [design notes](design-notes.md) describe the public feature review and the limits of these checks.

### Multi-file rename exercise

Run `node scripts/check-refactor.mjs` after installing dependencies. The script generates a disposable 74-file ESM project with 72 consumers including 24 aliased imports. Half the consumers use CRLF. The fixture deliberately reuses the target name in unrelated properties, function parameters, strings and comments. It checks every proposed change against expected text, runs the fixture before the rename, after apply and after undo, and compares the restored files byte for byte.

| Measured on Linux with Node 24.22.3 | Result |
| --- | --- |
| Compiler-resolved locations | 121 |
| Files changed | 73 of 74 |
| New project diagnostics after rename | 0 |
| Consumer output checks across three runs | 216 passed |
| Restored contents | All 74 files byte-identical |

This [recorded result](results/refactor-0.4.0.json) exercises a bounded compiler task and the transaction layer. It measures neither hosted inference quality nor comparative agent performance.

### Desktop recording

The [39-second walkthrough](mission-and-refactor.mp4) records the actual app on an isolated Linux test display. It uses a generated three-file project and no model endpoint. The recording script verifies the renamed import and its restoration on disk. For a new recording, build the UI and set both `DISPLAY` and `ATLAS_DEMO_DISPLAY` to an empty, dedicated X11 display of at least 1280 × 864. With FFmpeg installed, run `node scripts/demo.mjs release/mission.mp4 code`. Leave off `code` for the earlier local repair demo.

## Earlier build and run checks

The [Atlas 0.3.0 native build](https://github.com/gh0st359/atlas/actions/runs/49058484847) targets [955e0dd](https://github.com/gh0st359/atlas/commit/955e0dd). On each host it runs the engine and Electron tests, packages the application, repeats the desktop scenario against the unpacked executable and runs the portable CLI. Run `npm ci`, `npm test` and `npm run test:desktop` in a clean checkout to repeat the full suite.

The default engine tests isolate the Atlas profile in a temporary folder. They check split streaming data, request translation, permission denial, read-only mode, approvals, recovery, path restrictions, undo conflicts, parallel readers, memory, a private adapter, a piped CLI task, shell output, cancellation and an actual MCP stdio exchange. No test tokens grant access to a hosted model.

The desktop test launches Electron against a local HTTP fixture, configures a provider, submits a prompt, approves the diff, checks the file, undoes the edit, and exercises settings and keyboard shortcuts. It also verifies two Arena candidates, applies one patch, undoes it and completes a separate local JavaScript repair. Set `ATLAS_EXEC` to the absolute path of an extracted executable to test a package. Use `SHOTS` to capture the welcome view, approval prompt, activity view and dark theme.

## Distribution checks

The [private 0.3.0 draft](https://github.com/gh0st359/atlas/releases/tag/untagged-ef8cbc854c4efc2cfa2a) has eight desktop packages, four portable CLI archives and a SHA-256 manifest. The [archive run](https://github.com/gh0st359/atlas/actions/runs/49059059204) collected the successful native build. The [repository copy of the manifest](releases/0.3.0-SHA256SUMS) was reconstructed from GitHub’s digest metadata for the twelve package uploads. Its SHA-256 matches the uploaded manifest.

The [extracted CLI checks](https://github.com/gh0st359/atlas/actions/runs/49059123701) use the runtime shipped inside each downloaded archive. They launch the wrapper from a directory with spaces, run local repair on a temporary project, confirm that the source stays unchanged before apply, apply the patch, undo it and check the restored text. A temporary random credential exercises the native keychain. The test reads it back, confirms that the profile excludes it and verifies its deletion. No model endpoint is called.

These checks exercise the application binaries and CLI archives on clean runners. They do not verify installation on an arbitrary end-user machine, OS publisher trust, Gatekeeper acceptance or notarization. The standard desktop builds have no publisher certificate. A production rollout needs signing credentials, distribution terms for end users, and validation against the specific providers and tasks intended for launch.

## Manual local inference and handoff

This acceptance check used a real Qwen3 0.6B Q8 model through llama.cpp b13171 with tool calling enabled, an 8K context, thinking disabled and an isolated disposable project. Neither the weights nor the inference service ship with Atlas.

1. Install the CLI from the repository. Start a trusted OpenAI-compatible local model server. Select **custom** in `atlas login`, then enter the short name `local`, API root ending in /v1, chat protocol and the exact model ID. Refresh with `atlas models local --refresh`.
2. In a new empty project folder create `note.txt` containing a unique short test code. Do not include it in the first prompt.
3. Run `atlas --mode plan --json "Read note.txt with the read tool and return the unique test code exactly as written."` Verify a read call, a tool result containing the code and a correct answer.
4. Run `atlas -c --mode edit --json "Use the write tool once to create result.txt containing only the code from the previous turn. After writing, say done."` Verify the session ID is unchanged. Inspect the actual file independently.
5. Open the same project folder in the packaged desktop app using the same profile. Reopen the session from the sidebar. Check the model response and the patch in Activity. Select **Undo last edit**, confirm that result.txt disappears and verify that note.txt is unchanged.

The Linux handoff check succeeded with the read code repeated explicitly in the write prompt. Model decisions can vary. This check measures the transport, tool loop, session history and desktop handoff. It does not establish comparative task quality or certify every provider.

## Arena with local inference

The run in the [Arena screenshot](arena.png) used two strategies on one local Qwen3 0.6B Q8_0 model through llama.cpp b13171. A minimal CommonJS function returned a shipping fee of 499 cents for subtotals up to and including 5000. The requirement was free shipping at and above 5000. The original script verified 0, 4999, 5000 and 5001. Its first failure was at 5000.

The first two development runs produced no passing candidate. One failure mode was a claimed fix with no diff. Another was a correct comparison in a replacement file with a missing module export. Those cases led to the recovery and patch reduction tests in [arena.test.js](../test/arena.test.js).

The third run used this command in the disposable project. The recorded automated run also used `--trust-check --json` for local execution and machine-readable output. In a terminal, review the command when prompted.

```sh
atlas arena --check "node check.cjs" --salvage --steps 6 --repairs 1 "Fix the free shipping threshold in pricing.cjs. It should be inclusive at 5000 cents. Read pricing.cjs first, then use the edit tool to make the change. Preserve exports and leave check.cjs untouched."
```

| Strategy | Reported tokens | Check outcomes | Review |
| --- | ---: | --- | --- |
| Minimal | 2,664 | Failed, passed | Dropping the change at line 6 restored the export. The only remaining edit changed `>` to `>=`. |
| Robust | 5,245 | Failed, failed | Returned free shipping for 0. Apply was unavailable. |

The source file stayed unchanged during the run. On Linux, the test reopened the CLI run from desktop history and applied Minimal. The same four cases passed in the actual project. Undo restored the exact original contents.

## Repeatable task evaluation

The repository includes [an evaluation script](../scripts/evaluate.js) with three small, synthetic problems. Each task has a broken implementation, a reference repair and a test script kept outside the candidate workspace. The first command validates both implementations without calling a model. The second runs the selected model twice per problem and **executes generated code under your account**. Use a disposable environment without credentials unrelated to the test.

```sh
node scripts/evaluate.js --fixtures-only
node scripts/evaluate.js --trust-check
```

Choose a single case with `--task shipping`, `--task config` or `--task leaderboard`. Pass one to four `-m provider/model` flags to specify the roster. For comparisons, keep the number and order of strategies, model settings and hardware fixed. Each candidate has six requests per attempt, one repair, optional patch reduction enabled and a 32,000 reported-token limit.

The JSON lines include per-candidate checks, elapsed time, model calls and reported tokens. A task scores once if any candidate passes. Exit status 2 means at least one task was unsolved. The tests are unavailable through candidate file tools, but a failed assertion is visible to the repair loop and executed code is unrestricted. These are regression checks for the complete loop. Three small problems cannot establish competitive performance on real repositories.

## Recorded regression results

The tests below ran on Linux with Node 24.22.3. The language model was Qwen3 0.6B Q8_0 through llama.cpp b13171 on CPU. The settings were an 8K context, thinking disabled, three inference threads and two strategies running concurrently. The machine was also running development tasks. Durations in the raw data include that load.

| Case | Two model candidates | Local JavaScript repair |
| --- | --- | --- |
| Inclusive shipping threshold | Failed checks, no change | Passed |
| Preserve falsy settings | No change from either candidate | Passed |
| Keep input order while ranking scores | Both failed checks | Passed |
| Solved | 0 of 3 | 3 of 3 |

[Model run data](results/qwen3-0.6b.jsonl) · [Local repair data](results/local-repair.jsonl)

The earlier shipping example and the repeatable evaluation use different wording, source comments and test scripts. This small model sometimes produced a passing patch and often failed. Atlas offered no failed or empty patch for application. The separate deterministic search used zero model requests. These cases informed the JavaScript rules during development, so this is a regression suite with known examples. A general quality claim would require independent tasks and a controlled comparison across harnesses.

To reproduce the second column of results with models, use the commands above. For the local search use `node scripts/evaluate.js --local --trust-check`. The search stops at the first candidate that passes twice with two original failures. In its check array, `[true, false, true]` represents a candidate pass, the expected repeat baseline failure, and a second candidate pass. The initial failing baseline is recorded separately.

## Desktop recording

The [30-second demonstration](local-repair.mp4) shows the Linux desktop applying and undoing a rounding fix in a temporary packing project. A self-contained check tests six order sizes. The script asserts that the patch is present and the original text returns after undo. The blue pointer is a recording aid.

To record it again, build the UI, start a dedicated empty X11 display at least 1280 × 864, and set both `DISPLAY` and `ATLAS_DEMO_DISPLAY` to that display. Run `node scripts/demo.mjs /path/to/new-recording.mp4` with FFmpeg installed. The script captures the upper-left region of that display. Keep other applications off it.
