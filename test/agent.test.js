import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-"));
const root = fs.realpathSync(dir);
process.env.ATLAS_VAULT_KEY = "synthetic-ephemeral-test-key";
process.env.ATLAS_HOME = path.join(root, ".data");
const { fresh, open, fork, sessions, persist, exclusive, configure } =
  await import("../src/store.js");
const { run, context, totals } = await import("../src/agent.js");
const { connect, lookup } = await import("../src/models.js");
const { read, undo } = await import("../src/files.js");
const { complete, request } = await import("../src/protocols.js");
const queue = [],
  sent = [];
const server = http.createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  sent.push({
    body: JSON.parse(body),
    url: req.url,
    auth: req.headers.authorization,
  });
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const event of queue.shift() || []) {
    const buf = Buffer.from("data: " + JSON.stringify(event) + "\r\n\r\n");
    res.write(buf.subarray(0, 13));
    res.write(buf.subarray(13));
  }
  res.end("data: [DONE]\n\n");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = "http://127.0.0.1:" + server.address().port;
connect({ id: "fixture", baseUrl, key: "example", model: "testing" });
const model = "fixture/testing";
after(() => {
  server.close();
  fs.rmSync(root, { recursive: true, force: true });
});
const delta = (delta, finish_reason = null) => ({
  choices: [{ delta, finish_reason }],
});
const answer = (s) => [
  delta({ content: s }, "stop"),
  { usage: { prompt_tokens: 12, completion_tokens: 2 } },
];
const call = (name, args) => {
  const raw = JSON.stringify(args);
  return [
    delta({
      tool_calls: [
        { id: "a", index: 0, function: { name, arguments: raw.slice(0, 4) } },
      ],
    }),
    delta(
      { tool_calls: [{ index: 0, function: { arguments: raw.slice(4) } }] },
      "tool_calls",
    ),
  ];
};
test("stream → tool → approval → write → continue → resume → undo", async () => {
  const session = fresh(root),
    events = [];
  queue.push(
    call("write", { path: "hello.txt", content: "Hello 🌍" }),
    answer("Created 🌍"),
  );
  const result = await run(session, {
    model,
    prompt: "greet",
    emit: (e) => events.push(e),
    approve: async (a) => a.detail.includes("+Hello"),
  });
  assert.equal(sent[0].auth, "Bearer example");
  assert.equal(sent[1].body.messages.at(-1).content, "Saved hello.txt");
  assert.equal(result, "Created 🌍");
  assert.equal(read(root, "hello.txt"), "Hello 🌍");
  assert.equal(events.find((e) => e.type === "delta").text, result);
  assert.equal(totals(session), 14);
  const restored = open(root, sessions(root)[0].id);
  assert.equal(fork(restored).changes.length, 0);
  await undo(restored);
  assert.equal(fs.existsSync(path.join(root, "hello.txt")), false);
  assert.throws(() => exclusive(session, () => {}), /changed elsewhere/);
});
test("denials and plan mode cannot mutate workspace", async () => {
  for (const mode of ["agent", "plan"]) {
    queue.push(
      call("write", { path: "denied", content: "no" }),
      answer("Stopped"),
    );
    await run(fresh(root), { model, mode, prompt: "do it" });
    assert.match(
      sent.at(-1).body.messages.at(-1).content,
      /Denied|unavailable/,
    );
    assert.ok(!fs.existsSync(path.join(root, "denied")));
    if (mode === "plan")
      assert.ok(
        !sent.at(-1).body.tools.some((t) => t.function.name === "shell"),
      );
  }
});
test("undo refuses to overwrite outside changes", async () => {
  const session = fresh(root);
  queue.push(call("write", { path: "a", content: "hi" }), answer("ok"));
  await run(session, { prompt: "write", mode: "edit", model });
  fs.writeFileSync(path.join(root, "a"), "mine");
  await assert.rejects(undo(session), /changed/);
  assert.equal(read(root, "a"), "mine");
});
test("blocks secrets, traversal, symlinks and absolute paths", () => {
  for (const name of [
    ".env",
    "../secret",
    "/etc/passwd",
    ".data/config.json",
    ".git/config",
  ])
    assert.throws(() => read(root, name, true));
  fs.symlinkSync(root, path.join(root, "link"), "junction");
  assert.throws(() => read(root, "link/a"), /Symlink/);
});
test("broken streams fail without accepting partial tool calls", async () => {
  queue.push([delta({ content: "partial" })]);
  await assert.rejects(
    run(fresh(root), { model, prompt: "break" }),
    /ended early/,
  );
});
test("adapters preserve provider tool call IDs and usage", async () => {
  const ctx = {
    system: "test",
    messages: [{ role: "user", text: "go" }],
    tools: [],
  };
  for (const [api, frames] of Object.entries({
    anthropic: [
      {
        type: "content_block_start",
        index: 0,
        content_block: { type: "tool_use", name: "read", id: "id" },
      },
      {
        index: 0,
        delta: { type: "input_json_delta", partial_json: '{"path":"a"}' },
      },
      { type: "message_stop" },
    ],
    responses: [
      {
        type: "response.completed",
        response: {
          output: [
            {
              type: "function_call",
              call_id: "id",
              name: "read",
              arguments: '{"path":"a"}',
            },
          ],
        },
      },
    ],
    gemini: [
      {
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  functionCall: { name: "read", args: { path: "a" } },
                  thoughtSignature: "signed",
                },
              ],
            },
          },
        ],
      },
    ],
  })) {
    const p = { ...lookup(model), api };
    queue.push(frames);
    const m = await complete(p, ctx, new AbortController().signal, () => {});
    assert.deepEqual(m.calls[0].args, { path: "a" });
    const result = {
      role: "tool",
      name: "read",
      id: m.calls[0].id,
      text: "result",
    };
    const [, payload] = request(p, {
      ...ctx,
      messages: [...ctx.messages, m, result],
    });
    assert.match(JSON.stringify(payload), api === "gemini" ? /signed/ : /"id"/);
  }
});
test("parallel readers answer without edit privileges", async () => {
  const s = fresh(root);
  queue.push(
    call("research", { questions: ["first", "second"] }),
    answer("one"),
    answer("two"),
    answer("both"),
  );
  await run(s, { model, prompt: "investigate" });
  assert.equal(s.workerTokens, 28);
  assert.match(s.messages[2].text, /one|two/);
  assert.ok(!context(s, 10).some((m) => m.role === "tool"));
});
test("workspace memory requires approval even with auto-edits, and survives new sessions", async () => {
  const { memory, setMemory } = await import("../src/store.js");
  for (const allow of [false, true]) {
    queue.push(call("remember", { note: "Run npm test" }), answer("Done"));
    await run(fresh(root), {
      mode: "edit",
      model,
      prompt: "remember test command",
      approve: async () => allow,
    });
    assert.equal(memory(root), allow ? "Run npm test" : "");
  }
  queue.push(answer("npm test"));
  await run(fresh(root), { mode: "plan", model, prompt: "how to test?" });
  assert.match(sent.at(-1).body.messages[0].content, /Run npm test/);
  setMemory(root, "", memory(root));
});
test("user-installed provider extension supports tool calls and usage", async () => {
  const providers = path.join(process.env.ATLAS_HOME, "providers");
  fs.mkdirSync(providers);
  fs.writeFileSync(
    path.join(providers, "testmodel.mjs"),
    "export async function* stream({messages}){if(messages.at(-1).role==='user')yield {type:'call',name:'read',args:{path:'a'}};else yield {type:'text',text:messages.at(-1).text};yield {type:'done',usage:{input:1,output:2}}}",
  );
  configure(
    (c) =>
      (c.providers.testmodel = {
        api: "extension",
        keyless: true,
        models: ["v1"],
      }),
  );
  const s = fresh(root);
  fs.writeFileSync(path.join(root, "a"), "extension works");
  assert.equal(
    await run(s, { prompt: "read file", model: "testmodel/v1" }),
    "extension works",
  );
  assert.equal(totals(s), 6);
});
test("CLI runs piped tasks, streams parseable events and persists the session", async () => {
  const { spawn } = await import("node:child_process");
  queue.push(answer("cli works"));
  const cli = spawn(process.execPath, [
    "bin/atlas.js",
    "--json",
    "-m",
    model,
    "-C",
    root,
  ]);
  let out = "",
    err = "";
  cli.stdout.on("data", (b) => (out += b));
  cli.stderr.on("data", (b) => (err += b));
  cli.stdin.end("piped input");
  assert.equal(
    await new Promise((resolve) => cli.on("close", resolve)),
    0,
    err,
  );
  const events = out
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(events.find((e) => e.type === "delta").text, "cli works");
  assert.equal(open(root, events.at(-1).session).title, "piped input");
});
test("approved commands execute in the workspace and report failures", async () => {
  const session = fresh(root);
  queue.push(call("shell", { command: "echo Atlas" }), answer("ok"));
  await run(session, {
    model,
    prompt: "echo",
    approve: async (p) => p.kind === "shell",
  });
  assert.match(session.messages[2].text, /Exit 0[\s\S]*Atlas/);
});
test("cancellation prevents a pending approval from writing", async () => {
  const controller = new AbortController();
  queue.push(call("write", { path: "cancelled", content: "no" }));
  await assert.rejects(
    run(fresh(root), {
      model,
      prompt: "write",
      signal: controller.signal,
      approve: async () => {
        controller.abort();
        return true;
      },
    }),
  );
  assert.ok(!fs.existsSync(path.join(root, "cancelled")));
});

