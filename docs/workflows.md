# Working with Atlas

[Watch a mission and a three-file refactor](mission-and-refactor.mp4) · [Configure providers and tools](configuration.md) · [Check the release](verification.md)

The terminal and desktop share a local profile. Open the same workspace folder in each. A completed mission produces a session. A proposed implementation also produces an Arena run. Use the **mission ID** to manage work, the **Arena ID** to verify or apply a patch, and the **session ID** to continue a conversation. A unique prefix works on the CLI.

## Start on desktop

Choose **New session** to start a conversation. Open **Tools** to see the six specialist workspaces and pin the ones you use most. Search opens commands and conversations. Try typing “Lab”, “Usage” or “Routing” to jump straight to those settings. **Settings → Motion** follows your system preference or keeps the home landscape still.

New chats get a short title from the opening request, generated locally without a second model call. Use **…** beside any chat to rename it or confirm deletion. Deleting a chat also removes its undo history and leaves the workspace files alone. Copy your prompt or Atlas’s answer with the button beneath the message.

A task can keep making model requests until it finishes, you stop it, or it encounters an error. Long tasks can incur ongoing provider charges, especially with **Full access**. The terminal accepts optional `--steps` and `--tokens` budgets. Missions and Arena keep their separate time or token budgets.

| Action | Mac | Windows and Linux |
| --- | --- | --- |
| Search commands and sessions | ⌘ K | Ctrl K |
| Start a new session | ⌘ N | Ctrl N |
| Show or hide the sidebar | ⌘ B | Ctrl B |
| Choose files while in chat | ⌘ Shift O | Ctrl Shift O |
| Open the browser or focus its address bar | ⌘ L | Ctrl L |
| New browser tab | ⌘ T | Ctrl T |
| Find text on the page | ⌘ F | Ctrl F |

## Bring a page into chat

1. Choose **Browser**. Enter a web address, search with DuckDuckGo or open a link from an answer. The desktop app includes its own browser. Drag the divider to resize it, double-click to reset the split, or expand a tab to use the whole window.
2. Highlight a passage and choose **Add to chat**. With no selection Atlas offers the page text. Review up to 18,000 characters, edit the excerpt and choose **Add to message**. The source address omits its query and fragment. Check the path and excerpt for private details. The camera attaches an image of the visible page for a vision model.
3. Select the page chip to revise it or use its × to remove it. One web excerpt and one screenshot can be staged at a time. Add a file with the paperclip, type a question and send when ready. For a conversation limited to your selected context, start a new session in **Chat** mode.

![Atlas with a sample Lisbon itinerary, a staged excerpt and a budget file](live-browser.png)

The browser keeps up to ten tabs in a temporary profile. Hiding it preserves tabs, including when you change workspaces in the same window. Close the tabs or window to end the browsing session. Visiting a site contacts that site and its services. Searches go to DuckDuckGo. Sites cannot use the Atlas tool bridge. Downloads and browser permission requests are blocked. Some embedded sites and sign-in flows may be unavailable. Sending an excerpt or image adds it to the saved conversation and shares it with the selected provider. Closing a tab does not erase a conversation.

Use **Tools → Visual workspace** for repeatable checks, window captures and screenshot comparison. It uses a separate browser profile and has its own installation requirements.

## Choose Agent permissions

In the desktop composer, the shield beside **Agent** controls how Atlas asks for permission. On a narrow screen, select the shield icon. Workbench remains available in Tools. [See the permissions menu](agent-permissions.png).

- **Default** asks before commands, changes and browser actions. You can inspect a request and allow it once or deny it.
- **Full access** lets Atlas run tools without asking for each step. Select **Enable for this chat** only in a trusted folder. Commands can access files and networks with your account permissions, including outside the workspace. Atlas can use connected tools, update workspace memory, use signed-in tabs and send page contents and screenshots to your model without another prompt.
- Press **Esc** to stop the current task, then select **Default** to resume approvals. Switching chats, changing workspaces, leaving Agent mode or reopening Atlas resets the choice. The setting applies to foreground desktop Agent tasks. Chat, Plan, Edit, terminal sessions and scheduled work keep their usual permissions.

## Let Atlas use the browser

In the desktop app, select **Agent** and a model that supports tools. Try “Open example.org and tell me where the More information link leads. Stay on the page.” Atlas can also search the web or use a page you already have open.

