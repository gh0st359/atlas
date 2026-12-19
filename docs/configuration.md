# Models, tools and storage

For scheduling, code analysis, session history and skill creation, see the [workflow guide](workflows.md).

## Model setup

Use `atlas login` or the desktop model picker. Pick a preset and an exact model ID supported by your account. The built-in list contains suggestions. You can enter any model ID, including IDs with slashes, or use `atlas models PROVIDER --refresh` if the service exposes a compatible models endpoint. Choose a streaming, tool-capable model. Image input and reasoning effort depend on the selected model.

| Service | Configuration |
| --- | --- |
| OpenAI | `OPENAI_API_KEY` · Responses |
| Anthropic | `ANTHROPIC_API_KEY` · Messages |
| Google Gemini | `GEMINI_API_KEY` · generateContent |
| DeepSeek | `DEEPSEEK_API_KEY` · Chat Completions |
| OpenRouter | `OPENROUTER_API_KEY` · Chat Completions |
| Amazon Bedrock | Configure region and credentials in the standard AWS SDK chain. Select a ConverseStream model or inference profile. |
| Ollama | Start Ollama, install a tool-capable model, then select its exact local name. Uses localhost port 11434. |
| LM Studio | Start the server on port 1234 and select its loaded model. |
| Azure OpenAI | Choose Custom endpoint, protocol azure, base URL ending in /openai/v1 and deployment name as model ID. |
| Other gateways | Use a unique provider name and an API base URL including its version, without the final method. Choose chat, responses, anthropic or gemini. |

Presets are routing defaults. Provider-side model names, auth requirements and support for tools can change independently of Atlas. The current catalog is defined in [models.js](../src/models.js). `atlas logout PROVIDER` removes a saved key and custom provider registration. Environment variables take precedence and remain in your environment.

## Data and execution

Both clients use `~/.atlas` by default (on Windows, `%USERPROFILE%\.atlas`). Set `ATLAS_HOME` to isolate profiles. Keep this folder outside your repository. Atlas writes account-level configuration to `config.json`. New provider keys entered interactively go to the OS credential store by default. This requires an unlocked keychain, Windows Credential Manager or Linux Secret Service and the optional native keyring module. For headless systems, supply the provider's environment variable through a secret manager, or set a strong random `ATLAS_VAULT_KEY` of at least 16 characters **before** login. This latter option stores encrypted provider keys in config.json with scrypt and AES-256-GCM. Both clients need the same passphrase in their environment to unlock them. Lost passphrases cannot be recovered. If secure storage is unavailable, saving a new provider key fails.

**Fewer Keychain prompts on Mac.** Desktop reuses a successfully unlocked provider key in memory for that provider and endpoint. The app drops this cache on screen lock, sleep, user switch or window close. macOS may still ask when a key is first used, after a lock or after you install another build. Atlas cannot dismiss an operating system prompt for you.

**Use a key without saving it.** In desktop Models, enter a key and choose **Key storage → This session only** before choosing **Use model**. Atlas keeps that key in memory until you close the window or choose **Forget temporary key**. Model and endpoint settings still persist. This leaves any previously saved key in place for later use. Temporary keys are available to tasks in this desktop process. The CLI has separate credentials unless you previously saved a key or configured an environment variable.

Run `atlas secure` to migrate recognized legacy plaintext keys. Until migrated, those keys remain readable in config.json. Custom HTTP headers, MCP settings, model input, logs, workspace memory, session history and Arena runs are still plain text on disk. Avoid embedding credentials in prompts and headers. Protect the folder with OS account permissions. The GUI inherits environment variables from the process that launched it.

Local session JSON includes prompts, file attachments, tool outputs, model responses, edit snapshots and undo history. Memory lives separately per canonical workspace path and is included in future model requests for that workspace. Show it with `/memory` and remove it with `/memory --clear`. Deleting one session does not clear memory or other forks. Removing the whole Atlas home after closing both clients erases local state. It cannot remove data already sent to providers.

The file tools reject symlinks, paths outside the workspace, the Atlas profile and some common credential paths. The file list and search respect the root .gitignore and skip common build directories. These are guardrails, not a security sandbox. Explicit reads can access ignored files. Never give an agent access to an untrusted project alongside secrets.

A command runs with **your OS permissions**, using sh or Windows PowerShell. It can access the filesystem and network beyond the project. Atlas filters common secret variable names for child shells, but commands can still access user data. Tool output goes back to the model. Only approve commands and endpoints you understand. Desktop Agent’s Full access setting authorizes subsequent tools in this chat without further prompts. Treat content from files and remote systems as untrusted.