test("trusted MCP stdio server is discoverable and requires call approval", async () => {
  const session = fresh(root);
  configure(
    (c) =>
      (c.servers.example = {
        command: process.execPath,
        args: [path.resolve("test/mcp-fixture.js")],
      }),
  );
  try {
    queue.push(call("mcp_example_ping", {}), answer("ok"));
    await run(session, {
      model,
      prompt: "ping",
      approve: async (a) => a.kind === "mcp",
    });
    assert.equal(session.messages[2].text, "pong");
  } finally {
    configure((c) => delete c.servers.example);
  }
});

test("a new instruction interrupts pending tools and enters the active turn", async () => {
  const session = fresh(root),
    notes = [];
  queue.push(
    call("write", { path: "skip-me", content: "oops" }),
    answer("I stopped"),
  );
  await run(session, {
    model,
    prompt: "write",
    mode: "edit",
    steer: () => notes.splice(0),
    emit: (e) => {
      if (e.type === "tool") notes.push("Actually, don't change any files.");
    },
  });
  assert.ok(!fs.existsSync(path.join(root, "skip-me")));
  assert.match(sent.at(-1).body.messages.at(-1).content, /Actually/);
});
test("usage budget stops additional requests", async () => {
  const event = call("read", { path: "a" });
  event.push({ usage: { prompt_tokens: 25, completion_tokens: 9 } });
  queue.push(event);
  await assert.rejects(
    run(fresh(root), { model, prompt: "read", tokens: 25 }),
    /Token budget/,
  );
});
test("ranked retrieval finds definitions and refreshes after changes", async () => {
  const { projectIndex } = await import("../src/index.js");
  const idx = projectIndex(root);
  fs.writeFileSync(
    path.join(root, "helper.js"),
    "export function parseInvoice() {return 1}",
  );
  fs.writeFileSync(path.join(root, "docs.txt"), "invoice ".repeat(20));
  assert.equal((await idx.rank("parse invoice"))[0].name, "helper.js");
  fs.writeFileSync(
    path.join(root, "helper.js"),
    "export function calculateTotal() {}",
  );
  idx.invalidate();
  assert.match(await idx.map("calculate total"), /calculateTotal:1/);
});
test("vault binds keys to their provider and rejects incorrect passphrases", async () => {
  const { migrate, catalog } = await import("../src/models.js");
  const { config } = await import("../src/store.js");
  configure((c) => (c.keys.anthropic = "synthetic-legacy-secret"));
  assert.deepEqual(migrate(), ["anthropic"]);
  assert.ok(!JSON.stringify(config()).includes("synthetic-legacy-secret"));
  assert.ok(!JSON.stringify(catalog()).includes("synthetic-legacy-secret"));
  assert.equal(lookup("anthropic/test").key, "synthetic-legacy-secret");
  const pass = process.env.ATLAS_VAULT_KEY;
  try {
    process.env.ATLAS_VAULT_KEY = "incorrect-secret-value";
    assert.throws(() => lookup(model), /unlock/);
  } finally {
    process.env.ATLAS_VAULT_KEY = pass;
  }
  configure((c) => (c.keys.openai = c.keys.anthropic));
  assert.throws(() => lookup("openai/test"), /unlock/);
});