1. For an existing page, select **Use tab** in the browser footer. This starts a prompt and switches Chat or Plan to Agent. Agent can also use workspace tools. Finish the request, for example “fill in the trip name and choose Sunset. Stop before saving.”
2. With default permissions, check the site address, actions, text to enter and what will be shared. **Allow once** authorizes just that request, including in Edit mode. A read also needs approval. **Deny** skips the request.
3. Follow the blue pointer, highlighted target and live step count. Atlas can hover, click, double-click, replace or append text, set checkboxes and switches, choose radio or list options, press navigation keys, scroll and check for a result. It can reach controls inside open web components and nested scroll areas. After scrolling, Atlas prioritizes controls in view. The browser timeout resets as each action starts. Long text arrives in groups. Reduced motion skips pointer travel and inserts the text together.
4. Choose **Take over** or press **Esc** to stop the task. Switching away from the active tab or closing it also interrupts control. The page stays available after Take over. You can finish by hand or send a new request. Actions already sent to a site can take effect immediately.

[Watch Atlas fill and save an itinerary](live-actions.mp4). The recording uses a local sample page and a scripted model response in the desktop app.

The agent works in the same temporary browser profile as your open tabs. This may include a signed-in session. Page text, control labels, link paths and any requested screenshot go to your model and can remain in the conversation. **Add to chat** gives you a chance to edit the excerpt first. Avoid secrets, private pages and payment flows. Handle sign-in yourself.

Each tool call covers the main page on one origin. A link to a different origin needs a new request. Full access allows new requests automatically. Pages can still contact other services and submit data. Atlas targets visible controls in the main document. Embedded frames, unusual widgets, popups or sign-in redirects may require your help. A missing or ambiguous control can stop a sequence. Check the page before retrying any submission.

### Lisbon for two

[Watch the 45-second desktop demo](launch/lisbon-for-two.mp4) or download the [itinerary preview](launch/Lisbon.html) and open it offline. Switch between **Schedule** and **Budget** to see how the three stops add up.

> Plan Saturday in Lisbon for two under €100. Check the weather, find a sunset boat ride and save a calendar file.

Rain rules out the afternoon walk. The first sail sells out, but the 19:15 cruise still catches the 19:42 sunset. The three activities cost €86 for two. Atlas saves [Lisbon.ics](launch/Lisbon.ics) and checks the event times and costs in a local preview. The calendar contains three sample events for September 18, 2027. No reservations were made.

We recorded Atlas Desktop 1.2.1 using a scripted model and local sample sites. The app performed 30 browser steps, including checks, and wrote the calendar file. The recording used **Full access** in an isolated test chat. Leave permissions on **Default** to review actions as you go. Prices, weather and availability are fictional.

## Let Atlas assemble a team

In **Missions**, try **Decision brief** to compare proposals or **Build a team** to adapt the workflow to your goal. The coordinator designs two to four read-only research roles. Specialists use the Draft model, then a writer prepares the draft, a reviewer checks the claims, and a final editor revises it. Click any stage on the live diagram to inspect its work.

```sh
atlas mission queue "Compare the three proposals and recommend a supplier" --workflow team --minutes 25 --retries 1
atlas worker start
atlas worker status
atlas mission guide MISSION_ID "Give delivery dates twice as much weight as price"
```

Guidance replaces prior guidance for stages that start afterward. The time limit applies per execution, default 60 minutes, maximum 1,440. The optional transient retry count applies to read-only research stages (0–3, default 0). Each retry may incur charges. Use `--workflow brief` for the fixed comparison workflow.

**Background worker**. Start registers the current folder and starts one independent local process. Add or remove other folders with `atlas worker watch` or `atlas worker unwatch`. Run `atlas worker stop` to stop that process. Desktop can independently consume the selected folder’s queue. At most three watched folders run concurrently per CLI worker. The process can resume abandoned records after a 30-second lock timeout. Unfinished calls may run again. The watch list persists in your profile. The worker inherits credentials at startup. It does not install a login service or work while the host is asleep or offline. Run `atlas worker run` under a service manager for unattended restarts.

## Run a mission

Start in a JavaScript or TypeScript workspace. This example uses local analysis and makes no model request.

```sh
atlas mission run "Find where invoice totals are calculated" --workflow health
```

On desktop, open **Missions → Local diagnostics**. Describe the code you want to trace and click **Start mission**. Switch back to a conversation while it runs. Return to the mission to inspect stage outputs, or use **Open report** to continue with a model. Opening a report is local. Sending a follow-up shares its context with the selected provider.