## Profile example

Merge these fields into your existing config with Atlas closed. This example configures a local gateway and leaves an example MCP server disabled.

```json
{
  "model": "lab/team-model",
  "providers": {
    "lab": {
      "api": "chat",
      "baseUrl": "http://127.0.0.1:8088/v1",
      "models": ["team-model"],
      "env": "LAB_API_KEY",
      "keyless": true,
      "contextChars": 64000,
      "streamUsage": false
    }
  },
  "servers": {
    "docs": {
      "disabled": true,
      "command": "node",
      "args": ["/absolute/path/to/your/trusted-server.mjs"]
    }
  }
}
```

Custom HTTP providers can add `headers`. Use HTTPS for remote endpoints. Disable `streamUsage` for Chat Completions servers that reject stream options. Use `keyless` only for servers that need no credentials. Atlas does not automatically start a model server.

## Project context and MCP

- Add project conventions to the root `AGENTS.md`. Atlas includes up to 12,000 characters.
- Place optional skills in `.agents/skills/<name>/SKILL.md` or `~/.atlas/skills/<name>/SKILL.md`. Atlas lists the names and can load their text on demand. Workspace names take precedence.
- Only add trusted MCP servers. Configured stdio processes start automatically in the workspace for Agent and Edit runs, before any tool call approval. Use `command`, `args` and optional `env`, or a streamable HTTP `url` and optional `headers`. Calls require approval. Plan mode and research workers skip MCP entirely.

## Private model adapter

For a protocol beyond the built-in adapters, register an ES module under your own profile. For example, use this entry under `providers` and place the corresponding module in `~/.atlas/providers/internal.mjs`.

```json
{"internal":{"api":"extension","models":["coder"],"env":"INTERNAL_API_KEY"}}
```

Export an async generator named `stream`. It receives the provider (including model and resolved key), system prompt, message history, tool schemas, reasoning level and AbortSignal. Translate that data into your service format. Emit text fragments, complete tool calls and exactly one final done event. The following illustrates the interface using your own client module.

```js
import { generate } from "./client.mjs"

export async function* stream({ provider, system, messages, tools, signal }) {
  const response = await generate({ model: provider.model, key: provider.key, system, messages, tools, signal })
  if (response.text) yield { type: "text", text: response.text }
  for (const call of response.calls || []) {
    yield { type: "call", id: call.id, name: call.name, args: call.args }
  }
  yield { type: "done", usage: { input: response.inputTokens, output: response.outputTokens } }
}
```

Messages use `role` and `text`. Assistant calls contain `id`, `name` and `args`. Tool results carry the corresponding `id`, `name`, result text and an optional `error` flag. Images carry base64 `data` and `mime`. The adapter is trusted code with full process access. Install only modules you have reviewed. Restart after editing an adapter.

## Arena

- Start with `atlas arena "task" --check "node check.cjs"`. Give one to four `-m provider/model` arguments or use the default two runs of your selected model. Choose **Arena** on desktop to configure the same comparison. Each agent has file tools in a separate snapshot. Agents cannot invoke the shell, MCP or fetch tools in Arena.
- A check runs on a fresh copy of the baseline and each proposed patch. Supply a self-contained check or a trusted external test harness. Copies include uncommitted files and skip symlinks, ignored files, protected paths and common build directories such as node_modules. Limit each source snapshot to 18,000 files, 50,000 directory entries and 192 MiB. Allow enough temporary storage for multiple copies. If dependencies are missing, a passing test in your normal checkout can still fail here.
- The command, model code and test scripts run under your account. Review them and use a disposable or isolated environment where appropriate. An edit to a file explicitly named in the command is blocked. A candidate could still alter indirectly loaded checks or exploit a weak test. Review the output and rerun tests after applying. The command and its output can reach your selected model. Arena can include up to about 6,000 characters from small source files named in the task before the first tool call.
- By default, attempts have no request cap, one repair and a budget of 120,000 reported tokens per candidate. Set `--steps` to a positive integer and `--repairs` from 0 to 3. A failed edit with no diff can use one repair to regenerate a single small file explicitly named in the prompt. If both the baseline and the final attempted patch fail, `--salvage` tries up to six smaller patches per candidate by omitting one change at a time. The first passing subset is available for review.
- Without a check, edited candidates appear as **Ready** and are unverified. When a check was supplied only passing candidates can be applied. Atlas refuses an apply if an affected file has changed since the snapshot. A run may be applied once. `atlas arena apply ID NUMBER` prints the new session ID. Resume with `atlas -r SESSION` and use `/undo` to revert the group.
- Use `--json` for progress and final results. Noninteractive checks require explicit `--trust-check`. Exit status 2 means no usable patch. Run history and full before/after snapshots for changed files live under `~/.atlas/arena`.

