import { workerCommand } from "../src/worker.js";
import pkg from "../package.json" with { type: "json" };
import {
  routes,
  setRoutes,
  route,
  retrieve,
  usage,
  updateKnowledge,
} from "../src/intelligence.js";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { stdin, stdout, stderr } from "node:process";
import {
  migrate,
  catalog,
  registry,
  connect,
  disconnect,
  discover,
} from "../src/models.js";
import {
  configPath,
  memory,
  setMemory,
  configure,
  config,
  fresh,
  workspace,
  open,
  sessions,
  fork,
  remember,
} from "../src/store.js";
import {
  run,
  totals,
  transcript,
  modes,
  efforts,
  visible,
} from "../src/agent.js";
import { timeline, branch, previewRestore, recall } from "../src/timeline.js";
import { draftSkill, saveSkill } from "../src/learning.js";
import { undo, walk, read } from "../src/files.js";
import { projectIndex } from "../src/index.js";
import {
  code,
  parseCode,
  describe,
  preview,
  acceptRename,
} from "../src/code.js";
import { missions } from "./mission.js";
import { arenaCLI } from "./arena.js";
import { skills } from "../src/tools.js";

const tty = !!(stdout.isTTY && stdin.isTTY);
const paint = (n, s) =>
  tty && !process.env.NO_COLOR ? "\x1b[" + n + "m" + s + "\x1b[0m" : s;
const blue = (s) => paint("38;5;75", s),
  dim = (s) => paint("38;5;245", s),
  strong = (s) => paint("1", s);
const clean = (s) =>
  stripVTControlCharacters(String(s)).replace(
    /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g,
    "",
  );
let ui, setup;
const say = (...args) => (ui ? ui.print(...args) : console.log(...args));
const help =
  strong("Atlas") +
  "   " +
  dim("Local workspace agent") +
  "\n" +
  "  atlas                       Start an interactive session\n" +
  '  atlas "task"                Run once (also accepts stdin)\n' +
  "  atlas lab run|improve FILE  Score examples with -m provider/model and --runs N\n" +
  "  atlas lab list|show|adopt   Review results or save an improved skill\n" +
  "  atlas plugin list|install|remove   Reusable workflow templates\n" +
  "  atlas doctor                Check this installation without contacting providers\n" +
  "  atlas serve                 Local mission API (--port 7731)\n" +
  "  atlas mind add|list|find|pin|forget|embed   Workspace knowledge\n" +
  "  atlas route set quick provider/model    Also deep, code, vision, fallback\n" +
  "  atlas route test TASK       Preview routing. Use -m auto to enable\n" +
  "  atlas --plain               Use a line-oriented terminal instead\n" +
  "  atlas desk                  Keyboard picker for actions, history, files and models\n" +
  "  atlas lsp hover f.py:1:5    Query an installed language server\n" +
  "  atlas read FILE             Extract text from PDF, Word, slides or a spreadsheet\n" +
  "  atlas word FILE OUT.docx    Export a text or Markdown file\n" +
  "  atlas browse URL            Capture a page (--device phone, --flow file.json, --compare ID)\n" +
  "  atlas worker start          Watch this folder in the background. Also status, watch, unwatch, stop\n" +
  "  atlas usage                 Model tokens, errors, latency and estimated cost\n" +
  "  atlas secure                Migrate existing plaintext API keys\n" +
  "  atlas login [provider]      Connect a provider or custom endpoint\n" +
  "  atlas models [provider]     List model IDs (--refresh to discover)\n" +
  "  atlas repair file.js        Test local JS repairs (--check required)\n" +
  "      --line N --trials N     Focus on one line or limit trials (1–32)\n" +
  "      --repair-file path      Add a local repair candidate to Arena\n" +
  '  atlas mission run "goal"    Parallel research, review or implementation\n' +
  '  atlas mission queue "goal"  Schedule work (--after 5m --every 1d --runs 3)\n' +
  "  atlas mission worker        Process the current workspace queue (--once)\n" +
  "  atlas mission list          Also show, stop, resume, repeat, remove ID\n" +
  "      --workflow NAME         team, brief, investigate, review, implement or health\n" +
  "      --flow path.json        Custom workflow. See atlas mission workflows\n" +
  '  atlas arena "task"          Compare independent patches (-m repeatable)\n' +
  '  atlas arena verify ID N     Test a staged patch twice (--check "node --test")\n' +
  "  atlas arena list            Show saved runs. Use show ID or apply ID N\n" +
  "  atlas code symbols [text]   Browse JavaScript and TypeScript symbols\n" +
  "  atlas code diagnostics      Report compiler issues (optional file)\n" +
  "  atlas code inspect f.ts:1:5 Find type, definition and references\n" +
  "  atlas code rename f.ts:1:5 newName    Preview a rename or add --apply\n" +
  '  atlas locate "concept"      Find relevant files and symbols offline\n' +
  "  atlas learn -r id           Draft a reusable skill from a session\n" +
  "  atlas skill save name -f f  Save reviewed Markdown as a personal skill\n" +
  "  atlas skill run name task   Apply a skill to a task. Also list and show\n" +
  "  atlas recall phrase         Search the workspace conversation history\n" +
  "  atlas timeline [N] -r id    List turns or preview a rewind before N\n" +
  "                              --branch for chat only, --apply to restore files too\n" +
  "  atlas sessions              List saved conversations\n" +
  "  atlas logout <provider>     Remove stored credentials / custom endpoint\n\n" +
  "  -m, --model provider/id     Override the model\n" +
  "  -C, --cwd path              Select a workspace\n" +
  "  -c, --continue              Resume the latest session\n" +
  "  -r, --resume id             Resume a session by ID or prefix\n" +
  "  -f, --file path             Attach text or image (repeatable)\n" +
  "      --mode agent|chat|plan|edit  Ask first, chat without tools, read only, or auto-edit\n" +
  "      --reasoning level       off, low, medium or high\n" +
  "      --steps number          Optional model request cap (default unlimited)\n" +
  "      --tokens number         Stop after reported token usage reaches limit\n" +
  "      --check command         Arena verification on fresh copies\n" +
  "      --repairs number        Arena retries after failed checks (0–3)\n" +
  "      --salvage               Test up to six smaller patches per failed candidate\n" +
  "      --trust-check           Authorize local execution of generated code\n" +
  "      --json                  Stream JSON lines. Never prompts for approval.\n";