test("Chat sends explicit attachments without project instructions, skills or tools", async () => {
  const folder = path.join(root, "private-conversation");
  fs.mkdirSync(folder);
  fs.writeFileSync(
    path.join(folder, "AGENTS.md"),
    "secret-project-instruction",
  );
  fs.writeFileSync(path.join(folder, "agenda.txt"), "Friday at three");
  queue.push(
    answer("Friday"),
    call("write", { path: "no.txt", content: "Unauthorized" }),
  );
  const session = fresh(folder);
  assert.equal(
    await run(session, {
      model,
      mode: "chat",
      prompt: "When?",
      files: ["agenda.txt"],
    }),
    "Friday",
  );
  const body = sent.at(-1).body;
  assert.equal(body.tools, undefined);
  assert.match(JSON.stringify(body.messages), /Friday at three/);
  assert.doesNotMatch(
    JSON.stringify(body.messages),
    /secret-project-instruction/,
  );
  await assert.rejects(
    run(session, { model, mode: "chat", prompt: "Save", approve: () => true }),
    /Chat mode/,
  );
  assert.ok(!fs.existsSync(path.join(folder, "no.txt")));
});
test("a plan alone requires progress before another update", async () => {
  const session = fresh(root);
  const plan = () =>
    call("plan", { steps: [{ text: "Check facts", status: "active" }] });
  queue.push(plan(), plan(), plan());
  await assert.rejects(
    run(session, { model, prompt: "Research" }),
    /without making progress/,
  );
  assert.ok(sent.at(-3).body.tools.some((t) => t.function.name === "plan"));
  assert.ok(!sent.at(-2).body.tools.some((t) => t.function.name === "plan"));
  assert.equal(
    session.messages.filter((m) => m.role === "tool" && !m.error).length,
    1,
  );
});

