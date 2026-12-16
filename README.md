# Atlas

Atlas is a personal AI assistant for macOS, Windows and Linux. Give it a folder, tell it what you want to accomplish, and review the results. Use the desktop app or work from a terminal. Choose a model that runs on your computer or connect a provider you trust.

**Try it with your own work**

- “Turn my meeting notes into a plan. Find the deadlines and list anything we haven’t decided.”
- “Compare these supplier proposals. Show the total cost, flag missing terms and cite the source for each number.”
- “Help me organize this folder. Show me the proposed changes before moving anything.”
- “Trace the checkout bug, write a regression test and let me review the fix.”

![Atlas desktop with workspace picker, task composer and quick starts](docs/atlas.png)

[Watch the new desktop](docs/atlas-desktop.mp4) · [Watch a mission and refactor](docs/mission-and-refactor.mp4) · [See local repair](docs/local-repair.mp4) · [Workflow guide](docs/workflows.md) · [Test results](docs/verification.md)

## Install Atlas 1.1.0

**[Download Atlas](https://github.com/gh0st359/atlas/releases/tag/untagged-280443cd93ffeeef412d)** · [Release notes](docs/releases/1.1.0.md) · [SHA-256 checksums](https://github.com/gh0st359/atlas/blob/main/docs/releases/1.1.0-SHA256SUMS)

The downloads are in a private draft. GitHub requires repository write access to see it. The desktop and portable terminal apps include their runtimes.

| Your computer | Desktop file ending | Portable CLI file ending |
| --- | --- | --- |
| Apple Silicon Mac | `mac-arm64.dmg` | `darwin-arm64.tar.gz` |
| Intel Mac | `mac-x64.dmg` | `darwin-x64.tar.gz` |
| Windows | `win-x64.exe` | `win32-x64.zip` |
| Linux | `linux-x86_64.AppImage` | `linux-x64.tar.gz` |

**Mac users** · Replace the 0.4.0 disk images. Their app signatures were invalid. The new Mac apps have ad-hoc signatures for private testing. Apple hasn't notarized these downloads, and Gatekeeper may still block them. See [Mac installation](docs/mac.md) for the local build option. Windows packages lack a publisher signature.

**Desktop** · Open a folder, choose **Select model** and try **Make a plan**. You can see your version and processor type in **Settings**.

**Terminal** · Extract a portable archive and add its Atlas folder to your PATH. With Git access to this repository, npm and Node.js 22.19 or newer, you can also install the CLI in one line.

```sh
npm install --global git+https://github.com/gh0st359/atlas.git#v1.1.0
```

Run **`atlas`** in the folder you want to work in. Connect a provider, choose a local model, or explore first. Type a task in the bottom bar and watch the answer arrive. **Ctrl K** opens commands, files, models and earlier conversations. Use `atlas doctor` for an offline installation check. [Terminal controls](docs/terminal.md)

To update, repeat the install command with the new version tag. Uninstall with `npm uninstall --global @gh0st359/atlas`. Your local sessions stay in your home folder.

![Atlas streaming a checklist from an attached itinerary with a local model in Chat mode](docs/terminal.png)

## First task

If you just want to ask about a document, switch to **Chat** on desktop or type `/mode chat`. Attach the file and ask your question. This mode uses the conversation and your selected attachments without connecting workspace tools. Start a fresh conversation to keep earlier tool results out of the request.

For a task that involves finding and organizing files, try the following from a folder of notes.

```sh
atlas --mode plan "Summarize the notes in this folder. What decisions are still open?"
atlas -c "Turn the open questions into a meeting agenda and save it as agenda.md."
```

| Mode | Local reads | File edits | Commands, URL fetches, memory updates and MCP calls |
| --- | --- | --- | --- |
| Agent (default) | Allowed | Review a diff | Ask each time |
| Chat | Only selected attachments and existing conversation | Unavailable | Unavailable |
| Plan | Allowed | Unavailable | Unavailable |
| Edit | Allowed | Automatic | Ask each time |

**Use a trusted folder.** Atlas sends prompts, project instructions, selected files, tool results and relevant session history to your selected model. A local provider can keep inference on your computer. Review the endpoint before you switch models in an existing session.

## Browse and ask

Choose **Browser** or press **⌘ L** on Mac or **Ctrl L** on Windows and Linux. Browse next to your conversation. Highlight a passage, choose **Add to chat**, then review what to include. You can also attach a screenshot. Use the **paperclip** to choose files from your computer, or drop them into the chat.

![An itinerary open beside an Atlas conversation with a budget file attached](docs/live-browser.png)

## Write, compare and review

Choose **Tools** to see the workspaces below. Pin your favorites for one-click access. **Search** finds commands and conversations, including shortcuts to memory, usage and model settings.

Open **Workbench** to read a PDF, Word document, presentation or spreadsheet. Choose **Edit in Workbench** on an answer to revise it and export a Word draft. Use **Visual workspace** to capture a web page or an open window, then decide whether to share the image in chat. See [working with your files](docs/workflows.md#work-on-a-document) for supported formats.

## Try a task before you automate it

Use **Intelligence → Lab** to compare model responses against examples you choose. Check quality, time and costs, then review an improved instruction before saving it as a skill. [Lab, reusable workflows and the local API](docs/lab.md)

## Missions and code intelligence

Have a team compare quotes, prepare a report or trace a software issue. Choose **Build a team** to let Atlas assign specialists and check their findings. Open **Missions** or run the same workflow from your terminal. A mission can work in the background while you chat. The implementation workflow stages a patch in Arena for separate review and testing.

```sh
atlas mission run "Trace the retry logic and identify missing tests" --workflow investigate
atlas mission queue "Review the pricing change" --workflow review --after 10m
atlas mission worker
```

For an offline first task, open a JS or TS project and run `atlas mission run "Trace invoice totals" --workflow health`. Then use **Code intelligence** to inspect a symbol, navigate its references or preview a rename. Atlas checks for new compiler diagnostics and groups the resulting edits for undo.

![Atlas previewing a compiler-backed rename across two files](docs/rename.png)

The [workflow guide](docs/workflows.md) covers multi-model stages, schedules, recovery, patch verification, branching, and turning a conversation into a skill. Start with [a customizable review workflow](examples/review.json).

## Arena

Use Arena for changes with a clear acceptance test. In a project with a self-contained test script, try this command.

```sh
atlas arena "Fix the boundary case in pricing.cjs" --check "node check.cjs" --salvage
```

Atlas runs the check on the original snapshot, then asks two agents to work on separate copies. Add up to four `-m provider/model` flags to choose the competitors. Each gets a different strategy. Failed checks feed back into the next attempt. With `--salvage`, Atlas can also test smaller versions of a failing patch without another model request.

Open **Arena → History** on desktop, or run `atlas arena list`, `atlas arena show ID` and `atlas arena apply ID NUMBER`. Review the patch and check output before applying. The chosen change set becomes a session with one-step undo. [See the actual local model trial](docs/verification.md#arena-with-local-inference) shown below.

![A local Qwen run with one passing and one failing candidate, showing the verified patch](docs/arena.png)

**Checks execute generated code with your account permissions.** Use trusted projects and commands. Temporary copies isolate ordinary file edits. Commands can access the rest of your computer. See [Arena limits and permissions](docs/configuration.md#arena).

## Local repair

Have a failing JavaScript test? Try a small fix without configuring a model. Run from a trusted project with a self-contained check.

```sh
atlas repair src/inventory.js --check "node verify.cjs"
```

Atlas parses the source, tests changes to individual operators and methods, then repeats the original failure and the passing result. Review the first confirmed patch in **Arena → History** or with `atlas arena show ID`. The test command runs under your account. No model requests are made in local repair mode.

In a larger file, use `--line 42` to focus on one line or `--trials 20` to try more candidates. To race the local search against your selected model, add `--repair-file src/inventory.js` to a checked `atlas arena` task. Model candidates will receive the task and project context.

![Atlas dark theme with JavaScript source picker and test command](docs/local-repair.png)

## Controls

| Task | CLI | Desktop |
| --- | --- | --- |
| Find an action | `/help`, Tab to complete | Ctrl/⌘ K or type / |
| Start over | `/new` | Ctrl/⌘ N |
| Pick a model | `/model` or `/login` | Model picker |
| Change permissions | `/mode plan` | Agent menu |
| Include a file | `/attach src/agent.js` | + in the composer |
| Resume a session | `/resume` or `atlas -c` | Sidebar or Search |
| Search conversation text | `/recall phrase` | Ctrl/⌘ K |
| Branch before a turn | `/timeline` then `/fork 3` | Session options → Timeline |
| Restore tracked files | `/rewind 3` | Timeline → Restore & branch |
| Create a personal skill | `/learn name` | Session options → Create skill |
| Use a skill | `/skill name task` | Search → Use skill |
| Run a workflow | `/mission run task` | Missions |
| Inspect a symbol | `/code inspect file.ts:1:17` | Code intelligence |
| Verify a staged patch | `atlas arena verify ID 1 --check "node verify.cjs"` | Arena → Verify staged patch |
| Branch a conversation | `/fork` | Session menu → Fork |
| Review or undo | `/changes`, `/undo` | Activity |
| Keep a project convention | `/memory Use npm test` | Settings → Workspace memory |
| Steer an active task | Type an instruction and press Enter | Send a follow-up |
| Try a local JavaScript fix | `atlas repair file.js --check "node check.cjs"` | Arena → Local repair |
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

## Configure and extend

See [Models, tools and storage](docs/configuration.md) for private endpoints, model extensions, MCP, skills, data handling and limits. Atlas owns its agent loop, protocol adapters, permission handling and interfaces. It uses third-party infrastructure including Electron, React, TypeScript, the MCP SDK and AWS SDK.

## Development

```sh
npm ci
npm test
npm run desktop
npm run test:desktop
npm run package
npm run package:cli
```

The CLI entry point is `bin/atlas.js`. The shared engine is in `src/`. The Electron main process owns tool execution and secrets, with an isolated renderer and a narrow IPC bridge. The integration tests use a loopback HTTP fixture, a stdio MCP server and temporary workspaces. No paid API account is required. The desktop test needs a display and uses a test-only Chromium sandbox flag. On headless Linux with Xvfb, run `xvfb-run -a npm run test:desktop`.

Packaging builds for the host in `release/`. The manual [native workflow](.github/workflows/desktop.yml) tests the installed Windows app, the app copied from each Mac disk image and the extracted Linux AppImage. See [building and verifying packages](docs/distribution.md) for the release checks, publisher signing and private draft process.

**Proprietary and confidential.** See [LICENSE](LICENSE). Third-party components retain their own licenses. Desktop builds include third-party notices.