const commands = {
  "/pick": "Open the command palette · Tab changes categories",
  "/new": "Start fresh",
  "/resume": "Switch sessions",
  "/fork": "Branch here or before turn N",
  "/timeline": "List turns and tracked file edits",
  "/rewind": "Review and restore edits before turn N in a new branch",
  "/recall": "Search conversation history in this workspace",
  "/model": "Switch models",
  "/mind": "Search curated memories",
  "/usage": "Model activity",
  "/auto": "Use the configured routing policy for chat",
  "/login": "Connect a provider",
  "/code": "Inspect JS/TS · symbols, inspect, diagnostics, rename",
  "/mission": "Run or queue a workflow, list or show missions",
  "/arena": "Compare patches · task, list, show ID or apply ID N",
  "/locate": "Find implementation by concept",
  "/mode": "Agent, chat without tools, plan, or edit",
  "/reasoning": "Set reasoning effort",
  "/attach": "Add a workspace file",
  "/changes": "Show file patches",
  "/undo": "Revert last file edit",
  "/history": "Render transcript",
  "/memory": "Show notes, append text, or clear with --clear",
  "/learn": "Draft a skill from this session and review before saving",
  "/skill": "Use a named skill · /skill NAME TASK",
  "/skills": "List skills and MCP servers",
  "/help": "Show shortcuts",
  "/exit": "Close Atlas",
};
let rl,
  muted = false,
  controller;