![The Missions workspace with Local diagnostics selected](missions.png)

| Workflow | What runs | Result |
| --- | --- | --- |
| `health` | Compiler diagnostics and ranked code search | Local report, even when diagnostics are present |
| `investigate` (default) | Behavior and test coverage in parallel, then a critique and synthesis | Report with the supporting stages kept separately |
| `review` | Independent correctness and maintenance reviews, then a verdict | Prioritized review |
| `implement` | Behavior, test coverage and critique, then one editing stage on a copy | Report and an unverified patch in Arena |

```sh
atlas mission run "Check how retries interact with cancellation" --workflow review
atlas mission run "Handle an empty invoice and add a regression test" --workflow implement
atlas mission list
atlas mission show MISSION_ID
```

Research stages have local read and analysis tools. They cannot edit, launch shell commands, fetch URLs, delegate or start MCP servers. A patch stage gets file tools on a disposable project copy. Nonlocal models still receive prompts and project context. Treat provider extensions as trusted programs running with your account permissions. No mission requests a shell check or applies a patch to the original folder.

## Check the staged patch

Read the final stage to find the Arena ID. In **Arena**, select the candidate, inspect **Changes**, expand **Verify staged patch** and specify a command. The CLI equivalent uses a self-contained check already in the project.

```sh
atlas arena show ARENA_ID 1
atlas arena verify ARENA_ID 1 --check "node verify.cjs"
atlas arena apply ARENA_ID 1
```

The check runs as your user, including code loaded by the command. Review it first. The temporary copies omit ignored files, installed dependencies and protected paths. They do not sandbox commands. In automation, `--trust-check` explicitly authorizes execution.

This verification path is for staged candidates created without a command. Atlas runs the current baseline and the exact patch twice each on separate copies, without another model call. Compare all four logs. A passing baseline means the check alone cannot establish that the change fixed a bug. A failing candidate or inconsistent pass/fail results block application. A completed recheck replaces this candidate’s previous verification logs. Changes to the included source tree after verification require retesting. Recheck with an independent test if a candidate modified tests or files loaded by the checker.

Skipping verification leaves a ready patch eligible for manual application. Review it carefully. Applying creates an undo group in a new session. Use **Activity → Undo last edit** or resume that session and use `/undo`.

## Queue and recover work

```sh
atlas mission queue "Audit error handling in checkout" --workflow review --after 15m --every 1d --runs 3
atlas mission worker
```

A worker processes due jobs while it is running. Alternatively, keep the workspace open on desktop. Nothing installs a system service. `atlas mission worker --once` takes at most one due job and exits. Multiple clients can watch a queue. Each run takes an exclusive lock. Repeats are scheduled from successful completion, with a minimum interval of one minute and 1–30 runs including the first. A repeat that becomes due while Atlas is closed waits for a worker. Each run reads the workspace as it exists at execution time.

| Command after `atlas mission` | Effect |
| --- | --- |
| `stop ID` | Cancel queued work or send a stop request to the active worker |
| `resume ID` | Requeue unfinished stages and reuse completed outputs and remaining budget |
| `repeat ID` | Queue one fresh run using the same definition |
| `remove ID` | Delete an inactive mission record, leaving report sessions and Arena runs intact |
| `show ID --json` | Inspect stage evidence, token counts, report ID and any next scheduled ID |

After a crash, allow at least 30 seconds for the worker lock to expire before resuming. If sources changed, use a fresh run to avoid carrying forward outdated evidence. If the selected endpoint changed, create a new mission. Repeats and retries can incur fresh provider charges. Use provider-side spending caps.

## Define a workflow

Copy [review.json](../examples/review.json) inside your project. Run it from the workspace root. Replace the example model IDs with two configured selections or omit both to use your selected model.

```sh
atlas mission run "Inspect checkout totals" --flow examples/review.json -m provider/model-a -m provider/model-b --steps 8 --tokens 50000
```

The example locates likely files, runs two independent investigations, then asks a final stage to check evidence from both. Each stage sees the original goal, its own instructions and up to 8,000 characters of output from each named dependency. Terminal stages supply the report.

