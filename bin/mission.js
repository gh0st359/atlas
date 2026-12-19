import { setTimeout as sleep } from "node:timers/promises";
import {
  enqueue,
  guide,
  executeMission,
  listMissions,
  control,
  mission,
  missionID,
  workflows,
  workNext,
  report,
} from "../src/missions.js";
import { read } from "../src/files.js";
import { catalog } from "../src/models.js";

export function duration(value) {
  if (value == null) return 0;
  const match = /^(\d+)(s|m|h|d)$/.exec(value);
  if (!match) throw Error("Use a duration like 30s, 5m, 2h or 1d");
  return (
    Number(match[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]]
  );
}
export async function missions(
  root,
  argv,
  o,
  { say, clean, dim, blue, strong, signal },
) {
  const [op, ref] = argv;
  const json = (data) => say(JSON.stringify(data));
  const print = (text) => say(clean(text));
  const id = () => missionID(root, ref);
  const summary = (j) =>
    print(
      j.id.slice(0, 8) +
        "  " +
        j.status.padEnd(9) +
        "  " +
        j.workflow +
        "  " +
        j.prompt.slice(0, 90) +
        (j.status === "queued"
          ? "  ·  " + new Date(j.due).toLocaleString()
          : ""),
    );
  if (op === "list" || !op) {
    const rows = listMissions(root);
    if (o.json) return json(rows);
    if (!rows.length)
      print(
        'Try atlas mission run "Map the entry points" --workflow investigate',
      );
    for (const row of rows) summary(row);
    return;
  }
  if (op === "workflows") {
    if (o.json) return json(workflows);
    for (const [key, w] of Object.entries(workflows))
      say(blue(key.padEnd(15)) + w.description);
    return;
  }
  if (op === "guide") {
    const message = guide(root, id(), argv.slice(2).join(" "));
    return o.json ? json({ message }) : print(message);
  }
  if (op === "show") {
    const job = mission(root, id());
    if (o.json) return json(job);
    summary(job);
    for (const s of job.stages) {
      say(
        "\n" +
          strong(clean(s.id)) +
          "  " +
          s.status +
          "  " +
          dim(clean(s.model || "local") + "  ·  " + s.tokens + " tokens"),
      );
      if (s.error || s.output) print(s.error || s.output);
    }
    if (job.session)
      print("\nContinue with atlas -r " + job.session.slice(0, 8));
    if (job.error) print(job.error);
    return;
  }
  if (["stop", "resume", "repeat", "remove"].includes(op)) {
    const job = control(root, id(), op);
    if (o.json) return json(job);
    return job ? summary(job) : print("Removed mission record");
  }
  const emit = (e) => {
    if (o.json) return json(e);
    if (e.stage)
      say(
        blue("  " + clean(e.stage)) +
          "  " +
          dim(clean(e.activity || e.stageStatus)),
      );
  };
  function finish(job) {
    if (o.json) json({ type: "result", job });
    else {
      summary(job);
      if (job.status === "done")
        print(
          "\n" +
            report(job) +
            "\n\nContinue with atlas -r " +
            job.session.slice(0, 8),
        );
      else
        for (const s of job.stages.filter((s) => s.error))
          print(s.id + " · " + s.error);
      if (job.error) print(job.error);
      if (job.next)
        print(
          "Next scheduled mission " +
            job.next.slice(0, 8) +
            " · run atlas mission worker or open this workspace in Atlas",
        );
    }
  }
  if (op === "worker") {
    if (!o.json) print("Watching the mission queue · Ctrl+C to stop");
    while (!signal.aborted) {
      const job = await workNext(root, { signal, emit });
      if (job) finish(job);
      if (o.once) return;
      if (!job) await sleep(1500, null, { signal }).catch(() => {});
    }
    return;
  }
  if (!["queue", "run"].includes(op))
    throw Error(
      "Use atlas mission run, queue, worker, workflows, list, show, stop, resume, repeat or remove",
    );
  if (op === "run" && o.after)
    throw Error("Use atlas mission queue with --after");
  if (o.every && !o.runs) throw Error("Specify --runs to bound recurring work");
  if (o.plugin && (o.flow || o.workflow))
    throw Error("Choose a single plugin or workflow.");
  const custom = o.plugin
    ? (await import("../src/plugins.js")).plugin(o.plugin)
    : o.flow
      ? JSON.parse(read(root, o.flow))
      : undefined;
  if (o.flow && !Array.isArray(custom?.stages))
    throw Error("Workflow JSON needs a stages array.");
  const job = enqueue(root, {
    prompt: argv.slice(1).join(" "),
    workflow: o.workflow,
    stages: custom?.stages,
    models: o.model ?? [catalog().selected],
    steps: o.steps === undefined ? null : Number(o.steps),
    tokens: Number(o.tokens ?? 90000),
    delay: duration(o.after),
    minutes: Number(o.minutes ?? 60),
    retries: Number(o.retries ?? 0),
    every: duration(o.every),
    runs: Number(o.runs ?? 1),
  });
  if (op === "queue") {
    if (o.json) return json(job);
    summary(job);
    return print("Run atlas mission worker or open this workspace in Atlas.");
  }
  const result = await executeMission(root, job.id, { signal, emit });
  finish(result);
  if (result.status !== "done") process.exitCode = 2;
}
