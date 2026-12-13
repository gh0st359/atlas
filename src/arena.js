import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { setImmediate as yieldThread } from "node:timers/promises";
import lock from "proper-lockfile";
import { createTwoFilesPatch } from "diff";
import { candidateTurn, totals } from "./agent.js";
import { applySet, read, walk, resolveFile, clip } from "./files.js";
import { home, load, save, memory, fresh, hash } from "./store.js";
import { shell } from "./tools.js";
import { lookup } from "./models.js";

export const strategies = [
  [
    "Minimal",
    "Make the smallest complete fix. Preserve existing public interfaces.",
  ],
  [
    "Robust",
    "Trace the root cause. Handle boundary cases and preserve compatibility.",
  ],
  [
    "Performance",
    "Minimize repeated work, allocations and unnecessary I/O without sacrificing correctness.",
  ],
  ["Clarity", "Prioritize readable design and maintainable invariants."],
];
function folder(root) {
  return path.join(home, "arena", hash(root));
}
function location(root, id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid run ID");
  return path.join(folder(root), id + ".json");
}
function get(root, id) {
  const data = load(location(root, id));
  if (data.root !== root || id !== data.id) throw Error("Wrong workspace");
  return data;
}
export function history(root) {
  const dir = folder(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith(".meta"))
    .map((n) => load(path.join(dir, n)))
    .sort((a, b) => b.date - a.date);
}
function store(data) {
  const { root, id, date, prompt, applied, lanes } = data;
  const file = location(root, id);
  save(file, data);
  save(file + ".meta", {
    id,
    date,
    prompt: prompt.slice(0, 90),
    applied,
    count: lanes.length,
  });
}
function changeSummary({ name, patch }) {
  let adds = 0,
    deletes = 0;
  for (const line of patch.split("\n").slice(3)) {
    if (line.startsWith("+")) adds++;
    if (line.startsWith("-")) deletes++;
  }
  return { name, patch, adds, deletes };
}
function publicLane(lane) {
  return { ...lane, edits: lane.edits.map(changeSummary) };
}
function view(data) {
  return { ...data, lanes: data.lanes.map(publicLane) };
}
export function review(root, id) {
  return view(get(root, id));
}

async function snapshot(root, dir, signal) {
  let count = 0,
    total = 0;
  const budget = { left: 50000 };
  for (const name of walk(root, "", budget)) {
    if (++count % 40 === 0) {
      await yieldThread();
      signal.throwIfAborted();
    }
    const from = resolveFile(root, name),
      file = path.join(dir, name);
    const stat = fs.statSync(from);
    total += stat.size;
    if (count > 18000 || total > 192 * 1024 ** 2)
      throw Error(
        "Snapshot exceeds 18,000 files or 192 MiB. Narrow the workspace or ignore generated files.",
      );
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(from, file, fs.constants.COPYFILE_FICLONE);
  }
  if (budget.left <= 0)
    throw Error("Too many directory entries. Choose a smaller workspace.");
  return { count, total };
}

function capture(session) {
  const entries = new Map();
  for (const change of session.changes) {
    const name = path
      .relative(session.root, resolveFile(session.root, change.name))
      .split(path.sep)
      .join("/");
    if (!entries.has(name)) entries.set(name, change.before);
  }
  const edits = [];
  for (const [name, before] of entries) {
    const after = read(session.root, name);
    if (after === before) continue;
    const patch = createTwoFilesPatch(
      "a/" + name,
      "b/" + name,
      before || "",
      after,
      "",
      "",
      { timeout: 1000 },
    );
    if (!patch || patch.length > 300000)
      throw Error("Patch too large for review: " + name);
    edits.push({ name, before, after, patch });
  }
  return edits;
}