- Use 1–12 uniquely named stages. Put prerequisite IDs in `needs`. Unknown dependencies and cycles are rejected.
- Choose `research` (default), `locate`, `diagnostics` or `patch`. At most one patch stage is allowed and it must be terminal. A patch uses a separate copy.
- Put `model` on a model stage to pin a provider/model. Otherwise Atlas cycles through repeated `-m` arguments. Up to three independent non-patch stages run concurrently.
- Model stages have no request cap by default. Set an optional positive `--steps` budget per stage or leave **Requests per stage** blank in the desktop app. The mission shares an advisory limit of 90,000 reported tokens by default. Parallel requests, incomplete usage reporting and the final call may overshoot it.
- The mission store lives under `~/.atlas/missions` by workspace. Prompts, evidence, activity and reports can contain confidential material. Protect your profile. The model credential vault does not encrypt session data.

## Inspect and refactor

Open **Code intelligence** or use the CLI. Positions use a one-based line and column. These example commands assume a function named `calculateRate` declared with `export function` on the first line.

```sh
atlas code symbols calculateRate
atlas code inspect src/rates.ts:1:17
atlas code diagnostics
atlas code rename src/rates.ts:1:17 hourlyRate
atlas code rename src/rates.ts:1:17 hourlyRate --apply
```

![A checked rename across a definition and its caller](rename.png)

Atlas uses a bundled TypeScript language service in a worker. It collects references, previews a multi-file diff, and compares compiler diagnostics before and after the proposed rename. It refuses detected new diagnostics. Desktop recomputes and validates the preview on apply. The CLI recomputes from current files at invocation. The resulting session groups all changes for undo. In chat, models can call `code`, `rename_symbol` and `edit_set` under the active mode’s permissions. A grouped edit validates each file first and attempts rollback on failure. Keep backups for crashes or external writes.

The service reads eligible JS, JSX, TS and TSX sources, including module variants, with bundled standard libraries. It honors common strictness settings, `baseUrl` and `paths` from the root tsconfig or jsconfig. It skips installed package declarations, external configuration and plugins. Missing dependency types can produce extra diagnostics. Dynamic references, strings, reflection and downstream consumers can escape analysis. Run your actual build and test suite. The analysis limit is 1,800 source files or 12 million characters, with a 1 MiB text-file limit. Narrow the workspace for larger projects.

## Find a conversation and rewind

Open **Search** with Ctrl/⌘ K. Enter at least two characters to search conversation text. The search is local to this workspace and excludes raw tool responses, attachment bodies and hidden model reasoning. Assistant replies can still quote those sources. The scan considers up to 100 recent sessions and 16 MiB of session files, returning up to 30 matching sessions. Large sessions can be skipped.

```sh
atlas recall "rounding boundary"
atlas timeline -r SESSION_ID
atlas timeline 3 -r SESSION_ID
atlas timeline 3 -r SESSION_ID --branch
atlas timeline 3 -r SESSION_ID --apply
```

Choose **one** of the last two commands. Both create a new conversation just before turn 3. `--branch` leaves files alone. `--apply` also restores tracked file-tool changes made in turn 3 and subsequent turns, across the shared workspace. Follow the printed resume command. The original transcript is retained. Its undo operations can conflict with the restored files.

![Timeline showing the proposed file changes before creating a branch](timeline.png)

In the interactive CLI, use `/timeline`, `/fork 3` or `/rewind 3`. On desktop, use **Session options → Timeline**. Atlas checks recorded hashes back through repeated edits, stops on conflicting file contents, and groups the restore for a single undo in the child. This covers file contents tracked by the chat agent since version 0.4. It excludes commands, tools outside Atlas, permissions, directory metadata and external state. Earlier transcripts support chat branching. New branches have their own undo history.

## Turn a session into a skill

Choose **Session options → Create skill**. Write Markdown manually or select **Draft with model**. The draft request includes excerpts of user and assistant text plus tool names and completion status. It excludes raw tool results, call arguments, direct attachments and hidden reasoning. Text excerpts can still include sensitive information. Review the selected model, remove private details and unsafe instructions, and save only after reading the procedure.

![Reviewing editable Markdown before saving a personal skill](skill.png)

In the interactive CLI, `/learn review-invoices` asks before sending and saving. The standalone form prints Markdown. This workflow gives you an editable file to review before installing.

```sh
atlas learn -r SESSION_ID > draft.md
atlas skill save review-invoices -f draft.md
atlas skill show review-invoices
atlas skill run review-invoices "Review the partial refund calculation"
```

The personal copy lives at `~/.atlas/skills/review-invoices/SKILL.md`. It is available across workspaces. Save refuses existing names. Workspace skills under `.agents/skills` take precedence at load time. Check `atlas skill list` and `atlas skill show NAME` in the destination project. Use **Search → Use skill** or `/skill NAME TASK` to attach a skill’s text to a specific turn. Skills provide instructions and cannot grant permissions.