test("autonomous turns can continue past 30 requests and keep their title", async () => {
  const s = fresh(root),
    events = [];
  for (let i = 0; i < 34; i++) queue.push(call("files", {}));
  queue.push(answer("Done"));
  const prompt = "Hello Atlas! Could you please review the release notes?";
  assert.equal(
    await run(s, { model, prompt, emit: (e) => events.push(e) }),
    "Done",
  );
  const requests = events.filter((e) => e.type === "status" && e.step);
  assert.equal(requests.at(-1).step, 35);
  assert.equal(
    s.messages.filter((m) => m.role === "tool" && !m.error).length,
    34,
  );
  assert.equal(requests.at(-1).limit, null);
  assert.equal(
    events.find((e) => e.type === "session-title").row.title,
    "Review release notes",
  );
  assert.equal(open(root, s.id).title, "Review release notes");
  s.title = "My release";
  queue.push(answer("OK"));
  await run(s, { model, prompt: "A different task", steps: 300 });
  assert.equal(open(root, s.id).title, "My release");
});
test("explicit budgets and stopping remain effective", async () => {
  const s = fresh(root);
  queue.push(call("files", {}));
  await assert.rejects(
    run(s, { model, prompt: "inspect", steps: 1 }),
    /configured request budget/,
  );
  const ac = new AbortController();
  queue.push(call("files", {}));
  await assert.rejects(
    run(s, {
      model,
      prompt: "inspect",
      signal: ac.signal,
      emit: (e) => {
        if (e.type === "tool") ac.abort();
      },
    }),
    { name: "AbortError" },
  );
  assert.equal(open(root, s.id).messages.at(-1).role, "tool");
});
test("compaction keeps the current task and steering through long tool chains", () => {
  const messages = [
    { role: "user", text: "Old project" },
    { role: "assistant", text: "Done" },
    { role: "user", text: "Current project" },
    { role: "user", text: "Only use local docs", steering: true },
  ];
  for (let i = 0; i < 100; i++)
    messages.push(
      { role: "assistant", text: "Thinking", calls: [{ id: String(i) }] },
      { role: "tool", name: "read", id: String(i), text: "x".repeat(150) },
    );
  const compact = context({ messages }, 180);
  assert.match(compact[0].text, /Current task: Current project/);
  assert.match(compact[0].text, /Latest user instruction: Only use local docs/);
  assert.deepEqual(
    compact.slice(-2).map((m) => m.role),
    ["assistant", "tool"],
  );
});
