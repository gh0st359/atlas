# Verifying Atlas

## Build and run checks

The first desktop build uses the application code in [88c8219](https://github.com/gh0st359/atlas/commit/88c8219). The [native workflow](https://github.com/gh0st359/atlas/actions/runs/49042092565) runs the engine and Electron tests before packaging on each host. The repository also contains follow-up tests for workspace memory and MCP. Run `npm ci`, `npm test` and `npm run test:desktop` in a clean checkout to repeat the full suite.

The default engine tests isolate the Atlas profile in a temporary folder. They check split streaming data, request translation, permission denial, read-only mode, approvals, recovery, path restrictions, undo conflicts, parallel readers, memory, a private adapter, a piped CLI task, shell output, cancellation and an actual MCP stdio exchange. No test tokens grant access to a hosted model.

The desktop test launches Electron against a local HTTP fixture, configures a provider, submits a prompt, approves the diff, checks the file, undoes the edit, and exercises settings and keyboard shortcuts. Set `ATLAS_EXEC` to the absolute path of an extracted executable to test a package. Use `SHOTS` to capture the welcome view, approval prompt, activity view and dark theme.

## Manual local inference and handoff

This acceptance check used a real Qwen3 0.6B Q8 model through llama.cpp b13171 with tool calling enabled, an 8K context, thinking disabled and an isolated disposable project. Neither the weights nor the inference service ship with Atlas.

1. Install the CLI from the repository. Start a trusted OpenAI-compatible local model server. Select **custom** in `atlas login`, then enter the short name `local`, API root ending in /v1, chat protocol and the exact model ID. Refresh with `atlas models local --refresh`.
2. In a new empty project folder create `note.txt` containing a unique short test code. Do not include it in the first prompt.
3. Run `atlas --mode plan --json "Read note.txt with the read tool and return the unique test code exactly as written."` Verify a read call, a tool result containing the code and a correct answer.
4. Run `atlas -c --mode edit --json "Use the write tool once to create result.txt containing only the code from the previous turn. After writing, say done."` Verify the session ID is unchanged. Inspect the actual file independently.
5. Open the same project folder in the packaged desktop app using the same profile. Reopen the session from the sidebar. Check the model response and the patch in Activity. Select **Undo last edit**, confirm that result.txt disappears and verify that note.txt is unchanged.

The Linux handoff check succeeded with the read code repeated explicitly in the write prompt. Model decisions can vary. This check measures the transport, tool loop, session history and desktop handoff. It does not establish comparative task quality or certify every provider.
