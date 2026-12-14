# Working in the terminal

Run `atlas` inside a folder. On first use, pick a provider and model, choose Ollama or LM Studio if you run models locally, or select **Explore Atlas** to look around. Key entry is masked. Setup saves your choice without sending a test message. Run `/login` to connect again. A configured model can send your prompts and file contents to its server.

Use `/mode chat` or `atlas --mode chat` for a conversation with no tools. Atlas sends your current conversation and any attachments. It skips automatic memory retrieval, project instructions, skills and MCP. Start a new session to leave out earlier messages and tool results.

![Atlas answering from the attached itinerary with Qwen3 running locally](terminal.png)

| Key | Action |
| --- | --- |
| Ctrl K or / then Tab | Search commands, conversations, files and models. Tab changes category. |
| Ctrl R / Ctrl P / Ctrl N | Resume a conversation, switch models or start fresh |
| Enter | Send a task. During a response, send a follow-up for the next step. |
| Alt Enter | Insert a newline. Multi-line paste stays in the composer. |
| Tab after a command prefix | Complete the command or show matches |
| ↑ / ↓ | Recall previous entries in this terminal |
| Page Up / Page Down / End | Read earlier messages or follow the latest reply |
| Ctrl B / Ctrl T | Toggle the side panel on wide terminals or expand tool details |
| Esc | Cancel a choice, clear a draft or interrupt a task |
| Ctrl C | Stop a task. At an empty prompt, exit. |

For a first task, press Ctrl K, Tab to **Files**, choose a document and ask “What dates do I need to remember?” Review tool requests with the arrows. Press **y** to allow once, **n** to decline. Use `/mode` to switch to read-only planning. The side panel appears at 110 columns.

For screen readers or basic terminals, use `atlas --plain` or set `ATLAS_PLAIN=1`. A quoted command, piped input and `--json` retain their original line-oriented output for scripts. Providers that return a single response only show text when it arrives.
