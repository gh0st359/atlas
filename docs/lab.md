# Atlas Lab

Start with a task you repeat. Copy [the sample](../examples/lab.json) into the folder you opened. In **Intelligence → Lab**, choose the file and enter one or more model IDs separated by commas. Choose **Compare models** or **Improve instruction** and run the checks.

```sh
atlas lab run examples/lab.json -m ollama/llama3.2 --runs 2
atlas lab improve examples/lab.json -m ollama/llama3.2
atlas lab list
atlas lab show ID
atlas lab adopt ID meeting-notes --apply
```

Use your own installed or hosted model IDs. To compare two models, repeat `-m`. The result includes per-example answers, failed checks, median response time, tokens and cost per pass when prices are configured. Tests that miss their target return exit code 2. Use `--json` for machine-readable output.

Each JSON case needs a unique `id`, a `prompt` and at least one positive check. Use `exact` for a complete answer ignoring surrounding whitespace, `includes` and `excludes` for lists of case-insensitive phrases, or `json: true` for valid JSON. A JSONL file can hold one case per line. Limit each experiment to 60 examples, five models, five repeats and 300 graded responses. The usage limit is checked between calls using provider-reported counts. Services can charge for unreported usage.

For improvement, set `heldOut: true` on some examples. Atlas proposes an instruction using the training results. The reserved examples stay out of that prompt. Both instructions are evaluated on the reserved examples. A proposal must improve at least one result in each set and lose none, with zero errors. Read it before saving a new skill. No automatic changes to model weights, permissions, existing skills or system instructions occur. Keep a fresh final test set for independent evaluation.

Example inputs go to the selected providers. Tools are disabled during checks. Results and proposals can contain sensitive information and remain in your local Atlas profile.

## Workflow templates

Install reviewed stages as a personal plugin. Check the content and digest before using `--apply`. Atlas saves a snapshot in your profile. The template can specify read-only stages and dependencies. You choose the model when starting a mission.

```sh
atlas plugin install examples/decisions.json
atlas plugin install examples/decisions.json --apply
atlas mission run "Review our delivery schedule" --plugin decisions
atlas plugin list
atlas plugin remove decisions --apply
```

## Connect a local tool or another workstation

Generate a random token with at least 32 characters and supply it in `ATLAS_SERVICE_TOKEN` to the server and client only. Start `atlas worker start` separately in a trusted folder. Then start `atlas serve --port 7731 -m provider/model --tokens 30000` in the same folder. The service listens only on 127.0.0.1. For another machine use a private SSH port forward, a separate token per server and one local port per host. No remote shell or public listener is provided.

Anyone with the token can read finished mission reports in this folder and request model work that reads folder contents and incurs charges. Use a dedicated workspace. The server fixes the model, time and token limits and accepts only brief, team, review, investigate and health. It lists up to 100 recent missions. A queue with twelve active or pending tasks rejects new submissions.

```js
import { atlasClient } from "@gh0st359/atlas/client"
const client = atlasClient({port: 7731})
const stop = client.watch(jobs => console.log(jobs))
const job = await client.queue("Summarize this week's decisions", "brief")
console.log(await client.show(job.id))
stop()
```

Install Atlas as a dependency of the calling project to use that import. Clients can also send a Bearer token to GET or POST `/v1/missions`, GET `/v1/missions/ID`, or subscribe to `/v1/events` over WebSocket. POST a JSON object with `prompt` and `workflow`. The service rejects browser origins. A submitted task persists across disconnects. Use the mission controls in Atlas to stop it.
