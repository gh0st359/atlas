# Verifying Atlas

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
