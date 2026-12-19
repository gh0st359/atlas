# Atlas

**A personal AI assistant for macOS, Windows and Linux.** Work with your files, ask Atlas to use a browser while you watch, draft a document or fix a bug. Choose a model on your computer or connect a provider you trust. Desktop and terminal share your sessions.

**[Get Atlas 1.3.0 · Early access](https://github.com/gh0st359/atlas/releases/tag/v1.3.0)** · [Watch the launch film](docs/launch/move-the-moon-30s.mp4) · [Try the eclipse](docs/launch/README.md) · [First steps](#your-first-task) · [Model setup](docs/configuration.md) · [Support Atlas on Ko-fi](https://ko-fi.com/henryhilf)

**[Watch Atlas fix a three-body simulation](docs/launch/gravity/gravity.mp4)** · [Break the orbit yourself](docs/launch/gravity/README.md) and run the same 1,000-orbit test.

![A Lisbon itinerary beside a question about the trip budget in Atlas](docs/live-browser.png)

[**Watch Atlas plan a day in Lisbon for two**](docs/launch/lisbon-for-two.mp4) · 45 seconds. Follow the cursor as Atlas checks the forecast, finds another boat after a sailing sells out and saves a calendar file. [How the demo works](docs/workflows.md#lisbon-for-two)

## Install

> [!IMPORTANT]
> **Early access.** The Mac app has an ad-hoc signature and lacks Apple notarization. Windows packages lack a publisher signature. Gatekeeper or SmartScreen may block these downloads. Keep system protections enabled. If installation is blocked, review the [local build instructions](docs/build.md) or use the terminal with Node.js. Back up important files before trying automated edits.

| Your computer | Desktop | Portable terminal |
| --- | --- | --- |
| Mac with Apple Silicon | [DMG](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-1.3.0-mac-arm64.dmg) · [Mac guide](docs/mac.md) | [arm64 archive](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-CLI-1.3.0-darwin-arm64.tar.gz) |
| Intel Mac | [DMG](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-1.3.0-mac-x64.dmg) · [Mac guide](docs/mac.md) | [x64 archive](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-CLI-1.3.0-darwin-x64.tar.gz) |
| Windows x64 | [Installer](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-1.3.0-win-x64.exe) | [ZIP](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-CLI-1.3.0-win32-x64.zip) |
| Linux x64 | [AppImage](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-1.3.0-linux-x86_64.AppImage) | [x64 archive](https://github.com/gh0st359/atlas/releases/download/v1.3.0/Atlas-CLI-1.3.0-linux-x64.tar.gz) |

[Check your download](docs/releases/1.3.0.md#verify-your-download) · [SHA-256 checksums](https://github.com/gh0st359/atlas/blob/main/docs/releases/1.3.0-SHA256SUMS) · [All packages](https://github.com/gh0st359/atlas/releases/tag/v1.3.0)

**Desktop** · On a Mac, drag Atlas to Applications. On Windows, run the installer. On Linux, mark the AppImage executable and launch it. If your distribution lacks FUSE, use the Linux desktop tar archive on the release page.

**Terminal** · Extract the whole portable archive and add its Atlas folder to your PATH. If you already have Git, npm and Node.js 22.19 or newer, install in one line.

```sh
npm install --global git+https://github.com/gh0st359/atlas.git#v1.3.0
```

Run `atlas` in a trusted folder. Use `atlas doctor` for an offline setup check. To remove the npm installation, run `npm uninstall --global @gh0st359/atlas`. This leaves your local profile intact.

**New in 1.3.0** · Rename or delete chats from the sidebar, copy either side of a conversation and follow Atlas through longer browser tasks. There’s no default model request cap. Long runs can incur ongoing charges. Stop a desktop task with **Esc** or set an optional CLI budget with `--steps` or `--tokens`. [Release notes](docs/releases/1.3.0.md)

## Your first task

1. Open a folder you trust. Try a folder with copies of a few meeting notes.
2. Choose **Select model** on desktop or use `atlas login`. Bring a provider account or run a [supported local model](docs/configuration.md). Atlas includes no model subscription or model weights. Provider charges may apply.
3. Switch to **Chat** and attach your notes with the paperclip or drag them into the conversation. In the terminal, use `/mode chat` and `/attach notes.md`.
4. Ask *“What did we decide? Make a checklist with owners and deadlines, and flag anything that’s still unclear.”*

**Chat** uses the conversation and your attachments. **Plan** can inspect workspace files. **Agent** asks before changes and commands by default. **Edit** can change files automatically. Start a fresh Chat session to keep past tool results out of a new request.

In a trusted workspace, choose **Agent → Default → Full access** in the desktop composer to let Atlas run tools without asking each time. Commands run with your account permissions. [See what that allows](docs/workflows.md#choose-agent-permissions).

> [!CAUTION]
> The model you choose can receive file contents, conversation history and tool output. Approved commands run with your account’s access to files and the network. Review commands before allowing them. [Privacy](PRIVACY.md) · [Safe use and reporting](SECURITY.md)

## Make Atlas your own

[Watch a 27-second desktop walkthrough](docs/atlas-desktop.mp4) of a trip budget and an itinerary side by side.

| What you want to do | Where to start |
| --- | --- |
| Have Atlas work on a page | Open **Browser → Use tab**, say what you want, then review the steps. Watch the pointer and typing or choose **Take over**. [Watch the short demo](docs/live-actions.mp4) · [How it works](docs/workflows.md#let-atlas-use-the-browser) |
| Compare a web page with a document | Open **Browser**, highlight a passage and choose **Add to chat**. Review the excerpt before sending. |
| Draft a document or read a spreadsheet | Open **Tools → Workbench**. Edit a response, preview Markdown or export a Word draft. |
| Run recurring research | Open **Tools → Missions** to schedule a task and inspect each stage. |
| Fix a bug | Use **Tools → Arena** to compare approaches, run checks and review the patch before applying it. |
| Find a previous conversation or change a setting | Press **⌘ K** on Mac or **Ctrl K** on Windows and Linux. Pin frequent tools in the sidebar. |

![Atlas in a terminal turning an itinerary into a checklist](docs/terminal.png)

[Desktop workflows](docs/workflows.md) · [Terminal guide](docs/terminal.md) · [Commands and automation](docs/commands.md) · [Lab and plugins](docs/lab.md) · [Build from source](docs/build.md) · [Test results](docs/verification.md)

## Feedback and license

[Report a bug or suggest a feature](https://github.com/gh0st359/atlas/issues/new/choose). Please remove private files, prompts and credentials from reports. Follow the [security policy](SECURITY.md) for sensitive issues.

**Atlas is proprietary.** The [license](LICENSE) allows you to inspect, build, install and use Atlas personally or internally at work. Redistribution and derivative products require separate permission, subject to the exceptions in the license. Third-party components retain their own terms.