## See a page or a window

In **Visual workspace**, type a URL. Choose a viewport, add optional steps, then select **Capture**. Inspect the page, its text, horizontal overflow, missing image descriptions and page errors. **History** holds local captures. Select an earlier capture of the same size as a comparison to see changed pixels. **Window** lists windows the operating system lets Atlas capture. Review a still image and select **Attach to chat** before sending it to a vision model. Window capture depends on screen recording permissions and the desktop environment.

![Desktop preview of a travel plan before sending to a model](browser.png)

Install a current Chrome, Chromium or Edge, or set `ATLAS_BROWSER` to a sandbox-capable Chromium executable. In a terminal, run `atlas browse https://example.org --device phone`. Add `--compare ID` for a stored baseline. Use `atlas browse list` and `atlas browse forget ID`. For a trusted test page with a field labelled Name and a Preview button, supply `--flow examples/browser.json` using [this example](../examples/browser.json). Target visible text, field labels for fill, or a CSS selector prefixed with `css:`. Steps support click, fill, press, scroll and expect. Command execution is immediate when you run a flow.

The separate Visual workspace and CLI testing tool creates a new browser profile per run, blocks service workers and WebSockets, and filters browser requests to the selected origin. External fonts, embedded media, third-party APIs and some sites may fail. This is a browser testing tool, not network isolation. Clicks and fills can change real accounts and submit data. Avoid secrets. URLs, visible page text, diagnostics, action targets and PNG screenshots can contain private information. They stay under `~/.atlas/captures` until removed. In chat, a browser action asks for approval even in Edit mode. Page text goes to the selected model. The approval shows if a screenshot will be included as well. Deleting a capture leaves earlier conversation records intact.

## Work on a document

Open **Workbench** to find a file, or choose **Edit in Workbench** beside any Atlas answer. Press Ctrl/⌘ S to save an editable tab. You can preview Markdown, save a copy or export paragraphs and headings to a new Word document. The Word exporter does not reproduce complex formatting. Edits to text files create an undo session. A Word export creates a separate file and never replaces an existing one. Unsaved tabs stay in memory only until you close Atlas.

![A Word document in the Atlas workbench](workbench.png)

Click the **paperclip** in chat to select one or several files with your system file picker, or drag files directly onto the conversation. Files can come from outside the workspace. A selection attaches a snapshot of each individual file. It leaves the originals in place. Remove and reattach a file to refresh it after an edit. Search for **Find file in workspace** if you prefer to browse the current folder by name.

Choose up to 20 files with the picker or drag and drop. Supported inputs include UTF-8 text up to 1 MiB per file, PDF, DOCX, PPTX and XLSX documents, and up to four PNG, JPEG or WebP images of at most 4 MiB each. A screenshot counts toward the image limit. Protected paths such as private keys and environment files remain blocked.

Atlas extracts text locally before sending it to the selected model. You can also use `atlas read report.pdf` to read it locally or `atlas word outline.md report.docx` to create a Word document. Only the main Word body, slide text, cached spreadsheet values and searchable PDF text are extracted. Layout, charts, macros, images, scanned text and recalculating formulas are outside this reader. Check critical values against the source. The limit is 16 MB per document and 60,000 combined text characters per attachment request.

The **Terminal** panel runs commands you enter. Each runs in a fresh shell with your account permissions, a two-minute timeout and bounded output. Commands are outside file undo. **Git** shows status, recent commits, branches, worktrees and the tracked diff. Installed developer tools must be on your PATH.

In the terminal app type `/pick` or start with `atlas desk` to browse actions, sessions, files and models. Type to filter, Tab to switch categories, arrow keys to navigate, Enter to select, Esc to go back. Set `ATLAS_PLAIN=1` for simple numbered login and model selection.

### Additional languages

You can query an installed language server for `hover`, `definition`, `references` or `documentSymbol`. Add trusted executables to the **user** config file, indexed by lowercase extension.

```json
{
  "languageServers": {
    "py": {
      "command": "pyright-langserver",
      "args": ["--stdio"],
      "languageId": "python"
    }
  }
}
```

Run `atlas lsp hover src/report.py:12:9`. Coordinates use one-based lines and UTF-16 columns. Each query starts a fresh server and times out after 30 seconds. A language server runs with your account permissions and can load workspace plugins. Chat requests require explicit approval.
