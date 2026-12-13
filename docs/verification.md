# Verifying Atlas

## Build and run checks

The [Atlas 0.2.0 native build](https://github.com/gh0st359/atlas/actions/runs/49055301473) targets [4812ea1](https://github.com/gh0st359/atlas/commit/4812ea1). On each host it runs the engine and Electron tests, packages the application, repeats the desktop scenario against the unpacked executable and runs the portable CLI. Run `npm ci`, `npm test` and `npm run test:desktop` in a clean checkout to repeat the full suite.

The default engine tests isolate the Atlas profile in a temporary folder. They check split streaming data, request translation, permission denial, read-only mode, approvals, recovery, path restrictions, undo conflicts, parallel readers, memory, a private adapter, a piped CLI task, shell output, cancellation and an actual MCP stdio exchange. No test tokens grant access to a hosted model.

The desktop test launches Electron against a local HTTP fixture, configures a provider, submits a prompt, approves the diff, checks the file, undoes the edit, and exercises settings and keyboard shortcuts. It also verifies two Arena candidates, applies one patch and undoes it. Set `ATLAS_EXEC` to the absolute path of an extracted executable to test a package. Use `SHOTS` to capture the welcome view, approval prompt, activity view and dark theme.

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
