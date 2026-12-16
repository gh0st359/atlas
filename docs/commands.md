# Atlas commands and workflows

[First steps](../README.md) · [Terminal controls](terminal.md) · [Models and tools](configuration.md)

## Missions and code intelligence

Have a team compare quotes, prepare a report or trace a software issue. Choose **Build a team** to let Atlas assign specialists and check their findings. Open **Missions** or run the same workflow from your terminal. A mission can work in the background while you chat. The implementation workflow stages a patch in Arena for separate review and testing.

```sh
atlas mission run "Trace the retry logic and identify missing tests" --workflow investigate
atlas mission queue "Review the pricing change" --workflow review --after 10m
atlas mission worker
```

For an offline first task, open a JS or TS project and run `atlas mission run "Trace invoice totals" --workflow health`. Then use **Code intelligence** to inspect a symbol, navigate its references or preview a rename. Atlas checks for new compiler diagnostics and groups the resulting edits for undo.

![Atlas previewing a compiler-backed rename across two files](rename.png)

The [workflow guide](workflows.md) covers multi-model stages, schedules, recovery, patch verification, branching, and turning a conversation into a skill. Start with [a customizable review workflow](../examples/review.json).

## Arena

Use Arena for changes with a clear acceptance test. In a project with a self-contained test script, try this command.

```sh
atlas arena "Fix the boundary case in pricing.cjs" --check "node check.cjs" --salvage
```

Atlas runs the check on the original snapshot, then asks two agents to work on separate copies. Add up to four `-m provider/model` flags to choose the competitors. Each gets a different strategy. Failed checks feed back into the next attempt. With `--salvage`, Atlas can also test smaller versions of a failing patch without another model request.

Open **Tools → Arena → History** on desktop, or run `atlas arena list`, `atlas arena show ID` and `atlas arena apply ID NUMBER`. Review the patch and check output before applying. The chosen change set becomes a session with one-step undo. [See the actual local model trial](verification.md#arena-with-local-inference) shown below.

![A local Qwen run with one passing and one failing candidate, showing the verified patch](arena.png)

**Checks execute generated code with your account permissions.** Use trusted projects and commands. Temporary copies isolate ordinary file edits. Commands can access the rest of your computer. See [Arena limits and permissions](configuration.md#arena).

## Local repair

Have a failing JavaScript test? Try a small fix without configuring a model. Run from a trusted project with a self-contained check.

```sh
atlas repair src/inventory.js --check "node verify.cjs"
```

Atlas parses the source, tests changes to individual operators and methods, then repeats the original failure and the passing result. Review the first confirmed patch in **Arena → History** or with `atlas arena show ID`. The test command runs under your account. No model requests are made in local repair mode.

In a larger file, use `--line 42` to focus on one line or `--trials 20` to try more candidates. To race the local search against your selected model, add `--repair-file src/inventory.js` to a checked `atlas arena` task. Model candidates will receive the task and project context.

![Atlas dark theme with JavaScript source picker and test command](local-repair.png)

## Controls

| Task | CLI | Desktop |
| --- | --- | --- |
| Find an action | `/help`, Tab to complete | Ctrl/⌘ K or type / |
| Start over | `/new` | Ctrl/⌘ N |
| Pick a model | `/model` or `/login` | Model picker |
| Change permissions | `/mode plan` | Agent menu |
| Include a file | `/attach src/agent.js` | Paperclip or drag and drop |
| Resume a session | `/resume` or `atlas -c` | Sidebar or Search |
| Search conversation text | `/recall phrase` | Ctrl/⌘ K |
| Branch before a turn | `/timeline` then `/fork 3` | Session options → Timeline |
| Restore tracked files | `/rewind 3` | Timeline → Restore & branch |
| Create a personal skill | `/learn name` | Session options → Create skill |
| Use a skill | `/skill name task` | Search → Use skill |
| Run a workflow | `/mission run task` | Tools → Missions |
| Inspect a symbol | `/code inspect file.ts:1:17` | Tools → Code intelligence |
| Verify a staged patch | `atlas arena verify ID 1 --check "node verify.cjs"` | Tools → Arena → Verify staged patch |
| Branch a conversation | `/fork` | Session menu → Fork |
| Review or undo | `/changes`, `/undo` | Activity |
| Keep a project convention | `/memory Use npm test` | Settings → Workspace memory |
| Steer an active task | Type an instruction and press Enter | Send a follow-up |
| Try a local JavaScript fix | `atlas repair file.js --check "node check.cjs"` | Tools → Arena → Local repair |
| Compare patches | `atlas arena "task"` | Arena |
| Stop a run | Ctrl C | Esc or Stop |
| Multiline input | End a line with a backslash | Shift Enter |

A fork keeps the conversation and starts a new undo history. Undo checks the file hash before reverting an Atlas file edit. Edits from shell commands or external tools are outside that history. Keep project backups or use version control.

## Automation

```sh
atlas --help
atlas locate "verify model credentials"
atlas models
atlas models ollama --refresh
atlas -m ollama/qwen3-coder:latest --mode plan -f README.md "Explain this project"
atlas --json --mode plan --steps 8 --tokens 24000 "Identify missing tests" > events.jsonl
atlas sessions
atlas --resume 1234abcd "Continue"
```

Atlas accepts stdin, repeated `--file` flags and `-C path`. Without a terminal, or with `--json`, approvals are denied automatically. Use `--mode edit` only for trusted automated file changes. JSON lines include status, deltas, tool activity, completed messages and a final session ID with token usage. Errors go to stderr and return a nonzero status. Use the completed messages or the deltas to reconstruct a response without double counting. Providers may omit usage.
