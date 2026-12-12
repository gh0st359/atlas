# Models, tools and storage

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

Both clients use `~/.atlas` by default (on Windows, `%USERPROFILE%\.atlas`). Set `ATLAS_HOME` to isolate profiles. Keep this folder outside your repository. Atlas writes account-level configuration to `config.json`. Credentials entered interactively are **plain text** in this file. Prefer environment variables supplied by a secret manager. The GUI inherits variables from the process that launched it. Protect the folder with OS account permissions.

Local session JSON includes prompts, file attachments, tool outputs, model responses, edit snapshots and undo history. Memory lives separately per canonical workspace path and is included in future model requests for that workspace. Show it with `/memory` and remove it with `/memory --clear`. Deleting one session does not clear memory or other forks. Removing the whole Atlas home after closing both clients erases local state. It cannot remove data already sent to providers.

The file tools reject symlinks, paths outside the workspace, the Atlas profile and some common credential paths. The file list and search respect the root .gitignore and skip common build directories. These are guardrails, not a security sandbox. Explicit reads can access ignored files. Never give an agent access to an untrusted project alongside secrets.

An approved command runs with **your OS permissions**, using sh or Windows PowerShell. It can access the filesystem and network beyond the project. Atlas filters common secret variable names for child shells, but commands can still access user data. Tool output goes back to the model. Only approve commands and endpoints you understand. Treat content from files and remote systems as untrusted.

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

## Run limits

The default parent loop has 30 model requests per task. Use CLI `--steps` for 1–200. The parent can fan out up to three read-only workers at once, with six workers per task and up to six model requests each. Workers use the same provider and consume additional tokens. Tool output is bounded. The history window normally targets 90,000 characters, keeps complete tool groups and abridges earlier activity. It is an estimate and can exceed a small model’s context.

Shell timeout is 120 seconds. Model request deadline is five minutes. Atlas retries certain transient HTTP failures twice. Text file tools support UTF-8 up to 1 MiB. Attach up to 60,000 text characters in total or up to four PNG, JPEG or WebP images of 4 MiB each. Use version control before large automated changes.

See [Verifying Atlas](verification.md) to repeat the native smoke checks or exercise the CLI-to-desktop handoff with a local model.
