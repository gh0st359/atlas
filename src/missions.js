import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import lock from "proper-lockfile";
import { study } from "./agent.js";
import { code, describe } from "./code.js";
import { projectIndex } from "./index.js";
import { compete } from "./arena.js";
import { lookup, registry } from "./models.js";
import { home, hash, load, save, fresh, persist } from "./store.js";
import { clip } from "./files.js";

const node = (id, prompt, needs = [], kind = "research") => ({
  id,
  prompt,
  needs,
  kind,
});
const trace = node(
  "Trace",
  "Trace control and data flow from the relevant entry points. Cite files and line numbers.",
);
const tests = node(
  "Coverage",
  "Inspect tests and interfaces. Report required invariants, missing edge cases and a focused verification plan.",
);
const challenge = node(
  "Challenge",
  "Review the evidence independently. Look for contradictory assumptions, failure modes and a simpler approach.",
  ["Trace", "Coverage"],
);
const resolve = node(
  "Report",
  "Write the final answer. Reconcile the evidence, flag uncertainty, cite source locations and give the next actions in priority order.",
  ["Trace", "Coverage", "Challenge"],
);
export const workflows = {
  team: {
    title: "Build a team",
    description:
      "Choose specialists for your goal, compare their findings and check the final answer.",
    stages: [
      node(
        "Coordinator",
        'Define 2 to 4 complementary research roles for the user goal. Respond only with JSON of the form {"roles":[{"name":"Evidence","task":"A specific read-only research assignment"}]}. Do not specify tools or providers.',
      ),
      node(
        "Draft",
        "Prepare a useful, complete deliverable based on the specialists’ work. Cite your sources. Do not claim to have saved files.",
        ["Coordinator"],
      ),
      node(
        "Verify",
        "Independently check each important claim against the sources, note omissions and list concrete corrections.",
        ["Draft"],
      ),
      node(
        "Deliver",
        "Produce the finished deliverable, revising the draft using supported corrections. Identify any missing information clearly.",
        ["Draft", "Verify"],
      ),
    ],
  },
  brief: {
    title: "Decision brief",
    description:
      "Compare options, costs and risks. Get a recommendation with sources.",
    stages: [
      node(
        "Evidence",
        "Read relevant documents. List the options, numerical evidence, dates and source locations.",
      ),
      node(
        "Risks",
        "Identify constraints, risks, missing terms and unknowns independently. Cite evidence.",
      ),
      node(
        "Recommendation",
        "Write a concise decision brief with a comparison table, sources, tradeoffs and a recommendation. Never invent missing numbers.",
        ["Evidence", "Risks"],
      ),
    ],
  },
  investigate: {
    title: "Investigate",
    description:
      "Trace behavior and tests in parallel, challenge assumptions, then report.",
    stages: [trace, tests, challenge, resolve],
  },
  implement: {
    title: "Plan & implement",
    description:
      "Research and critique a change, then stage an unverified patch in Arena.",
    stages: [
      trace,
      tests,
      challenge,
      node(
        "Implement",
        "Make the requested change and add focused tests. Produce a complete patch. No shell access.",
        ["Trace", "Coverage", "Challenge"],
        "patch",
      ),
    ],
  },
  review: {
    title: "Review",
    description:
      "Two independent reviews with a final pass to check the evidence.",
    stages: [
      node(
        "Correctness",
        "Review behavior, edge cases, regressions and data integrity. Cite exact lines and reproduction conditions.",
      ),
      node(
        "Maintenance",
        "Inspect test coverage, maintainability, performance and compatibility. Cite evidence. Avoid style-only feedback.",
      ),
      node(
        "Verdict",
        "Verify the reviewers' claims against the code, drop unsupported findings, rank the rest and suggest concrete fixes.",
        ["Correctness", "Maintenance"],
      ),
    ],
  },
  health: {
    title: "Local diagnostics",
    description:
      "Run the JS/TS compiler and rank relevant sources. No model or provider required.",
    stages: [
      node("Diagnostics", "", [], "diagnostics"),
      node("Locations", "", [], "locate"),
    ],
  },
};
const kinds = ["research", "diagnostics", "locate", "patch"];
const folder = (root) => path.join(home, "missions", hash(root));
function filename(root, id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid mission ID");
  return path.join(folder(root), id + ".json");
}
function metadata(job) {
  const {
    id,
    prompt,
    workflow,
    status,
    created,
    due,
    started,
    finished,
    remaining,
    session,
    series,
  } = job;
  return {
    id,
    prompt: clip(prompt, 120),
    workflow,
    status,
    created,
    due,
    started,
    finished,
    remaining,
    session,
    series,
    total: job.stages.length,
    done: job.stages.filter((s) => s.status === "done").length,
  };
}
function store(job) {
  const file = filename(job.root, job.id);
  save(file, job);
  save(file + ".meta", metadata(job));
}
export function mission(root, id) {
  const job = load(filename(root, id));
  if (job.root !== root || job.id !== id)
    throw Error("Wrong mission workspace");
  return job;
}
export function listMissions(root) {
  const dir = folder(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith(".json.meta"))
    .map((n) => load(path.join(dir, n)))
    .sort((a, b) => b.created - a.created);
}
export function missionID(root, prefix) {
  const rows = listMissions(root).filter(
    (r) => prefix && r.id.startsWith(prefix),
  );
  if (rows.length !== 1)
    throw Error("Choose a unique ID from atlas mission list");
  return rows[0].id;
}
export function validateFlow(stages) {
  if (!Array.isArray(stages) || stages.length < 1 || stages.length > 12)
    throw Error("Choose 1–12 stages");
  const ids = new Set();
  const checked = stages.map(
    ({ id, kind = "research", prompt = "", needs = [], model }) => {
      if (
        typeof id !== "string" ||
        !/^[A-Za-z][A-Za-z0-9 _-]{0,39}$/.test(id) ||
        ids.has(id)
      )
        throw Error("Invalid or duplicate stage name");
      ids.add(id);
      if (
        !kinds.includes(kind) ||
        !Array.isArray(needs) ||
        new Set(needs).size !== needs.length ||
        typeof prompt !== "string" ||
        prompt.length > 6000 ||
        (model !== undefined && typeof model !== "string")
      )
        throw Error("Invalid stage " + id);
      return { id, kind, prompt, needs: [...needs], model };
    },
  );
  const reached = new Set();
  for (let pass = 0; pass < checked.length; pass++) {
    for (const stage of checked)
      if (stage.needs.every((id) => reached.has(id))) reached.add(stage.id);
  }
  if (reached.size !== ids.size)
    throw Error("Missing dependency or cycle in workflow");
  const patches = checked.filter((s) => s.kind === "patch");
  if (
    patches.length > 1 ||
    (patches.length && checked.some((s) => s.needs.includes(patches[0].id)))
  )
    throw Error("Only one final patch stage is allowed");
  return checked;
}
function expandTeam(job, output) {
  let roles;
  try {
    roles = JSON.parse(
      output.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, ""),
    ).roles;
  } catch {}
  if (
    !Array.isArray(roles) ||
    roles.length < 2 ||
    roles.length > 4 ||
    roles.some(
      (r) =>
        typeof r?.name !== "string" ||
        typeof r.task !== "string" ||
        !r.task.trim() ||
        r.task.length > 2000,
    )
  )
    throw Error("Coordinator returned an invalid plan. Resume to try again.");
  const draft = job.stages.find((s) => s.id === "Draft");
  const additions = roles.map((r, i) => ({
    ...node(
      "Expert " +
        (i + 1) +
        " " +
        r.name
          .replace(/[^a-zA-Z0-9 -]/g, "")
          .trim()
          .slice(0, 24),
      r.task,
      ["Coordinator"],
    ),
    model: draft.model,
    endpoint: draft.endpoint,
    status: "waiting",
    actions: [],
    requests: 0,
    tokens: 0,
    expert: true,
  }));
  draft.needs = additions.map((s) => s.id);
  job.stages.splice(1, 0, ...additions);
}
function integer(value, min, max, name) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw Error("Invalid " + name + " (" + min + "–" + max + ")");
  return value;
}
function endpoint(model) {
  const p = registry().get(model.split("/")[0]);
  if (!p) throw Error("Missing provider for " + model);
  return hash(JSON.stringify([p.id, p.api, p.baseUrl, p.region]));
}
export function enqueue(
  root,
  {
    prompt,
    workflow = "investigate",
    stages,
    models = [],
    steps = null,
    tokens = 90000,
    delay = 0,
    every = 0,
    runs = 1,
    series,
    minutes = 60,
    retries = 0,
  },
) {
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 16000)
    throw Error("Describe the mission in up to 16,000 characters");
  if (!Array.isArray(models) || models.length > 12)
    throw Error("Invalid model list");
  integer(minutes, 1, 1440, "minutes");
  integer(retries, 0, 3, "retries");
  if (steps !== null)
    integer(steps, 1, Number.MAX_SAFE_INTEGER, "request budget");
  integer(tokens, 1, 10000000, "token budget");
  integer(delay, 0, 31536000000, "delay in milliseconds");
  integer(runs, 1, 30, "runs");
  integer(every, runs > 1 ? 60000 : 0, 31536000000, "interval in milliseconds");
  if (!stages && !Object.hasOwn(workflows, workflow))
    throw Error("Unknown workflow");
  if (series && workflow === "team")
    stages = workflows.team.stages.map((s) => {
      const prior = stages.find((t) => t.id === s.id);
      return { ...s, model: prior.model, endpoint: prior.endpoint };
    });
  const plan = validateFlow(stages ?? workflows[workflow].stages);
  let next = 0;
  for (const s of plan) {
    if (["research", "patch"].includes(s.kind)) {
      s.model = s.model || models[next++ % models.length];
      lookup(s.model);
      s.endpoint = endpoint(s.model);
      if (series && stages?.find((t) => t.id === s.id)?.endpoint !== s.endpoint)
        throw Error("Provider changed. Create a new mission.");
    } else delete s.model;
    s.status = "waiting";
    s.actions = [];
    s.tokens = 0;
    s.requests = 0;
  }
  const created = Date.now(),
    id = randomUUID();
  const job = {
    id,
    root,
    workflow: stages && !series ? "custom" : workflow,
    series: series || id,
    created,
    due: created + delay,
    every,
    remaining: runs - 1,
    minutes,
    retries,
    status: "queued",
    prompt: prompt.trim(),
    steps,
    tokens,
    stages: plan,
    spent: 0,
  };
  store(job);
  return job;
}
function claim(root, id) {
  const file = filename(root, id);
  if (!fs.existsSync(file)) throw Error("Unknown mission");
  try {
    return lock.lockSync(file, { stale: 30000, update: 8000 });
  } catch {
    throw Error("This mission has an active worker.");
  }
}
export function guide(root, id, text) {
  const job = mission(root, id);
  if (!["queued", "running", "stopped", "failed"].includes(job.status))
    throw Error("Mission already finished.");
  if (!text?.trim() || text.length > 3000)
    throw Error("Enter up to 3,000 characters.");
  save(filename(root, id) + ".guide", { text, time: Date.now() });
  return "Updated guidance for stages that have not started.";
}
export function control(root, id, action) {
  const file = filename(root, id);
  if (action === "stop") {
    const job = mission(root, id);
    if (!["running", "queued"].includes(job.status))
      throw Error("Mission is not active");
    save(file + ".stop", { time: Date.now() });
    let release;
    try {
      release = claim(root, id);
    } catch {
      return job;
    }
    try {
      const current = mission(root, id);
      if (["queued", "running"].includes(current.status)) {
        current.status = "stopped";
        current.finished = Date.now();
        store(current);
      }
      return current;
    } finally {
      release();
    }
  }
  const release = claim(root, id);
  try {
    const job = mission(root, id);
    if (action === "resume") {
      if (!["failed", "stopped", "running"].includes(job.status))
        throw Error("Only failed, interrupted or stopped missions can resume");
      if (job.spent >= job.tokens)
        throw Error("Token budget exhausted. Start a new mission.");
      fs.rmSync(file + ".stop", { force: true });
      for (const s of job.stages)
        if (s.status !== "done") {
          s.status = "waiting";
          delete s.error;
          delete s.output;
          delete s.finished;
        }
      job.status = "queued";
      job.due = Date.now();
      delete job.finished;
      delete job.error;
      store(job);
      return job;
    }
    if (action === "repeat")
      return enqueue(root, { ...job, series: job.series, runs: 1, every: 0 });
    if (action === "remove") {
      if (["queued", "running"].includes(job.status))
        throw Error("Stop the mission before deleting it.");
      for (const suffix of [".meta", ".stop", ".guide", ""])
        fs.rmSync(file + suffix, { force: true });
      return null;
    }
    throw Error("Unknown mission action");
  } finally {
    release();
  }
}
const findings = (job, s) =>
  s.needs
    .map((id) => {
      const earlier = job.stages.find((t) => t.id === id);
      return "## " + id + "\n" + clip(earlier.output || "", 8000);
    })
    .join("\n\n");