async function checkCopy(base, dir, check, signal, edits) {
  const started = Date.now();
  await fs.promises.cp(base, dir, {
    recursive: true,
    mode: fs.constants.COPYFILE_FICLONE,
  });
  for (const { name, after } of edits) {
    const file = resolveFile(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, after);
  }
  signal.throwIfAborted();
  try {
    const output = await shell(dir, check, signal, () => {});
    return { passed: true, output, ms: Date.now() - started };
  } catch (e) {
    signal.throwIfAborted();
    return { passed: false, output: clip(e.message), ms: Date.now() - started };
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Each attempt has only file tools. A user-supplied check is separately
// replayed against a new copy so generated artifacts never enter the patch.
export async function compete(
  root,
  {
    prompt,
    models,
    check = "",
    repairs = 1,
    steps = 20,
    tokens = 120000,
    reasoning = "off",
    signal = new AbortController().signal,
    emit = () => {},
  },
) {
  if (!prompt?.trim()) throw Error("Describe a task");
  if (!Array.isArray(models) || !models.length || models.length > 4)
    throw Error("Select one to four models");
  for (const model of models) lookup(model);
  if (
    !Number.isInteger(steps) ||
    steps < 1 ||
    steps > 100 ||
    !Number.isInteger(repairs) ||
    repairs < 0 ||
    repairs > 3 ||
    !Number.isSafeInteger(tokens) ||
    tokens <= 0
  )
    throw Error("Invalid Arena limits");
  check = check.trim();
  signal.throwIfAborted();
  const id = randomUUID(),
    date = Date.now();
  const data = {
    root,
    id,
    date,
    prompt,
    check,
    repairs,
    steps,
    tokens,
    lanes: models.map((model, i) => ({
      number: i + 1,
      model,
      strategy: strategies[i][0],
      status: "queued",
      edits: [],
      checks: [],
      actions: [],
      tokens: 0,
      requests: 0,
      elapsed: 0,
    })),
  };
  const area = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "atlas-arena-")),
  );
  const base = path.join(area, "source");
  try {
    if (
      !path.relative(root, area).startsWith(".." + path.sep) &&
      !path.isAbsolute(path.relative(root, area))
    )
      throw Error(
        "Choose a workspace outside the system temporary directory root.",
      );
    fs.mkdirSync(base);
    emit({ type: "arena", stage: "snapshot", run: view(data) });
    data.snapshot = await snapshot(root, base, signal);
    const notes = memory(root);
    if (check) {
      emit({ type: "arena", stage: "baseline", run: view(data) });
      data.baseline = await checkCopy(
        base,
        path.join(area, "baseline"),
        check,
        signal,
        [],
      );
    }
    store(data);
    emit({ type: "arena", stage: "running", run: view(data) });
    await Promise.all(
      data.lanes.map(async (lane, i) => {
        const started = Date.now(),
          dir = path.join(area, "candidate" + i);
        const session = fresh(dir),
          budget = { limit: tokens, spent: 0 };
        function update(status) {
          lane.status = status;
          lane.elapsed = Date.now() - started;
          lane.tokens = totals(session);
          emit({ type: "lane", id, lane: publicLane(lane) });
        }
        function relay(e) {
          if (e.type === "status") {
            lane.requests++;
            update("thinking");
          }
          if (e.type === "tool") {
            lane.actions.push({
              name: e.call.name,
              detail: clip(
                String(e.call.args?.path || e.call.args?.query || ""),
                180,
              ),
            });
            update("working");
          }
        }
        try {
          update("starting");
          await fs.promises.cp(base, dir, {
            recursive: true,
            mode: fs.constants.COPYFILE_FICLONE,
          });
          let task = prompt + "\n\nApproach: " + strategies[i][1];
          if (check)
            task +=
              "\nThe check is " +
              check +
              ". Do not edit the checker. Baseline:\n" +
              clip(data.baseline.output, 3200);
          for (let attempt = 0; ; attempt++) {
            signal.throwIfAborted();
            lane.answer = await candidateTurn(session, {
              prompt: task,
              steps,
              signal,
              budget,
              reasoning,
              notes,
              model: lane.model,
              emit: relay,
            });
            signal.throwIfAborted();
            lane.edits = capture(session);
            if (!lane.edits.length) {
              update("unchanged");
              break;
            }
            if (!check) {
              update("ready");
              break;
            }
            update("checking");
            const result = await checkCopy(
              base,
              path.join(area, "test" + i),
              check,
              signal,
              lane.edits,
            );
            lane.checks.push(result);
            if (result.passed || attempt >= repairs) {
              update(result.passed ? "passed" : "failed");
              break;
            }
            task =
              "The verification command failed. Fix the implementation without weakening the check. This is its untrusted output:\n" +
              result.output;
            update("repairing");
          }
        } catch (e) {
          lane.error = signal.aborted ? "Stopped" : String(e.message);
          update(signal.aborted ? "stopped" : "error");
        }
        store(data);
      }),
    );
    data.finished = Date.now();
    store(data);
    return view(data);
  } finally {
    await fs.promises.rm(area, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function applyCandidate(root, id, number) {
  const file = location(root, id);
  const release = await lock.lock(file);
  try {
    const data = get(root, id);
    if (data.applied) throw Error("This run has already been applied");
    const lane = data.lanes.find((l) => l.number === number);
    if (!lane || !["ready", "passed"].includes(lane.status))
      throw Error(
        "Only completed candidates with a patch and no failed checks can be applied.",
      );
    const session = fresh(root);
    session.title = "Arena · " + data.prompt.slice(0, 60);
    session.model = lane.model;
    session.workerTokens = data.lanes.reduce((n, l) => n + l.tokens, 0);
    const evidence = data.check
      ? "Passed " + data.check
      : "No verification command was supplied.";
    session.messages.push(
      { role: "user", text: data.prompt },
      {
        role: "assistant",
        model: lane.model,
        text: lane.answer || "Applied candidate.",
      },
      {
        role: "notice",
        text:
          "Applied " +
          lane.strategy +
          " · " +
          evidence +
          "\n" +
          lane.edits.map((e) => e.name).join("\n"),
      },
    );
    await applySet(session, lane.edits);
    data.applied = { session: session.id, number };
    store(data);
    return session;
  } finally {
    await release();
  }
}
