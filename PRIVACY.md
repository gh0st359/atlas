# Atlas privacy guide

Atlas stores your work on the computer running Atlas. Which data leaves it depends on the model, web pages, tools and integrations you choose.

## What stays on disk

- The default profile is `~/.atlas` or `%USERPROFILE%\.atlas` on Windows. Set `ATLAS_HOME` for a separate profile. It can contain prompts, attachments, responses, tool output, edits and undo history, saved screenshots, memories, jobs and settings. These records are generally plain text or ordinary files. Protect the profile and its backups.
- New provider keys entered in Atlas use the operating system's credential store by default. Mac desktop caches successful Keychain access until lock, sleep, user switch or window close. With **This session only**, a key stays in memory until forgotten or the window closes. The [configuration guide](docs/configuration.md#data-and-execution) explains encrypted vault setup and migration from older versions. Custom headers, scripts and integration settings can contain unencrypted secrets.
- Desktop stores interface preferences such as pinned tools locally. Browser tabs share a temporary profile. Hide the browser to preserve tabs during the session. Close all tabs to clear site storage. Saved captures and sent messages have their own storage.

## What can leave your computer

- Your selected model provider receives the conversation context needed for each request. Depending on the mode and tools, this can include attachments, images, instructions, file excerpts, memories and tool results. A provider can retain information under its own terms. Switching providers mid-session can send earlier context to a new provider.
- Websites receive browser requests. Search terms entered in the browser go to DuckDuckGo. The built-in browser lets you review an excerpt before adding it to chat. An approved browser tool or integration can return information directly to the model.
- In Agent and Edit, approving live browser use sends page text, control labels and link paths to your model. The approval indicates when a screenshot is requested. With **Full access**, browser actions, text sharing and screenshots can run without additional prompts. These results, entered text and actions can remain in the conversation. Sites may receive text as it is typed, even before you submit a form. Tabs share cookies during the session. Use **Add to chat** in Chat mode for a hand-picked excerpt.
- Local models require a separately configured endpoint. Check its address, model routing, optional embedding provider and integrations before handling sensitive data. A local model alone does not prevent network access by tools or commands.

## Manage your data

Start a new conversation for a clean history. Use session options to delete a saved conversation and manage memories separately. Use `atlas logout PROVIDER` to remove an Atlas-saved provider key. Remove environment variables separately. Stop scheduled work and close both clients before moving or deleting your profile. Keep backups of anything you want to retain. Removing local data leaves exported files, backups, submitted reports and data already sent to third parties outside Atlas's control.

Do not include private content, keys or confidential filenames in public feedback.