## Local repair

Choose a JavaScript implementation and a check that fails on the current code. Local repair uses the Acorn parser and an Atlas search over operator and method substitutions. Each trial changes one token in a separate copy. Examples include switching an inclusive comparison, replacing a mutating array operation with a copying counterpart, or changing a rounding function. An optional line number restricts the search to expressions with an operator or method on that line.

- Supported inputs are parseable .js, .mjs and .cjs files up to 128,000 characters. TypeScript, JSX, syntax errors and fixes requiring coordinated edits are outside this search. Files named directly in the check and common test or spec paths are excluded.
- Trials default to 12 and are limited to 1–32. The first passing trial triggers a second baseline check and a second candidate check. Atlas withholds the patch if the baseline starts passing or the candidate stops passing. Local search has a three-minute deadline following the initial baseline. Budget for up to three checks in addition to the trial count.
- Local repair never calls a language model. The verification command is unrestricted and may itself use the network. Use the same precautions as for Arena. A passing patch can still violate an untested requirement. Review every diff.
- Run alone with `atlas repair file.js --check "node verify.cjs"`. Use `atlas arena "task" --repair-file file.js --check "node verify.cjs"` to include the search alongside up to three model candidates. Review, apply and undo work as for other Arena runs.

## Run limits

Desktop and terminal tasks have no default model request cap. They can keep using paid tokens until completion, cancellation or an error. Press Stop or Esc in the desktop app, or Ctrl+C in the terminal. Use CLI `--steps N` to set a positive request cap for the parent and each worker. The parent can fan out up to three read-only workers at once, with six workers per task. Workers use the same provider and consume additional tokens. Set `--tokens` to share an advisory usage limit between the parent and its workers. Atlas checks reported usage between requests. Concurrent calls, the last response and missing provider counts can cause overshoot. Use provider-side spending limits for billing controls. A follow-up sent mid-run takes effect at the next safe point.

Use `atlas locate "concept"` to rank paths, symbols and excerpts offline. The in-memory index scans up to 12 MB of eligible text with a 384 KB limit per file. Large, ignored or binary files can be absent. Tool output is bounded. The history window normally targets 90,000 characters, keeps complete tool groups and abridges earlier activity. It is an estimate and can exceed a small model’s context.

Shell timeout is 120 seconds. Model request deadline is five minutes. Atlas retries certain transient HTTP failures twice. Text file tools support UTF-8 up to 1 MiB. Attach up to 60,000 text characters in total or up to four PNG, JPEG or WebP images of 4 MiB each. Use version control before large automated changes.

See [Verifying Atlas](verification.md) to repeat the native smoke checks or exercise the CLI-to-desktop handoff with a local model.

## Intelligence

![Workspace memory editor](memory.png)

Use **Intelligence** for notes, model routing and usage. In the CLI, try `atlas mind add "Always compare supplier prices before tax" "#suppliers"`, `atlas mind find pricing`, `atlas mind pin ID` (toggle) or `atlas mind forget ID`. Tags link related notes. Atlas ranks words, concepts, shared tags and pins, and adds up to six matching notes within 4,500 characters to ordinary chat turns. Deleting a note affects future retrieval. The per-workspace store and recent usage logs in `~/.atlas/knowledge` are local plaintext. For vector search, install a local Ollama embedding model and run `atlas mind embed nomic-embed-text`. This sends approved notes and chat queries to the local Ollama API at 127.0.0.1:11434. Query failures fall back to keyword matching. Use `atlas mind embed off` to remove saved vectors.

```sh
atlas route set quick provider/fast
atlas route set deep provider/reasoner
atlas route set code provider/coder
atlas route set vision provider/image-reader
atlas route set fallback provider/backup
atlas route test "Plan a fundraiser"
atlas -m auto "Plan a fundraiser"
atlas route price provider/fast 1.25 5
atlas usage
```

Replace the IDs with configured models. Only the quick route is required. Routing is opt-in for chat and uses attachments, prompt length and keywords. The fallback may receive the entire request on a provider error before streamed text begins. Use `atlas route set fallback off` to disable it. Selecting a single model bypasses routing. Rates are USD per million input and output tokens. Recent usage samples the last 2 MB of model-call records for this workspace, excluding prompt text. Estimates cover calls with reported tokens and configured prices only. This is not a billing statement. Arena uses disposable workspace copies and direct helper calls such as skill drafting are outside the chat meter.