function terminal() {
  const output = new Writable({
    write(data, enc, cb) {
      if (!muted) stdout.write(data);
      cb();
    },
  });
  output.columns = stdout.columns;
  const resize = () => {
    output.columns = stdout.columns;
    output.emit("resize");
  };
  stdout.on("resize", resize);
  rl = createInterface({
    input: stdin,
    output,
    terminal: true,
    historySize: 200,
    removeHistoryDuplicates: true,
    completer: (line) => {
      let choices = Object.keys(commands);
      if (line.startsWith("/attach "))
        choices = [...walk(root)].map((x) => "/attach " + x);
      if (line.startsWith("/model "))
        choices = allModels().map((x) => "/model " + x);
      return [choices.filter((s) => s.startsWith(line)), line];
    },
  });
  rl.once("close", () => stdout.off("resize", resize));
  rl.on("SIGINT", () => {
    if (controller) controller.abort();
    else {
      say();
      rl.close();
      process.exit(0);
    }
  });
}
let root;
async function ask(label, secret = false) {
  if (ui) return ui.ask(clean(label), secret);
  if (!rl) throw Error("Requires an interactive terminal");
  if (secret) {
    stdout.write(label);
    muted = true;
  }
  try {
    return (
      await rl.question(
        secret ? "" : label,
        controller ? { signal: controller.signal } : {},
      )
    ).trim();
  } finally {
    if (secret) {
      muted = false;
      rl.history.length = 0;
      say();
    }
  }
}
async function menu(groups, custom = false) {
  if (ui) return ui.pick(groups, custom);
  const { picker } = await import("./picker.js");
  const prior = rl.history;
  rl.close();
  try {
    return await picker(groups, custom);
  } finally {
    terminal();
    rl.history = prior;
  }
}
async function choose(title, items, free = false) {
  if (ui || (tty && process.env.TERM !== "dumb" && !process.env.ATLAS_PLAIN))
    return menu({ [title]: items.map((s) => ({ title: s, value: s })) }, free);

  say("\n" + strong(title));
  items.forEach((s, i) =>
    say(dim(String(i + 1).padStart(3)) + "  " + clean(s)),
  );
  const input = await ask(
    blue("  › ") + dim(free ? "Number or value  " : "Number  "),
  );
  if (!input) return;
  const selected = items[Number(input) - 1] || items.find((s) => s === input);
  if (!selected && !free) throw Error("Invalid selection");
  return selected || input;
}
function allModels(filter) {
  return catalog()
    .providers.filter((p) => !filter || p.id === filter)
    .flatMap((p) => p.models.map((m) => p.id + "/" + m));
}
async function login(id) {
  if (ui) return setup(ui, id);
  const list = [...registry().keys(), "custom"];
  id = id || (await choose("Connect a provider", list));
  if (!id) return;
  let baseUrl,
    api,
    p = registry().get(id);
  if (id === "custom") {
    id = await ask("Short name  ");
    baseUrl = await ask("Base URL including API version  ");
    api = await choose("Protocol", catalog().protocols);
  } else if (!p) throw Error("Unknown provider");
  const model = await choose("Model ID", p?.models || [], true);
  if (!model) return;
  const key = ["bedrock", "ollama", "lmstudio"].includes(id)
    ? ""
    : await ask("API key (hidden, Enter to skip)  ", true);
  connect({ id, baseUrl, api, model, key });
  say(blue("  ✓ ") + clean(id + "/" + model) + dim("  ·  " + configPath));
  return id + "/" + model;
}
function patch(text) {
  return clean(text)
    .split("\n")
    .map((l) =>
      l.startsWith("+") ? paint(32, l) : l.startsWith("-") ? paint(31, l) : l,
    )
    .join("\n");
}
async function history(s) {
  if (ui) {
    ui.offset = 0;
    return;
  }
  const { marked } = await import("marked");
  const { markedTerminal } = await import("marked-terminal");
  marked.use(markedTerminal({ width: Math.min(stdout.columns || 90, 100) }));
  say(marked.parse(clean(transcript(s))));
}
function resume(prefix) {
  const choices = sessions(root).filter((s) => s.id.startsWith(prefix));
  if (choices.length !== 1)
    throw Error("Provide a unique session ID. See atlas sessions.");
  return open(root, choices[0].id);
}
async function main() {
  const { values: o, positionals: a } = parseArgs({
    allowPositionals: true,
    options: {
      plugin: { type: "string" },
      port: { type: "string" },
      plain: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      cwd: { type: "string", short: "C" },
      model: { type: "string", short: "m", multiple: true },
      check: { type: "string" },
      salvage: { type: "boolean" },
      apply: { type: "boolean" },
      branch: { type: "boolean" },
      ...Object.fromEntries(
        ["after", "every", "runs", "flow", "workflow"].map((k) => [
          k,
          { type: "string" },
        ]),
      ),
      minutes: { type: "string" },
      retries: { type: "string" },
      device: { type: "string" },
      compare: { type: "string" },
      once: { type: "boolean" },
      line: { type: "string" },
      trials: { type: "string" },
      "repair-file": { type: "string" },
      repairs: { type: "string" },
      tokens: { type: "string" },
      "trust-check": { type: "boolean" },
      resume: { type: "string", short: "r" },
      continue: { type: "boolean", short: "c" },
      mode: { type: "string" },
      steps: { type: "string" },
      reasoning: { type: "string" },
      json: { type: "boolean" },
      refresh: { type: "boolean" },
      file: { type: "string", short: "f", multiple: true },
    },
  });
  if (o.help) return say(help);
  if (o.version) return say("atlas " + pkg.version);
  root = workspace(o.cwd || process.cwd());
  const [cmd, arg] = a;
  const index = projectIndex(root);
  function reportData(data) {
    if (o.json) say(JSON.stringify(data));
    else if (!ui && Array.isArray(data) && data.length)
      console.table(
        data.map((row) =>
          Object.fromEntries(
            Object.entries(row).map(([k, v]) => [
              k,
              typeof v === "string"
                ? clean(v)
                : Array.isArray(v)
                  ? clean(v.join(", "))
                  : v,
            ]),
          ),
        ),
      );
    else say(clean(JSON.stringify(data, null, 2)));
  }
  if (cmd === "doctor") {
    const { browserPath } = await import("../src/browser.js");
    const { status } = await import("../src/worker.js");
    const c = catalog(),
      provider = c.providers.find((p) => p.id === c.selected?.split("/")[0]);
    const checks = [
      ["Atlas", pkg.version],
      [
        "Runtime",
        process.version + " · " + process.platform + " " + process.arch,
      ],
      [
        "Terminal",
        tty
          ? o.plain || process.env.ATLAS_PLAIN
            ? "Plain"
            : "Full screen"
          : "Noninteractive",
      ],
      ["Model", c.selected || "Run atlas login"],
      [
        "Credentials",
        provider?.ready
          ? "Configured, connection untested"
          : provider && ["ollama", "lmstudio", "bedrock"].includes(provider.id)
            ? "Local or system credentials"
            : "Select a provider with atlas login",
      ],
      [
        "Credential migration",
        c.providers.some((p) => p.legacy)
          ? "Run atlas secure"
          : "No legacy keys",
      ],
      [
        "Browser",
        browserPath() ? "Detected" : "Install Chrome or Edge for visual tasks",
      ],
      ["Worker", status().active ? "Running" : "Stopped"],
    ];
    if (o.json) return say(JSON.stringify(Object.fromEntries(checks)));
    for (const [k, v] of checks) say(dim("  " + k.padEnd(23)) + clean(v));
    return;
  }
  if (cmd === "plugin") {
    const { plugins, plugin, inspectPlugin, updatePlugin } =
      await import("../src/plugins.js");
    if (!arg || arg === "list")
      return reportData(
        plugins().map(({ name, version, digest }) => ({
          name,
          version,
          digest,
        })),
      );
    if (!["install", "remove", "show"].includes(arg))
      throw Error("Use plugin install FILE, list, show NAME or remove NAME.");
    const item = arg === "install" ? inspectPlugin(root, a[2]) : plugin(a[2]);
    if (arg === "show" || !o.apply) return reportData(item);
    return reportData(updatePlugin(item, arg === "remove"));
  }
  if (cmd === "serve") {
    const { serve } = await import("../src/service.js");
    const server = await serve(root, {
      port: Number(o.port ?? 7731),
      model: o.model?.at(-1) || catalog().selected,
      tokens: Number(o.tokens || 30000),
    });
    say(
      "Atlas · " +
        server.url +
        " · Run atlas worker start to process queued missions.",
    );
    process.once("SIGINT", server.close);
    process.once("SIGTERM", server.close);
    return;
  }
  if (cmd === "lab") {
    const { experiments, experiment, adopt, evaluate } =
      await import("../src/lab.js");
    if (!arg || arg === "list") return reportData(experiments(root));
    if (arg === "show" || (arg === "adopt" && !o.apply))
      return reportData(experiment(root, a[2]));
    if (arg === "adopt") return reportData({ file: adopt(root, a[2], a[3]) });
    if (!["run", "improve"].includes(arg) || !a[2])
      throw Error(
        "Use atlas lab run FILE, improve FILE, show ID, list or adopt ID NAME --apply.",
      );
    const stop = new AbortController();
    const abort = () => stop.abort();
    process.once("SIGINT", abort);
    try {
      const run = await evaluate(root, {
        name: a[2],
        models: o.model || [catalog().selected],
        rounds: Number(o.runs || 1),
        tokens: Number(o.tokens || 60000),
        improve: arg === "improve",
        signal: stop.signal,
        emit: (e) => {
          if (!o.json)
            say(
              dim(
                e.finished +
                  "/" +
                  e.total +
                  "  " +
                  clean(e.result.id) +
                  " · " +
                  (e.result.passed ? "passed" : "failed"),
              ),
            );
        },
      });
      reportData(
        o.json
          ? run
          : {
              id: run.id,
              scores: run.scores,
              status: run.status,
              error: run.error,
              proposal: run.proposal,
              eligible: run.eligible,
            },
      );
      if (
        run.status !== "done" ||
        run.rows.some(
          (r) => !r.passed && (arg === "run" || r.variant === "candidate"),
        )
      )
        process.exitCode = 2;
      return;
    } finally {
      process.off("SIGINT", abort);
    }
  }
  async function mind(query) {
    const facts = await retrieve(root, query);
    return reportData(
      o.json
        ? facts
        : facts.map((f) => ({
            id: f.id.slice(0, 8),
            text: f.text,
            tags: f.tags,
            score: f.score,
            pinned: !!f.pinned,
          })),
    );
  }
  if (cmd === "read" || cmd === "word") {
    const { extract, exportWord } = await import("../src/documents.js");
    const text = await extract(root, arg);
    if (cmd === "word")
      return reportData({ created: await exportWord(root, a[2], text) });
    return say(o.json ? JSON.stringify({ name: arg, text }) : clean(text));
  }
  if (cmd === "browse") {
    const { browse, capture, captures } = await import("../src/browser.js");
    if (!arg || arg === "list")
      return reportData(
        captures(root).map(({ id, title, device }) => ({ id, title, device })),
      );
    if (arg === "forget") {
      capture(root, a[2], true);
      return reportData({ removed: a[2] });
    }
    const steps = o.flow ? JSON.parse(read(root, o.flow)).steps : [];
    if (!Array.isArray(steps))
      throw Error("A browser flow needs a steps array");
    const c = new AbortController();
    const stop = () => c.abort();
    process.once("SIGINT", stop);
    try {
      return reportData(
        await browse(
          root,
          { url: arg, device: o.device, steps, compare: o.compare },
          c.signal,
        ),
      );
    } finally {
      process.off("SIGINT", stop);
    }
  }
  if (cmd === "worker") return reportData(await workerCommand(root, arg));
  if (cmd === "usage") return reportData(usage(root));
  if (cmd === "route") {
    if (arg === "test") return reportData(route("auto", a.slice(2).join(" ")));
    if (arg === "set") {
      if (
        !["quick", "deep", "code", "vision", "fallback"].includes(a[2]) ||
        !a[3]
      )
        throw Error("Use atlas route set ROLE provider/model");
      return reportData(
        setRoutes({ ...routes(), [a[2]]: a[3] === "off" ? "" : a[3] }),
      );
    }
    if (arg === "price") {
      const [input, output] = a.slice(3).map(Number);
      if (
        !a[2]?.includes("/") ||
        ![input, output].every((n) => Number.isFinite(n) && n >= 0)
      )
        throw Error(
          "atlas route price provider/model INPUT OUTPUT (USD per million)",
        );
      configure((c) => {
        c.prices = { ...c.prices, [a[2]]: { input, output } };
      });
      return reportData({ input, output });
    }
    return reportData(routes());
  }
  if (cmd === "mind") {
    if (!arg || arg === "list" || arg === "find")
      return mind(a.slice(2).join(" "));
    const words = a.slice(2);
    const tags = words.filter((w) => w.startsWith("#")).map((w) => w.slice(1));
    await updateKnowledge(root, {
      action: arg,
      id: a[2],
      embedding: a[2],
      text: words.filter((w) => !w.startsWith("#")).join(" "),
      tags,
    });
    return mind("");
  }
  async function mission(args, options) {
    controller = new AbortController();
    const stop = () => controller?.abort();
    process.on("SIGINT", stop);
    ui?.begin(null, controller);
    try {
      return await missions(root, args, options, {
        say,
        clean,
        dim,
        blue,
        strong,
        signal: controller.signal,
      });
    } finally {
      ui?.finish();
      controller = null;
      process.off("SIGINT", stop);
    }
  }
  if (cmd === "mission") return mission(a.slice(1), o);
  async function arena(args, options) {
    controller = new AbortController();
    const stop = () => controller?.abort();
    process.on("SIGINT", stop);
    ui?.begin(null, controller);
    try {
      await arenaCLI(root, args, options, {
        say,
        clean,
        patch,
        blue,
        strong,
        dim,
        signal: controller.signal,
        ask: rl || ui ? ask : null,
      });
    } finally {
      ui?.finish();
      controller = null;
      process.off("SIGINT", stop);
    }
  }
  async function analyze(args, apply = false) {
    const result = await code(root, parseCode(args));
    if (apply && !result.edits)
      throw Error("--apply is only valid for a rename");
    const view = preview(result);
    if (!o.json) {
      say(result.edits ? patch(describe(result)) : clean(describe(result)));
      if (result.more) say(dim("Showing partial results. Narrow the query."));
    }
    if (apply) {
      const next = await acceptRename(root, result);
      view.session = next.id;
      if (!o.json)
        say(
          "Applied. Resume with atlas -r " +
            next.id.slice(0, 8) +
            " and use /undo to revert.",
        );
    }
    if (o.json) say(JSON.stringify(view));
    if (result.diagnostics?.length && !rl && !ui) process.exitCode = 2;
  }
  if (cmd === "code") return analyze(a.slice(1), o.apply);
  if (cmd === "locate") {
    const query = a.slice(1).join(" ");
    return say(
      o.json
        ? JSON.stringify(await index.rank(query))
        : clean(await index.map(query)) || "No matches",
    );
  }
  if (cmd === "secure")
    return say("Migrated " + migrate().length + " credentials.");
  if (cmd === "models") {
    if (o.refresh) {
      if (!arg) throw Error("Specify a provider");
      await discover(arg);
    }
    return say(
      o.json ? JSON.stringify(allModels(arg)) : allModels(arg).join("\n"),
    );
  }
  function searchHistory(query, json = false) {
    const result = recall(root, query);
    if (json) return say(JSON.stringify(result));
    for (const item of result.matches)
      say(
        blue(item.id.slice(0, 8)) +
          "  " +
          clean(item.title) +
          dim("  ·  turn " + item.number + "  ·  " + item.role) +
          "\n          " +
          clean(item.excerpt),
      );
    say(
      dim(
        result.matches.length +
          " matches  ·  searched " +
          result.scanned +
          " of " +
          result.total +
          " sessions",
      ),
    );
  }
  if (cmd === "recall") return searchHistory(a.slice(1).join(" "), o.json);
  function showTimeline(s, json = false) {
    const list = timeline(s);
    if (json) return say(JSON.stringify(list));
    for (const item of list)
      say(
        blue(String(item.number).padStart(3)) +
          "  " +
          clean(item.prompt) +
          (item.edits ? dim("  ·  " + item.edits + " edits") : ""),
      );
    if (!list.length) say("This session has no turns.");
  }
  function showRestore(plan) {
    for (const f of plan.files)
      say(strong(clean(f.operation + " " + f.name)) + "\n" + patch(f.patch));
    say(
      dim(
        "Only tracked Atlas edits are reversed. Shell commands and external actions are unchanged.",
      ),
    );
  }
  if (cmd === "timeline") {
    if (
      !(o.resume || o.continue) ||
      a.length > 2 ||
      (o.apply && o.branch) ||
      (!arg && (o.apply || o.branch))
    )
      throw Error("Usage: atlas timeline [N] -r ID [--branch | --apply]");
    const source = resume(o.resume || sessions(root)[0]?.id || "");
    if (!arg) return showTimeline(source, o.json);
    const number = Number(arg),
      plan = o.branch ? null : previewRestore(source, number);
    if (plan && !o.json) showRestore(plan);
    if (!o.branch && !o.apply)
      return o.json
        ? say(JSON.stringify(plan))
        : say(
            "Add --apply to restore in a new branch or --branch for chat only.",
          );
    const child = await branch(source, number, !!o.apply, plan?.stamp);
    return say(
      o.json
        ? JSON.stringify({
            id: child.id,
            parent: child.parent,
            files: plan?.files.map((f) => f.name) || [],
          })
        : "Continue with atlas -r " + child.id,
    );
  }
  if (cmd === "sessions")
    return say(
      o.json
        ? JSON.stringify(sessions(root))
        : sessions(root)
            .map((s) => s.id + "  " + clean(s.title))
            .join("\n"),
    );
  if (cmd === "logout" && arg) return disconnect(arg);
  const fullscreen =
    tty &&
    !o.plain &&
    !o.json &&
    !process.env.ATLAS_PLAIN &&
    (!cmd || cmd === "desk" || cmd === "login");
  if (tty && !o.json && !fullscreen) terminal();
  if (cmd === "repair") {
    if (a.length !== 2 || o.model || o["repair-file"])
      throw Error(
        'Usage: atlas repair file.js --check "node --test" [--line N] [--trials N]',
      );
    return arena(["Repair " + arg], { ...o, model: [], "repair-file": arg });
  }
  if (cmd === "arena") return arena(a.slice(1), o);
  if (cmd === "login" && !fullscreen) return login(arg);
  let session = o.resume
    ? resume(o.resume)
    : o.continue && sessions(root).length
      ? open(root, sessions(root)[0].id)
      : fresh(root);
  let model = o.model?.at(-1) || session.model || catalog().selected,
    mode = o.mode || "agent",
    files = o.file || [],
    reasoning = o.reasoning || catalog().reasoning;
  const state = () => ({ session, model, mode, files, reasoning });
  if (fullscreen) {
    const tui = await import("./tui.js");
    setup = tui.setup;
    ui = new tui.Terminal({ root, version: pkg.version, commands, ...state() });
    ui.open();
    if (cmd === "login") {
      const saved = await login(arg);
      ui.close();
      ui = null;
      if (saved) say("Saved " + clean(saved));
      return;
    }
  }
  async function send(prompt) {
    controller = new AbortController();
    const abort = () => controller?.abort();
    process.on("SIGINT", abort);
    const notes = [];
    function steer(text) {
      if (text.trim()) {
        notes.push(text.trim());
        say(dim("  Instruction queued"));
      }
    }
    rl?.on("line", steer);
    ui?.sync(state());
    ui?.begin(steer, controller);
    let line = false,
      timer;
    function clear() {
      if (timer) {
        clearInterval(timer);
        timer = null;
        stdout.write("\r\x1b[2K");
      }
    }
    const emit = (e) => {
      if (ui) return ui.emit(e);
      if (o.json) {
        if (e.type === "message")
          e = {
            type: "message",
            message: visible({ messages: [e.message], changes: [] })
              .messages[0],
          };
        return say(JSON.stringify(e));
      }
      if (e.type !== "output") clear();
      if (e.type === "delta") {
        stdout.write(clean(e.text));
        line = true;
      }
      if (e.type === "message" && line) {
        say();
        line = false;
      }
      if (e.type === "context")
        stderr.write(
          dim(
            clean(
              "  " +
                e.model +
                " · " +
                e.role +
                " · " +
                e.memories.length +
                " memories",
            ),
          ) + "\n",
        );
      if (e.type === "warning") stderr.write(clean(e.text) + "\n");
      if (!rl) return;
      if (e.type === "status") {
        let i = 0;
        const draw = () =>
          stdout.write(
            "\r" +
              blue("  " + "◐◓◑◒"[i++ % 4]) +
              " " +
              dim(clean(e.text) + "  ·  Ctrl+C to stop"),
          );
        draw();
        timer = setInterval(draw, 150);
      }
      if (e.type === "tool") {
        const { name, args } = e.call;
        say(
          blue("  ↳ ") +
            clean(name) +
            "  " +
            dim(
              clean(args?.path || args?.query || args?.command || "").slice(
                0,
                100,
              ),
            ),
        );
      }
      if (e.type === "worker") say(dim("    ◇ " + clean(e.text)));
      if (e.type === "message" && e.message.error)
        say(paint(31, clean(e.message.text).slice(-600)));
      if (e.type === "plan")
        for (const s of e.steps)
          say(
            blue("    " + { pending: "○", active: "◉", done: "✓" }[s.status]) +
              " " +
              clean(s.text),
          );
    };
    const approve = async (d) => {
      if (ui) return ui.approve(d);
      if (!rl) return false;
      say(
        "\n" +
          strong(clean(d.title)) +
          "\n" +
          (d.kind === "edit" ? patch(d.detail) : clean(d.detail)),
      );
      return /^y(es)?$/i.test(await ask(blue("Allow once? ") + dim("[y/N] ")));
    };
    try {
      await run(session, {
        prompt,
        files,
        model,
        mode,
        reasoning,
        steps: o.steps === undefined ? null : Number(o.steps),
        steer: () => notes.splice(0),
        tokens: o.tokens ? Number(o.tokens) : Infinity,
        emit,
        approve,
        signal: controller.signal,
      });
      if (o.json)
        say(
          JSON.stringify({
            type: "done",
            session: session.id,
            tokens: totals(session),
          }),
        );
      files = [];
    } finally {
      ui?.finish();
      if (ui && notes.length) {
        ui.prefill([...notes, ui.input].filter(Boolean).join("\n"));
        ui.hint = "Unsent instructions returned to your draft";
      }
      rl?.off("line", steer);
      clear();
      if (line) say();
      controller = null;
      process.off("SIGINT", abort);
    }
  }
  async function learn() {
    controller = new AbortController();
    const stop = () => controller?.abort();
    process.on("SIGINT", stop);
    ui?.begin(null, controller);
    try {
      return await draftSkill(session, model, controller.signal);
    } finally {
      ui?.finish();
      controller = null;
      process.off("SIGINT", stop);
    }
  }
  if (cmd === "learn") {
    if (a.length !== 1 || !(o.resume || o.continue))
      throw Error("Usage: atlas learn -r ID [-m provider/model]");
    const draft = await learn();
    return say(o.json ? JSON.stringify(draft) : draft.text);
  }
  if (cmd === "skill") {
    const name = a[2];
    if (arg === "list" || !arg) {
      const names = [...skills(root).keys()];
      return say(o.json ? JSON.stringify(names) : names.map(clean).join("\n"));
    }
    if (arg === "show" && name) {
      const body = skills(root).get(name);
      if (!body) throw Error("Unknown skill");
      return say(o.json ? JSON.stringify({ name, text: body }) : clean(body));
    }
    if (arg === "save" && name && files.length === 1) {
      const file = saveSkill(root, name, read(root, files[0]));
      return say(o.json ? JSON.stringify({ file }) : clean(file));
    }
    if (arg !== "run" || !name)
      throw Error(
        "Use atlas skill list, show NAME, save NAME -f FILE or run NAME TASK",
      );
  }
  let prompt =
    cmd === "desk"
      ? ""
      : cmd === "skill"
        ? ["/skill", ...a.slice(2)].join(" ")
        : a.join(" ");
  if (!stdin.isTTY) prompt = (prompt + "\n" + readFileSync(0, "utf8")).trim();
  if (prompt) return send(prompt);
  if (!rl && !ui) return say(help);
  remember(root);
  if (catalog().providers.some((p) => p.legacy))
    say(dim("  Legacy plaintext keys detected · run atlas secure"));
  if (!ui) {
    say(
      "\n" +
        blue("  ◢◤") +
        strong("  Atlas") +
        dim("    " + clean(basename(root)) + "  /  " + session.id.slice(0, 8)),
    );
    say(
      dim(
        "  Describe a task   /pick to browse   /help for commands   Ctrl+C to stop\n",
      ),
    );
    if (session.messages.length) await history(session);
  } else if (!model && cmd !== "desk") {
    try {
      model = await setup(ui, null, true);
    } catch (e) {
      ui.print(e.message);
    }
  }
  let palette = cmd === "desk";
  while (true) {
    try {
      if (ui) ui.sync(state());
      else {
        say(dim("  ─".padEnd(Math.min(stdout.columns - 2, 90), "─")));
        say(
          "  " +
            blue(mode) +
            "  " +
            clean(model || "No model · /login") +
            dim(
              "  ·  " +
                totals(session).toLocaleString() +
                " tokens" +
                (files.length ? "  ·  " + files.length + " attached" : ""),
            ),
        );
      }
      let line = palette
        ? "/pick"
        : ui
          ? await ui.prompt()
          : await ask(blue("  › "));
      palette = false;
      if (line === "/pick") {
        const selected = await menu({
          Actions: Object.entries(commands)
            .filter(([k]) => k !== "/pick")
            .map(([title, detail]) => ({ title, detail, value: title })),
          Sessions: sessions(root).map((s) => ({
            title: s.title,
            detail: s.id.slice(0, 8),
            value: "/resume " + s.id,
          })),
          Files: [...walk(root)].map((title) => ({
            title,
            detail: "Attach",
            value: "/attach " + title,
          })),
          Models: allModels().map((title) => ({
            title,
            value: "/model " + title,
          })),
        });
        if (!selected) continue;
        if (
          Object.hasOwn(commands, selected) &&
          ![
            "/new",
            "/exit",
            "/auto",
            "/reasoning",
            "/resume",
            "/model",
            "/help",
            "/mode",
            "/login",
            "/timeline",
            "/history",
            "/usage",
            "/skills",
            "/changes",
          ].includes(selected)
        ) {
          if (ui) {
            ui.prefill(selected + " ");
            continue;
          }
          const answer = ask(blue("  › "));
          rl.write(selected + " ");
          line = await answer;
        } else line = selected;
      }
      while (!ui && line.endsWith("\\"))
        line = line.slice(0, -1) + "\n" + (await ask(dim("  │ ")));
      if (!line) continue;
      if (!line.startsWith("/")) {
        if (!model) model = await login();
        if (model) await send(line);
        else ui?.prefill(line);
        continue;
      }
      const [name, ...rest] = line.split(" "),
        arg = rest.join(" ");
      if (name === "/exit" || name === "/quit") break;
      else if (name === "/help")
        for (const [k, v] of Object.entries(commands))
          say("  " + blue(k.padEnd(14)) + v);
      else if (name === "/mind") await mind(arg);
      else if (name === "/auto") {
        route("auto", "");
        model = "auto";
      } else if (name === "/usage") reportData(usage(root));
      else if (name === "/login") model = (await login(arg)) || model;
      else if (name === "/code")
        await analyze(
          rest.filter((w) => w !== "--apply"),
          rest.includes("--apply"),
        );
      else if (name === "/locate")
        say(clean(await index.map(arg)) || "No matches");
      else if (name === "/mission")
        await mission(rest, { ...o, model: [model] });
      else if (name === "/arena")
        await arena(rest, { ...o, model: [model, model] });
      else if (name === "/mode") {
        const value = arg || (await choose("Mode", modes));
        if (modes.includes(value)) mode = value;
      } else if (name === "/reasoning") {
        const value = arg || (await choose("Reasoning", efforts));
        if (efforts.includes(value)) reasoning = value;
      } else if (name === "/model") {
        const id = arg
          ? null
          : await choose("Provider", [...registry().keys()]);
        const value =
          arg || (id && (await choose("Model", allModels(id), true)));
        if (value) {
          const next =
            id && !value.startsWith(id + "/") ? id + "/" + value : value;
          if (!registry().has(next.split("/")[0]) || !next.includes("/"))
            throw Error("Use provider/model");
          model = next;
          configure((c) => (c.model = model));
        }
      } else if (name === "/new") {
        session = fresh(root);
        files = [];
      } else if (name === "/resume") {
        const list = sessions(root).map(
          (s) => s.id.slice(0, 8) + "  " + s.title,
        );
        if (!arg && !list.length)
          say("There are no saved conversations in this folder yet.");
        const value = arg || (list.length && (await choose("Sessions", list)));
        if (value) {
          session = resume(value.split(" ")[0]);
          files = [];
          model = session.model || model;
          await history(session);
        }
      } else if (name === "/timeline") showTimeline(session);
      else if (name === "/recall") searchHistory(arg);
      else if (name === "/rewind") {
        const plan = previewRestore(session, Number(arg));
        showRestore(plan);
        if (
          (
            await ask("Restore these files in a new branch? [y/N] ")
          ).toLowerCase() === "y"
        ) {
          session = await branch(session, plan.number, true, plan.stamp);
          files = [];
          say("Restored · " + session.id + " · /undo to reverse");
        }
      } else if (name === "/fork") {
        session = arg ? await branch(session, Number(arg)) : fork(session);
        files = [];
        say("Forked · " + session.id);
      } else if (name === "/history") await history(session);
      else if (name === "/attach") {
        if (arg) files.push(arg);
        else files = [];
        say(clean(files.join(", ")) || "Attachments cleared");
      } else if (name === "/changes")
        say(
          session.changes.map((c) => patch(c.patch)).join("\n") ||
            "No Atlas edits",
        );
      else if (name === "/undo") say("Restored " + clean(await undo(session)));
      else if (name === "/memory") {
        const prior = memory(root);
        if (arg === "--clear") {
          if (
            (await ask("Clear workspace notes? [y/N] ")).toLowerCase() === "y"
          )
            setMemory(root, "", prior);
        } else if (arg) setMemory(root, prior + "\n" + arg, prior);
        say(clean(memory(root)) || "No workspace notes");
      } else if (name === "/skill") {
        if (!model) model = await login();
        if (model) await send(line);
        else ui?.prefill(line);
      } else if (name === "/learn") {
        if (!arg) throw Error("Use /learn NAME to draft a personal skill.");
        if (!model) throw Error("Choose a model first with /login.");
        if (
          !/^y(es)?$/i.test(
            await ask(
              "Send conversation excerpts and tool names with status to " +
                clean(model) +
                "? [y/N] ",
            ),
          )
        )
          continue;
        const draft = await learn();
        say(draft.text);
        if (
          /^y(es)?$/i.test(
            await ask(
              "Review for private data and unsafe instructions. Save this skill for all workspaces? [y/N] ",
            ),
          )
        )
          say(clean(saveSkill(root, arg, draft.text)));
      } else if (name === "/skills")
        say(
          "Skills  " +
            clean([...skills(root).keys()].join(", ")) +
            "\nMCP     " +
            clean(Object.keys(config().servers).join(", ")),
        );
      else say(dim("  Unknown command. Try /help"));
    } catch (e) {
      say(paint(31, "  " + clean(e.message)));
    }
  }
}
try {
  await main();
} catch (e) {
  ui?.close();
  stderr.write(clean(e.message) + "\n");
  process.exitCode = 1;
} finally {
  ui?.close();
  rl?.close();
}