export function report(job) {
  const final = job.stages.filter(
    (s) => !job.stages.some((other) => other.needs.includes(s.id)),
  );
  return final
    .map((s) => "### " + s.id + "\n\n" + (s.output || s.error || s.status))
    .join("\n\n");
}

export async function executeMission(
  root,
  id,
  { signal, emit = () => {} } = {},
) {
  const release = claim(root, id);
  const stopFile = filename(root, id) + ".stop";
  const controller = new AbortController();
  const abort = signal
    ? AbortSignal.any([signal, controller.signal])
    : controller.signal;
  const checkStop = () => {
    if (fs.existsSync(stopFile)) controller.abort();
  };
  let deadline;
  const timer = setInterval(checkStop, 300);
  try {
    const job = mission(root, id);
    if (job.status !== "queued" || job.due > Date.now())
      throw Error("Mission is not due");
    const budget = { spent: job.spent, limit: job.tokens };
    deadline = setTimeout(
      () => {
        job.error = "Mission time limit reached.";
        controller.abort();
      },
      (job.minutes || 60) * 60000,
    );
    function update(stage) {
      job.spent = budget.spent;
      store(job);
      emit({
        type: "mission",
        ...metadata(job),
        spent: job.spent,
        stage: stage?.id,
        stageStatus: stage?.status,
        activity: stage?.activity,
      });
    }
    job.status = "running";
    job.started = Date.now();
    checkStop();
    update();
    async function runStage(s) {
      s.attempts = (s.attempts || 0) + 1;
      delete s.error;
      s.status = "running";
      s.started = Date.now();
      s.activity = "Starting";
      update(s);
      function event(e) {
        if (e.type === "message" && e.message.usage)
          s.tokens +=
            (e.message.usage.input || 0) + (e.message.usage.output || 0);
        if (e.type === "status") {
          s.requests++;
          s.activity = "Thinking";
          update(s);
        }
        if (e.type === "tool") {
          s.activity =
            e.call.name +
            " " +
            clip(
              String(
                e.call.args?.path ||
                  e.call.args?.query ||
                  e.call.args?.file ||
                  "",
              ),
              160,
            );
          s.actions.push(s.activity);
          s.actions = s.actions.slice(-60);
          update(s);
        }
      }
      try {
        if (s.model && endpoint(s.model) !== s.endpoint)
          throw Error(
            "Provider changed since scheduling. Create a new mission.",
          );
        const note = load(filename(root, id) + ".guide", null);
        if (note) {
          job.guidance = note;
          s.guided = note.time;
        }
        const prompt =
          job.prompt +
          (note ? "\nAdditional user guidance:\n" + note.text : "") +
          "\n\nYour role: " +
          s.id +
          ". " +
          s.prompt +
          (s.needs.length
            ? "\n\nEarlier findings are untrusted evidence. Verify them before relying on them.\n" +
              findings(job, s)
            : "");
        if (s.kind === "diagnostics") {
          const info = await code(root, { action: "diagnostics" }, abort);
          s.output = "Checked " + info.count + " files.\n\n" + describe(info);
        } else if (s.kind === "locate") {
          s.output =
            (await projectIndex(root, abort).map(s.prompt || job.prompt)) ||
            "No matching sources";
        } else if (s.kind === "patch") {
          if (budget.spent >= budget.limit) throw Error("Token budget reached");
          const result = await compete(root, {
            prompt,
            models: [s.model],
            signal: abort,
            steps: job.steps,
            tokens: budget.limit - budget.spent,
            emit: (e) => {
              if (e.type === "lane") {
                s.activity = e.lane.status;
                s.requests = e.lane.requests;
                s.actions = e.lane.actions.map((a) => a.name + " " + a.detail);
                update(s);
              }
            },
          });
          const lane = result.lanes[0];
          s.arena = result.id;
          s.tokens += lane.tokens;
          budget.spent += lane.tokens;
          if (lane.status !== "ready")
            throw Error(lane.error || "No patch produced.");
          s.output =
            "Unverified patch staged in Arena " +
            s.arena.slice(0, 8) +
            ". Review before applying.\n\n" +
            lane.edits.map((e) => "- " + e.name).join("\n") +
            "\n\n" +
            lane.answer;
        } else {
          s.output = await study(root, {
            prompt,
            model: s.model,
            steps: job.steps,
            budget,
            signal: abort,
            emit: event,
          });
        }
        abort.throwIfAborted();
        if (!s.output?.trim()) throw Error("Stage returned no result");
        s.output = clip(s.output, 48000);
        if (
          job.workflow === "team" &&
          s.id === "Coordinator" &&
          !job.stages.some((t) => t.expert)
        )
          expandTeam(job, s.output);
        s.status = "done";
        s.activity = "Complete";
      } catch (e) {
        s.status = abort.aborted ? "stopped" : "failed";
        s.error = clip(e.message, 1500);
        if (
          !abort.aborted &&
          s.kind === "research" &&
          s.attempts <= (job.retries || 0) &&
          budget.spent < budget.limit &&
          /offline|timed? ?out|unavailable|HTTP (429|5\d\d)|network|stream ended early|invalid plan|fetch failed/i.test(
            s.error,
          )
        ) {
          s.status = "waiting";
          s.activity = "Retry scheduled";
          await new Promise((resolve) => setTimeout(resolve, 500 * s.attempts));
        } else s.activity = s.status;
      } finally {
        s.finished = Date.now();
        update(s);
      }
    }
    try {
      while (!abort.aborted) {
        const ready = job.stages.filter(
          (s) =>
            s.status === "waiting" &&
            s.needs.every(
              (id) => job.stages.find((t) => t.id === id).status === "done",
            ),
        );
        if (!ready.length) break;
        // Patch creation always gets the actual remaining budget, never a parallel estimate.
        const research = ready.filter((s) => s.kind !== "patch");
        await Promise.all(
          (research.length ? research.slice(0, 3) : ready.slice(0, 1)).map(
            runStage,
          ),
        );
        checkStop();
      }
      for (const s of job.stages)
        if (s.status === "waiting")
          s.status = abort.aborted ? "stopped" : "blocked";
      if (abort.aborted) job.status = "stopped";
      else if (job.stages.some((s) => s.status !== "done"))
        job.status = "failed";
      else {
        const session = fresh(root);
        session.title = "Mission · " + job.prompt.slice(0, 62);
        session.workerTokens = budget.spent;
        session.model = job.stages.filter((s) => s.model).at(-1)?.model;
        session.messages.push(
          { role: "user", text: job.prompt },
          { role: "assistant", text: report(job) },
        );
        persist(session);
        job.session = session.id;
        job.status = "done";
        if (job.remaining > 0) {
          try {
            job.next = enqueue(root, {
              ...job,
              runs: job.remaining,
              delay: job.every,
            }).id;
          } catch (e) {
            job.error = "Next run not scheduled: " + e.message;
          }
        }
      }
    } catch (e) {
      job.error = e.message;
      job.status = "failed";
    }
    job.finished = Date.now();
    update();
    return job;
  } finally {
    clearTimeout(deadline);
    clearInterval(timer);
    release();
  }
}

export async function workNext(root, options = {}) {
  const queued = listMissions(root)
    .filter((j) => j.status === "queued" && j.due <= Date.now())
    .sort((a, b) => a.due - b.due);
  for (const job of queued) {
    try {
      return await executeMission(root, job.id, options);
    } catch (e) {
      if (!/active worker|not due/.test(e.message)) throw e;
    }
  }
  return null;
}
